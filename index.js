/**
 * Progress Console — Host half.
 *
 * Owns one console per Session, exposes the model-facing `progress` tool that
 * updates it, and serves the two HTTP routes the sidebar panel reads and
 * resets it over. Console state is telemetry, not session log data: the tool
 * calls stay in the transcript, while the derived state lives here. It is
 * persisted in the `progress_console` storage domain (per-session records,
 * zod-validated, corruption-resilient) so consoles survive Host restarts.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import z from '@deepseek-ai/schemastery'
import { z as zod } from 'zod'
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import { randomUUID } from 'node:crypto'

export const inject = ['tools', 'webServer', 'systemPrompt', 'storageDomain', 'subagents']

const STATE_PATH = '/progress-console/state'
const RESET_PATH = '/progress-console/reset'
const SESSIONS_PATH = '/progress-console/sessions'
const MAX_BODY_BYTES = 4 * 1024
const STATUS_VALUES = ['working', 'blocked', 'done']
const ACTION_VALUES = ['update', 'inspect', 'reset']
const RELATION_TYPES = [
  'related-to', 'caused-by', 'leads-to', 'blocks', 'depends-on', 'contradicts', 'part-of',
]

/** Retention tunables; the user edits them in the profile patch layer. */
export const Config = z.object({
  beatCap: z.number().step(1).min(1).max(200).default(60),
  maxTrackedSessions: z.number().step(1).min(1).max(1024).default(64),
  maxTracksPerSession: z.number().step(1).min(1).max(32).default(8),
  maxListedSessions: z.number().step(1).min(1).max(100).default(24),
})

const TOOL_DESCRIPTION =
  "Report progress to the user's live progress console in the sidebar — a "
  + 'beat-by-beat feed they read instead of your transcript. Call often but '
  + 'cheap: one short present-tense phrase per meaningful step (start '
  + 'investigating, discover something, pivot, check another angle, finish a '
  + 'stage), not just at task boundaries. A `title` matching no existing '
  + 'track starts a new track; omit it to update the current (most recent) '
  + 'one for your agent, or target a track with `track`. status \'blocked\' asks the user to '
  + "steer; 'done' closes the track. Subagent reports land in the parent "
  + "session's console, attributed to the subagent. When a beat explains, "
  + 'contradicts, blocks, or continues an earlier beat or goal, declare the '
  + 'link with `relations` so the mind map shows it. Use parent and dependsOn for durable goal links. inspect lists valid targets without posting.'

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ok: { type: 'boolean', required: true },
    revision: { type: 'integer', required: true },
    beatId: { oneOf: [{ type: 'string' }, { type: 'null' }], required: true },
    trackId: { oneOf: [{ type: 'string' }, { type: 'null' }], required: true },
    board: { type: 'array', items: { type: 'string' }, required: true },
    dropped: { type: 'array', items: { type: 'string' }, required: true },
  },
}

/**
 * Always-visible prompt directive: what the console is for and why it exists.
 * The parameter rules live once, in the tool description — this section only
 * frames the console and the reporting cadence for the model.
 */
const PROGRESS_DIRECTIVE =
  'You run the Progress board; the operator only steers exceptions. For multi-step work start one outcome (title). '
  + 'Open a few deliverables under it, not a track per beat. Example: title="Render", parent="City", dependsOn=["Build"]. '
  + 'Reuse track="Render" for short beats at discovery, handoff, repair and verification. Link findings with '
  + 'relations:[{type:"caused-by",to:"Build"}]. Use action="inspect" after resuming. Correct dropped links. '
  + 'Mark finished deliverables done, blocked only for real blockers; keep the outcome open until verified. '
  + 'Subagents report to the assigned track. Do not ask the operator to organize or clear the board.'

/** Durable record schemas; the domain validates every read and write. */
const beatRecord = zod.object({
  // Globally unique beat identity for relation references; absent in v1-v3
  // records, assigned at hydration.
  id: zod.string().optional(),
  seq: zod.number().int(),
  at: zod.number(),
  phase: zod.string().nullable(),
  percent: zod.number().nullable(),
  status: zod.enum(STATUS_VALUES),
  note: zod.string().nullable(),
  // Subagent attribution; absent in v1 records.
  agent: zod.string().nullable().optional(),
})

const relationRefRecord = zod.object({
  kind: zod.enum(['beat', 'track']),
  id: zod.string(),
})

const relationRecord = zod.object({
  id: zod.string(),
  type: zod.enum(RELATION_TYPES),
  from: relationRefRecord,
  to: relationRefRecord,
  note: zod.string().nullable(),
  at: zod.number(),
})

const trackRecord = zod.object({
  id: zod.string(),
  title: zod.string().nullable(),
  phase: zod.string().nullable(),
  percent: zod.number().nullable(),
  note: zod.string().nullable(),
  status: zod.enum(STATUS_VALUES),
  startedAt: zod.number(),
  updatedAt: zod.number(),
  revision: zod.number().int().nonnegative(),
  // Per-track beat counter, shared by root and subagent writers.
  beatSeq: zod.number().int().nonnegative().optional(),
  beats: zod.array(beatRecord),
})

/** v4: tracks plus console-level relation edges; v3 records (no relations)
 *  also match because `relations` is optional. */
const consoleRecordV4 = zod.object({
  tracks: zod.array(trackRecord),
  relations: zod.array(relationRecord).optional(),
})

/** v1/v2: one flat track per console (v1 lacks beatSeq/agent; both are
 *  optional here so old stamps validate). Hydration migrates to v3 shape. */
const consoleRecordV2 = zod.object({
  title: zod.string().nullable(),
  phase: zod.string().nullable(),
  percent: zod.number().nullable(),
  note: zod.string().nullable(),
  status: zod.enum(STATUS_VALUES),
  startedAt: zod.number(),
  updatedAt: zod.number(),
  revision: zod.number().int().nonnegative(),
  beatSeq: zod.number().int().nonnegative().optional(),
  beats: zod.array(beatRecord),
})

const consoleRecord = zod.union([consoleRecordV4, consoleRecordV2])

/** One document per session; a corrupt record is backed aside, never fatal. */
const progressConsoleDomain = defineDomain({
  name: 'progress_console',
  version: 4,
  compatibleVersions: [1, 2, 3],
  layout: 'per-record',
  invalidRecords: 'backup-and-skip',
  tables: { consoles: domainTable(consoleRecord) },
})

function cleanText(value, limit) {
  if (value === undefined) return undefined
  const trimmed = value.trim().slice(0, limit)
  return trimmed === '' ? null : trimmed
}

function cleanPercent(value) {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return Math.round(Math.min(100, Math.max(0, value)))
}

/**
 * One console per Session, holding a bounded list of tracks (goals). Plain
 * JSON, LRU-capped at the session level and per-console at the track level.
 * `sink` (optional) receives durable-write intents: `save(sessionId, state)`
 * after each mutation and `drop(sessionId)` when a console leaves memory.
 */
/**
 * Compact per-session summary for the client's cross-session list: track
 * headlines plus the newest beat of each, sorted by nothing — the route
 * orders by `lastActivity`. Works for live state and raw records alike.
 */
function buildSummary(sessionId, tracks) {
  const summarized = tracks.map(track => {
    const latest = track.beats[0] ?? null
    return {
      id: track.id,
      title: track.title ?? null,
      status: track.status ?? 'working',
      updatedAt: track.updatedAt ?? 0,
      beatCount: Array.isArray(track.beats) ? track.beats.length : 0,
      latest: latest === null ? null : {
        phase: latest.phase ?? null,
        at: latest.at ?? 0,
        status: latest.status ?? 'working',
        agent: latest.agent ?? null,
      },
    }
  })
  const lastActivity = summarized.reduce((max, track) => Math.max(max, track.updatedAt), 0)
  return { sessionId, tracks: summarized, lastActivity }
}

function createConsoleStore(beatCap, maxTrackedSessions, maxTracks, sink) {
  const states = new Map()
  const now = () => Date.now()

  function newTrack(title, timestamp) {
    return {
      id: randomUUID(),
      title: title ?? null,
      phase: null,
      percent: null,
      note: null,
      status: 'working',
      startedAt: timestamp,
      updatedAt: timestamp,
      revision: 0,
      beatSeq: 0,
      beats: [],
    }
  }

  function ensure(sessionId) {
    let state = states.get(sessionId)
    if (state === undefined) {
      state = { tracks: [], relations: [] }
      states.set(sessionId, state)
      evict()
    }
    return state
  }

  function evict() {
    while (states.size > maxTrackedSessions) {
      let oldestId
      let oldestAt = Infinity
      for (const [id, state] of states) {
        // A console with no tracks was just created by ensure(); it is the
        // newest there is, never the eviction candidate.
        const newest = state.tracks.length === 0
          ? Number.POSITIVE_INFINITY
          : state.tracks.reduce((max, track) => Math.max(max, track.updatedAt), 0)
        if (newest < oldestAt) {
          oldestAt = newest
          oldestId = id
        }
      }
      if (oldestId === undefined) break
      states.delete(oldestId)
      sink?.drop(oldestId)
    }
  }

  /**
   * Resolve the track a call targets.
   * - `track` (exact title or id) addresses one track; missing → throw.
   * - `title` exact-matches a track and updates it; otherwise it starts a new
   *   track (bounded by maxTracks) — that is how follow-up goals stay
   *   visually separate.
   * - neither addresses the most recently updated track; with no tracks at
   *   all, `mode === 'update'` creates an unnamed one.
   * In `'delete'` mode nothing is created and a non-matching title throws.
   */
  function resolveTrack(state, args, mode, agent = null) {
    if (typeof args.track === 'string' && args.track !== '') {
      const track = state.tracks.find(t => t.title === args.track || t.id === args.track)
      if (track === undefined) {
        const names = state.tracks.map(t => t.title ?? '(untitled)').join(', ')
        throw new Error(
          `progress: no track matching ${JSON.stringify(args.track)}`
          + (names === '' ? '' : `; open tracks: ${names}`),
        )
      }
      return track
    }
    if (args.title !== undefined) {
      const cleaned = cleanText(args.title, 200)
      const existing = state.tracks.find(t => t.title === cleaned)
      if (existing !== undefined) return existing
      if (mode === 'delete') {
        const names = state.tracks.map(t => t.title ?? '(untitled)').join(', ')
        throw new Error(
          `progress: no track titled ${JSON.stringify(cleaned ?? '')}`
          + (names === '' ? '' : `; open tracks: ${names}`),
        )
      }
      if (state.tracks.length >= maxTracks) {
        throw new Error(
          `progress: this console holds ${maxTracks} tracks; reset a finished `
          + "track first (action 'reset' with its title)",
        )
      }
      const track = newTrack(cleaned, now())
      state.tracks.push(track)
      if (!args.independent && args.parent === undefined && mode === 'update') {
        const root = state.tracks.find(t => t !== track && t.status !== 'done'
          && !state.relations.some(r => r.from.id === t.id && r.type === 'part-of'))
        if (root) applyRelations(state, { kind: 'track', id: track.id }, [{ type: 'part-of', to: root.id }], [])
      }
      return track
    }
    if (state.tracks.length === 0) return null
    if (mode === 'update') {
      let latest
      for (const track of state.tracks) {
        const beat = track.beats.find(b => b.agent === agent)
        if (beat && (!latest || beat.at >= latest.at)) latest = { track, at: beat.at }
      }
      if (latest) return latest.track
    }
    return state.tracks.reduce((a, b) => (b.updatedAt >= a.updatedAt ? b : a))
  }

  /** Resolve a relation target: beat id anywhere in the console, or a track
   *  by id or exact title. null when nothing matches. */
  function resolveRelationTarget(state, to) {
    if (typeof to !== 'string' || to === '') return null
    for (const track of state.tracks) {
      if (track.beats.some(beat => beat.id === to)) return { kind: 'beat', id: to }
    }
    const track = state.tracks.find(t => t.id === to || t.title === to)
    return track === undefined ? null : { kind: 'track', id: track.id }
  }

  /**
   * Apply declared relations from `fromRef`. Bad types and unresolvable
   * targets are collected in `dropped` (reported to the model) instead of
   * failing the call; duplicates are skipped.
   */
  function applyRelations(state, fromRef, specs, dropped) {
    if (!Array.isArray(specs)) return
    for (const spec of specs) {
      const type = spec?.type
      if (typeof type !== 'string' || !RELATION_TYPES.includes(type)) {
        dropped.push(`unknown relation type ${JSON.stringify(type ?? null)}`)
        continue
      }
      const to = resolveRelationTarget(state, spec?.to)
      if (to === null) {
        dropped.push(`no beat or track matching ${JSON.stringify(spec?.to ?? '')}`)
        continue
      }
      if (to.id === fromRef.id) {
        dropped.push(`self-link to ${spec.to}`)
        continue
      }
      if (fromRef.kind === 'track' && to.kind === 'track' && ['part-of', 'depends-on'].includes(type)) {
        const seen = new Set()
        const reachesSource = id => {
          if (seen.has(id)) return false
          seen.add(id)
          return id === fromRef.id || state.relations.some(r =>
            r.type === type && r.from.id === id && reachesSource(r.to.id))
        }
        if (reachesSource(to.id)) {
          dropped.push(`cycle: ${type} ${spec.to}`)
          continue
        }
        if (type === 'part-of') state.relations = state.relations.filter(r =>
          r.from.id !== fromRef.id || r.type !== type || r.to.id === to.id)
      }
      const duplicate = state.relations.some(existing =>
        existing.from.kind === fromRef.kind && existing.from.id === fromRef.id
        && existing.to.kind === to.kind && existing.to.id === to.id
        && existing.type === type)
      if (duplicate) continue
      state.relations.push({
        id: randomUUID(),
        type,
        from: { kind: fromRef.kind, id: fromRef.id },
        to,
        note: spec?.note === undefined ? null : cleanText(spec.note, 200),
        at: now(),
      })
    }
  }

  function linkGoals(state, track, patch, dropped) {
    const goals = (patch.dependsOn ?? []).map(to => ({ type: 'depends-on', to }))
    if (patch.parent) goals.push({ type: 'part-of', to: patch.parent })
    for (const goal of goals) {
      if (resolveRelationTarget(state, goal.to)?.kind !== 'track') {
        dropped.push(`unknown goal ${goal.to}`)
      } else {
        applyRelations(state, { kind: 'track', id: track.id }, [goal], dropped)
      }
    }
  }

  /** Drop relations whose endpoints no longer exist (beat trimmed, track gone). */
  function pruneDanglingRelations(state) {
    const beatIds = new Set()
    for (const track of state.tracks) {
      for (const beat of track.beats) if (beat.id !== undefined) beatIds.add(beat.id)
    }
    const trackIds = new Set(state.tracks.map(track => track.id))
    const alive = ref => (ref.kind === 'track' ? trackIds : beatIds).has(ref.id)
    state.relations = state.relations.filter(rel => alive(rel.from) && alive(rel.to))
  }

  /** Cap one track's feed, taking dangling relations with the trimmed beats. */
  function capBeats(state, track) {
    if (track.beats.length <= beatCap) return
    track.beats.length = beatCap
    pruneDanglingRelations(state)
  }

  function update(sessionId, patch) {
    const state = ensure(sessionId)
    let track = resolveTrack(state, patch, 'update')
    if (track === null) {
      track = newTrack(null, now())
      state.tracks.push(track)
    }
    const dropped = []
    linkGoals(state, track, patch, dropped)
    const hasContent = patch.phase !== undefined || patch.percent !== undefined
      || patch.status !== undefined || patch.note !== undefined || patch.title !== undefined
    const hasRelations = patch.relations?.length || patch.parent || patch.dependsOn?.length

    let beatId = null
    if (!hasRelations || hasContent) {
      track.revision += 1
      if (patch.phase !== undefined) track.phase = cleanText(patch.phase, 200)
      if (patch.note !== undefined) track.note = cleanText(patch.note, 500)
      if (patch.percent !== undefined) track.percent = cleanPercent(patch.percent)
      if (patch.status !== undefined) track.status = patch.status
      track.updatedAt = now()
      const previous = track.beats[0]
      track.beatSeq += 1
      const beat = {
        id: randomUUID(),
        seq: track.beatSeq,
        at: track.updatedAt,
        phase: track.phase,
        percent: track.percent,
        status: track.status,
        note: track.note,
        agent: null,
      }
      track.beats.unshift(beat)
      capBeats(state, track)
      beatId = beat.id
      if (!hasRelations && previous?.agent === 'Art Director' && track.beats.includes(previous)) {
        applyRelations(state, { kind: 'beat', id: beatId }, [{ type: 'related-to', to: previous.id }], dropped)
      }
    } else {
      // Relations-only call: no beat, no revision bump; edges originate from
      // the current goal.
      track.updatedAt = now()
    }
    if (hasRelations) {
      applyRelations(state, beatId === null ? { kind: 'track', id: track.id } : { kind: 'beat', id: beatId }, patch.relations, dropped)
    }
    sink?.save(sessionId, state)
    return { track, beatId, dropped }
  }

  /**
   * A subagent's report: one attributed beat in the root session's console,
   * on the track the call resolves to. The track's state fields
   * (title/phase/percent/status/note) belong to whoever reports them as
   * current — a subagent beat only feeds the beat list and the freshness
   * timestamp.
   */
  function addAttributedBeat(sessionId, agentName, patch) {
    const state = ensure(sessionId)
    let track = resolveTrack(state, patch, 'update', agentName)
    if (track === null) {
      track = newTrack(null, now())
      state.tracks.push(track)
    }
    const dropped = []
    linkGoals(state, track, patch, dropped)
    track.updatedAt = now()
    track.beatSeq += 1
    // Omitted fields become null: the record schema admits string|null, not
    // undefined, and the domain validates every write.
    const beat = {
      id: randomUUID(),
      seq: track.beatSeq,
      at: track.updatedAt,
      phase: patch.phase === undefined ? null : cleanText(patch.phase, 200),
      percent: patch.percent === undefined ? null : cleanPercent(patch.percent),
      status: patch.status ?? 'working',
      note: patch.note === undefined ? null : cleanText(patch.note, 500),
      agent: agentName,
    }
    track.beats.unshift(beat)
    capBeats(state, track)
    if (Array.isArray(patch.relations) && patch.relations.length > 0) {
      applyRelations(state, { kind: 'beat', id: beat.id }, patch.relations, dropped)
    }
    sink?.save(sessionId, state)
    return { track, beatId: beat.id, dropped }
  }

  /** Delete the targeted track (tool `reset`); the last track removes the
   *  console entirely so the panel returns to its empty state. */
  function dropTrack(sessionId, patch) {
    const state = states.get(sessionId)
    if (state === undefined) return false
    const track = resolveTrack(state, patch ?? {}, 'delete')
    if (track === null) return false
    state.tracks = state.tracks.filter(candidate => candidate !== track)
    pruneDanglingRelations(state)
    if (state.tracks.length === 0) {
      states.delete(sessionId)
      sink?.drop(sessionId)
    } else {
      sink?.save(sessionId, state)
    }
    return true
  }

  /** The panel's Clear console: every track goes; the console empties. */
  function clear(sessionId) {
    if (states.delete(sessionId)) sink?.drop(sessionId)
  }

  function view(sessionId) {
    const state = states.get(sessionId)
    if (state === undefined) return null
    const tracks = [...state.tracks].reverse()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(track => ({ ...track, beats: track.beats.map(beat => ({ ...beat })) }))
    return {
      sessionId,
      tracks,
      relations: state.relations.map(rel => ({ ...rel, from: { ...rel.from }, to: { ...rel.to } })),
    }
  }

  function drop(sessionId) {
    states.delete(sessionId)
  }

  /**
   * Load one persisted record. v3 records carry tracks; v1/v2 flat records
   * migrate into a single track (beats cloned so later mutations never alias
   * the domain's in-memory state; counters restart above the highest stored
   * seq when absent).
   */
  function hydrate(sessionId, record) {
    let tracks
    let relations
    if (Array.isArray(record.tracks)) {
      tracks = record.tracks.map(track => {
        const beats = track.beats.map(beat => ({ id: randomUUID(), agent: null, ...beat }))
        const highestSeq = beats.reduce((max, beat) => Math.max(max, beat.seq ?? 0), 0)
        return { ...track, beatSeq: track.beatSeq ?? highestSeq, beats }
      })
      relations = Array.isArray(record.relations) ? record.relations : []
    } else {
      const beats = (record.beats ?? []).map(beat => ({ id: randomUUID(), agent: null, ...beat }))
      const highestSeq = beats.reduce((max, beat) => Math.max(max, beat.seq ?? 0), 0)
      tracks = [{
        id: randomUUID(),
        title: record.title ?? null,
        phase: record.phase ?? null,
        percent: record.percent ?? null,
        note: record.note ?? null,
        status: record.status ?? 'working',
        startedAt: record.startedAt ?? 0,
        updatedAt: record.updatedAt ?? 0,
        revision: record.revision ?? 0,
        beatSeq: record.beatSeq ?? highestSeq,
        beats,
      }]
      relations = []
    }
    if (tracks.length > maxTracks) {
      tracks = tracks.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, maxTracks)
    }
    const state = { tracks, relations }
    pruneDanglingRelations(state)
    states.set(sessionId, state)
  }

  /** After hydration, bring the store back under the LRU cap. */
  function trim() {
    evict()
  }

  function summarize(sessionId) {
    const state = states.get(sessionId)
    return state === undefined ? null : buildSummary(sessionId, state.tracks)
  }

  /** Summary of a raw record (any compatible version); flat v1/v2 records
   *  count as a single unnamed track. */
  function summarizeRecord(sessionId, record) {
    const tracks = Array.isArray(record.tracks) ? record.tracks : [record]
    return buildSummary(sessionId, tracks)
  }

  return { update, addAttributedBeat, dropTrack, clear, view, drop, hydrate, trim, summarize, summarizeRecord }
}

function sendJson(res, status, payload) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

function sendMethodNotAllowed(res, allow) {
  res.statusCode = 405
  res.setHeader('allow', allow)
  res.end()
}

/** Collect a bounded request body as UTF-8 text; null past the ceiling (stream drained). */
async function readBoundedBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) {
      // Drain the remainder so the refusal is a readable response, not a socket cut.
      req.resume()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

export async function apply(ctx, config) {
  const beatCap = config.beatCap ?? 60
  const maxTrackedSessions = config.maxTrackedSessions ?? 64
  const maxTracks = config.maxTracksPerSession ?? 8
  const maxListedSessions = config.maxListedSessions ?? 24

  // Durable store: one record per session in the progress_console domain.
  const domain = await ctx.storageDomain.open(progressConsoleDomain)
  ctx.effect(() => () => domain.close(), 'progress-console: close storage domain')
  const table = domain.table('consoles')

  const persistError = error => {
    ctx.logger?.warn?.(`progress-console: durable write failed: ${String(error)}`)
  }
  const sink = {
    save: (sessionId, state) => {
      // Snapshot: the write chain serializes later, so the queued record must
      // not alias arrays the store keeps mutating.
      const record = {
        tracks: state.tracks.map(track => ({
          ...track,
          beats: track.beats.map(beat => ({ ...beat })),
        })),
        relations: state.relations.map(rel => ({ ...rel, from: { ...rel.from }, to: { ...rel.to } })),
      }
      table.put(sessionId, record).catch(persistError)
    },
    drop: sessionId => {
      table.delete(sessionId).catch(persistError)
    },
  }
  const store = createConsoleStore(beatCap, maxTrackedSessions, maxTracks, sink)

  ctx.on('progress-console/report', ({ sessionId, agent, ...patch }) => {
    const current = store.view(sessionId)?.tracks.find(t => t.title === patch.title)
    const latest = current?.beats[0]
    if (latest && beatCap > 1) patch.relations = [{ type: 'related-to', to: latest.id }]
    const result = store.addAttributedBeat(sessionId, agent, patch)
    return { trackId: result.track.id, beatId: result.beatId, dropped: result.dropped }
  })

  function boardView(sessionId) {
    const view = store.view(sessionId)
    const review = ctx.bail('art-director/state', sessionId)
    if (!review) return view
    const outcome = view?.tracks.find(t => t.id === review.trackId)
    if (outcome) {
      if (!['accepted', 'override'].includes(review.status)) {
        outcome.status = ['incomplete', 'stopped'].includes(review.status) || outcome.status === 'blocked'
          ? 'blocked' : 'working'
        if (outcome.percent === 100) outcome.percent = null
      }
      if (!outcome.phase || outcome.beats[0]?.agent === 'Art Director') {
        outcome.phase = outcome.beats[0]?.phase ?? review.title
        outcome.note = null
      }
    }
    return { sessionId, tracks: [], relations: [], ...view, review }
  }

  function response(sessionId, result) {
    const view = boardView(sessionId)
    const board = (view?.tracks ?? []).map(track => {
      const links = view.relations.filter(r => r.from.id === track.id && r.to.kind === 'track')
        .map(r => `${r.type} ${view.tracks.find(t => t.id === r.to.id)?.title ?? r.to.id}`)
      return [track.title ?? track.id, track.status, ...links].join(' | ')
    })
    return { ok: !result?.dropped.length, revision: result?.track.revision ?? 0,
      trackId: result?.track.id ?? null, beatId: result?.beatId ?? null, dropped: result?.dropped ?? [], board }
  }

  // Hydrate from disk, then bring the store back under the LRU cap.
  for (const [sessionId, record] of table.entries()) store.hydrate(sessionId, record)
  store.trim()

  /** Display name for a subagent's beats: the model-facing name path
   *  ("reviewer/checker"), falling back to a short session-id tail. */
  const subagentName = (agent, sessionId) => {
    try {
      const names = ctx.subagents.namesOf(agent)
      if (typeof names?.self === 'string' && names.self !== '') return names.self
    } catch {
      // Name lookup unavailable; the id tail still disambiguates.
    }
    return sessionId.slice(-6)
  }

  // NOTE: no `session/disposed` cleanup here on purpose. DSH retires a
  // session's host scope whenever its reference count hits zero — i.e. every
  // time the user navigates away from it — and fires `session/disposed` as
  // part of that routine lifecycle, not just on deletion. Dropping consoles
  // there erased the track of every session the user left. Consoles now
  // survive navigation; the LRU (maxTrackedSessions) bounds memory, and
  // eviction takes the durable record with it.

  ctx.tools.register(defineTool({
    name: 'progress',
    description: TOOL_DESCRIPTION,
    parameters: {
      action: {
        type: 'string',
        enum: ACTION_VALUES,
        description: "'inspect' lists goals and connections. 'reset' deletes a track. Default: update.",
      },
      title: {
        type: 'string',
        description: 'Name of the goal this track covers. A title matching no existing track starts a new track (previous tracks stay visible); an exact match updates that track. Omit to update the current track.',
      },
      track: {
        type: 'string',
        description: 'Target an existing track by exact title or id; defaults to the current (most recently updated) track.',
      },
      parent: { type: 'string', description: 'Parent goal title. New goals otherwise join the oldest open root.' },
      independent: { type: 'boolean', description: 'Start a separate unrelated root, without automatic grouping.' },
      dependsOn: { type: 'array', items: { type: 'string' }, description: 'Existing prerequisite goal titles, e.g. ["Build"]. Links persist when beats expire.' },
      phase: {
        type: 'string',
        description: 'Short present-tense label of what you are doing right now, e.g. "Checking how the parser handles comments".',
      },
      percent: {
        type: 'number',
        description: 'Overall completion estimate for this track from 0 to 100; omit when no honest estimate exists.',
      },
      status: {
        type: 'string',
        enum: STATUS_VALUES,
        description: "Track state: 'working' (default), 'blocked' when you cannot continue without the user, 'done' when the track completes.",
      },
      note: {
        type: 'string',
        description: 'One short sentence of detail shown under the phase.',
      },
      relations: {
        type: 'array',
        description: 'Declare whenever a beat builds on, contradicts, blocks, or supersedes an earlier one, or two goals share a root cause — do not wait to be asked. Each entry {to, type, note?}: `to` is a beat id (returned by earlier progress calls as beatId) or a goal title; `type` is the kind of relationship. Entries that cannot be resolved are dropped and reported in the result.',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            to: {
              type: 'string',
              description: 'Beat id or goal title this relation points at.',
            },
            type: {
              type: 'string',
              enum: RELATION_TYPES,
              description: 'Kind of relationship, e.g. "caused-by" or "blocks".',
            },
            note: {
              type: 'string',
              description: 'One short sentence clarifying the relation.',
            },
          },
        },
      },
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      const agent = exec.agent
      const sessionId = agent?.session?.id
      if (sessionId === undefined) throw new Error('progress: this execution has no bound session')

      // Subagent reports aggregate into the root session's console — the one
      // the user watches — attributed to the subagent. rootOf returns the
      // agent itself for a tree root; tree access can throw mid-teardown, in
      // which case the report falls back to the agent's own session.
      let rootSessionId = sessionId
      let attribution = null
      try {
        const rootAgent = ctx.subagents.rootOf(agent)
        if (rootAgent !== agent) {
          rootSessionId = rootAgent.session.id
          attribution = subagentName(agent, sessionId)
        }
      } catch {
        rootSessionId = sessionId
        attribution = null
      }

      if (args.action === 'inspect') return response(rootSessionId)
      if (args.action === 'reset') {
        if (attribution !== null) throw new Error('Only the main agent can reset a goal')
        store.dropTrack(sessionId, args)
        return response(sessionId)
      }
      const result = attribution === null ? store.update(sessionId, args)
        : store.addAttributedBeat(rootSessionId, attribution, args)
      return response(rootSessionId, result)
    },
  }))

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: STATE_PATH,
    handler: (req, res) => {
      // No manual auth gate: since DSH 0.3.0 the webserver enforces route
      // authentication itself (`auth` defaults to required; anonymous
      // requests are refused before the handler runs, and the admitted Peer
      // arrives as the handler's third argument).
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendMethodNotAllowed(res, 'GET')
        return
      }
      const url = new URL(String(req.url), 'http://localhost')
      const sessionId = url.searchParams.get('sessionId')
      sendJson(res, 200, {
        view: sessionId === null ? null : boardView(sessionId),
        now: Date.now(),
      })
    },
  }), 'progress-console: GET /progress-console/state')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SESSIONS_PATH,
    handler: (req, res) => {
      // No manual auth gate: since DSH 0.3.0 the webserver enforces route
      // authentication itself (`auth` defaults to required; anonymous
      // requests are refused before the handler runs, and the admitted Peer
      // arrives as the handler's third argument).
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        sendMethodNotAllowed(res, 'GET')
        return
      }
      // Disk is the source of truth (the LRU may have evicted idle consoles
      // from memory); live state wins where both exist, being fresher.
      const rows = new Map()
      for (const [sessionId, record] of table.entries()) {
        rows.set(sessionId, store.summarize(sessionId) ?? store.summarizeRecord(sessionId, record))
      }
      const sessions = [...rows.values()]
        .filter(row => row.tracks.length > 0)
        .sort((a, b) => b.lastActivity - a.lastActivity)
        .slice(0, maxListedSessions)
      sendJson(res, 200, { sessions, now: Date.now() })
    },
  }), 'progress-console: GET /progress-console/sessions')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: RESET_PATH,
    handler: async (req, res) => {
      // Auth gated by the webserver (see the state route's comment).
      if (req.method !== 'POST') {
        sendMethodNotAllowed(res, 'POST')
        return
      }
      const essence = String(req.headers['content-type']).split(';', 1)[0]?.trim().toLowerCase()
      if (essence !== 'application/json') {
        sendJson(res, 415, { code: 'unsupported-media-type', message: 'content-type must be application/json' })
        return
      }
      let text
      try {
        text = await readBoundedBody(req)
      } catch {
        sendJson(res, 400, { code: 'bad-request', message: 'unreadable request body' })
        return
      }
      if (text === null) {
        sendJson(res, 413, { code: 'payload-too-large', message: 'request body is too large' })
        return
      }
      let body
      try {
        body = JSON.parse(text)
      } catch {
        sendJson(res, 400, { code: 'bad-request', message: 'request body is not JSON' })
        return
      }
      const sessionId = body !== null && typeof body === 'object' ? body.sessionId : undefined
      if (typeof sessionId !== 'string' || sessionId === '') {
        sendJson(res, 400, { code: 'bad-request', message: 'sessionId must be a non-empty string' })
        return
      }
      store.clear(sessionId)
      sendJson(res, 200, { view: store.view(sessionId), now: Date.now() })
    },
  }), 'progress-console: POST /progress-console/reset')

  // Agent awareness: a short directive in every assembled system prompt, so
  // the console is an operational duty rather than one tool among many. The
  // order sits between the canonical tool block (5000) and deliverable
  // references (9000); no installed plugin claims a custom order there.
  ctx.systemPrompt.section({
    name: 'progress_console',
    order: 8500,
    interpolate: false,
    text: PROGRESS_DIRECTIVE,
  })
}
