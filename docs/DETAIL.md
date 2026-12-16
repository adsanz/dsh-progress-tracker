# Progress console

Progress console adds a **Progress** entry to the left sidebar. It is an operational console for long-running work: while the model works, it reports milestones with the `progress` tool, and the panel shows the live state — current phase, optional percent, status, and a recent-beat history — so you can follow what is happening without reading the transcript.

## Watch and steer

Open **Progress** in the sidebar for the current conversation.

1. Start on **Board**. Children are parts of the outcome above them. Dependency badges identify prerequisites; they do not prevent agents from starting work. Open recent beats to see who last changed direction and why.
2. Switch to **Beats** for the retained history per goal, or **Map** for the graph of goals, beats and relationships.
3. Select **Steer here** on a goal and send a short correction, for example "Keep the camera fixed and compare the junction again." The session receives a normal message prefixed with `[Goal title]`. **Whole session** removes the prefix. Guidance queues while work is running.
4. **Clear console** removes all tracks and links after confirmation. It does not erase the conversation, undo work or stop an active visual review.

## Agent contract

Use `progress` for meaningful milestones: starting a deliverable, finding evidence, changing direction, encountering a blocker or verifying the result. Reuse goal names instead of creating a goal for every step.

| Input | Meaning |
| --- | --- |
| `action` | `update` by default. `inspect` reads the compact board without a beat. `reset` deletes a goal and incident links; only the lead can reset. |
| `title`, `track` | An exact `title` match reuses a goal; a new title creates one. `track` selects an existing title or ID. Omit both on updates to prefer the reporting agent's latest retained goal. |
| `parent` | Existing goal title. Stores a `part-of` link and replaces a previous parent. New goals normally join the oldest unfinished root. |
| `independent` | Set to `true` when creating an unrelated root to skip automatic parenting. |
| `dependsOn` | Array of existing prerequisite titles. Adds durable `depends-on` links. |
| `phase`, `note` | Short activity label and one sentence of supporting evidence. |
| `status`, `percent` | `working`, `blocked` or `done`; optional honest estimate from 0 to 100. |
| `relations` | Array of `{to, type, note?}`. Target a retained beat ID, goal title or goal ID. |

Use `part-of` for containment, `depends-on` for prerequisites, `blocks` for an obstacle, `caused-by` or `leads-to` for cause and effect, `contradicts` for conflicting findings and `related-to` for other connections. With a normal update, `relations` originate from the new beat. To link existing goals without another beat, the lead can send just `track` and the link fields:

```json
{"track":"Capture","parent":"City","dependsOn":["Bake"]}
```

The result reports unresolved targets, self-links and same-type parent or dependency cycles in `dropped` with `ok: false`. Valid changes can still be saved. Use `inspect` to find the correct goal and retry only the missing link. Repeated identical links are ignored. Expired beats and reset goals lose their links.

Worker beats are attributed in the root session. They can add goals and links but do not overwrite the lead's stored status or percentage. A worker's `reset` raises an error. Explicit `track` targeting is safest when several agents work in parallel.

## Art Director integration

With the companion enabled, `progress-console/report` accepts attributed beats from the review host. `art-director/state` supplies the current review for the displayed session. Neither plugin needs to import the other's code.

The review card lists the requested views, review round and most recent score. Expand a round to inspect each finding. While review is pending, the linked goal cannot display completion. A stopped or incomplete run shows the goal as blocked. Once accepted, the lead's own status applies; visual sign-off alone does not mean the build passed.

**Stop reviews** cancels supervision, not the coding session. **Override & accept** records human acceptance separately from a critic verdict. Confirm with a second click within four seconds. If the run changed, refresh the displayed state before trying again.

## Retention

The profile patch controls `beatCap` (60 beats per track), `maxTracksPerSession` (8 goals) and `maxTrackedSessions` (64 consoles). At the goal limit the lead must explicitly reset a finished goal. Evicting a console also deletes its persisted record.

## Limitations

- Console state is telemetry, not session log data: the `progress` tool calls remain in the transcript, while the derived console state lives in the plugin's storage domain (`progress_console`, one validated record per session) and survives Host restarts. Corrupt records are backed aside rather than breaking activation. Records from older schema generations (flat single-track consoles) are migrated on load.
- The panel follows the session open in the conversation and shows one session's console at a time.
- The panel refreshes on a two-second poll, so beats appear within about two seconds of a tool call.

## Cross-session tracker list

`GET /progress-console/sessions` returns one summary per console that still
holds tracks: track headlines (id, title, status, beatCount, newest beat) plus
`lastActivity`, sorted most-recent-first and capped by `maxListedSessions`
(default 24). Live in-memory state wins where both a stored and a live
record exist. The client renders this as a collapsible section at the
top of the panel; jumping to a session uses the workspace service's
`openSession` (session navigation belongs to the view owner, not the sessions
service).
