# Progress console

Progress console adds a **Progress** entry to the left sidebar. It is an operational console for long-running work: while the model works, it reports milestones with the `progress` tool, and the panel shows the live state — current phase, optional percent, status, and a recent-beat history — so you can follow what is happening without reading the transcript.

## Usage

- The panel appears in the sidebar as **Progress**; select it to open the console for the session currently displayed in the conversation.
- The model updates the console with the `progress` tool: a short phase label, an optional percent (0–100), a status (`working`, `blocked`, `done`), and at most one short note per call. It is encouraged to report **often but cheap** — a phrase each time it starts investigating something, discovers something, pivots, or finishes a stage — so the beat feed is a comprehensive window into its work. The plugin also places a short directive in every system prompt, so agents pick the habit up on their own.
- **Multiple goals stay separate**: a `title` that matches no existing track starts a new track; the previous track keeps its own card, bar, and beat history. The model can target a track by title with the `track` parameter. Each console holds a bounded number of tracks (default 8); `reset` deletes one track.
- **Two views**: the header toggle switches between **Beats** (track cards with the full beat history) and **Map** (a mind map: one node per track, fanning out to its beats in order — the map of what the model is working through).
- **Relations**: the `progress` tool accepts a `relations` list — `{to, type, note?}` where `to` is a beat id (returned by earlier calls) or a goal title, and `type` is one of `related-to`, `caused-by`, `leads-to`, `blocks`, `depends-on`, `contradicts`, `part-of`. Declared edges are drawn on the mind map (color and dash per type, tooltips with the full sentence) and as chips under beats and goals in the list view. Unresolvable references are dropped and reported; dangling edges are pruned when a beat is trimmed or a track deleted. A call with only `relations` (no phase/percent/status/note/title) adds edges without creating a beat — edges then originate from the current goal.
- **Steer from the panel**: the box at the bottom sends guidance into the session as a user message; it queues while the model is running.
- **Multi-agent sessions**: reports from subagents — at any depth in the tree — aggregate into the root session's console, which is the one the panel shows. Each subagent beat is attributed with a chip carrying its name path (e.g. `reviewer/checker`). A subagent's update never changes a track's status fields: the pill, phase, and percent reflect the agent's own reports, while the shared beat feed shows everyone's. Subagents cannot clear tracks (`reset` is ignored for them).
- **Clear console** empties every track after a confirming click; the console returns to its empty state until the model reports again.
- Retention is configurable in the profile patch layer: `beatCap` (beats kept per track, default 60), `maxTracksPerSession` (tracks per console, default 8), and `maxTrackedSessions` (consoles kept, default 64).

## Limitations

- Console state is telemetry, not session log data: the `progress` tool calls remain in the transcript, while the derived console state lives in the plugin's storage domain (`progress_console`, one validated record per session) and survives Host restarts. Corrupt records are backed aside rather than breaking activation. Records from older schema generations (flat single-track consoles) are migrated on load.
- The panel follows the session open in the conversation and shows one session's console at a time.
- The panel refreshes on a two-second poll, so beats appear within about two seconds of a tool call.

## Cross-session tracker list

`GET /progress-console/sessions` returns one summary per console that still
holds tracks: track headlines (id, title, status, beatCount, newest beat) plus
`lastActivity`, sorted most-recent-first and capped by `maxListedSessions`
(default 24). Disk is the source of truth — live in-memory state wins where
both exist, being fresher — so consoles evicted from the LRU but still
persisted still list. The client renders this as a collapsible section at the
top of the panel; jumping to a session uses the workspace service's
`openSession` (session navigation belongs to the view owner, not the sessions
service).
