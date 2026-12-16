# DSH Progress Console

A [DeepSeek Harness](https://www.npmjs.com/package/@deepseek-ai/dsh-base) sidebar for watching and steering an agent's work. The lead agent organizes the board, links goals and reports short updates called **beats**. Operators can follow several agents without having to maintain a task list or read every tool call.

<img src="docs/board.png" width="420" alt="Board with a City goal, nested Bake and Capture goals, and an Art Director rejection">

*Example session with simulated data. The visual review card is supplied by the optional Art Director integration.*

## What it does

- **Live sidebar console** — the model calls the `progress` tool with a one-line phrase per meaningful step (start investigating, discover something, pivot, finish a stage); the panel polls every two seconds and renders the feed. Cheap for the model, comprehensive for you.
- **Board** (default) — scan goal, completion, blocker and link counts. Follow nested goals, dependencies and each goal's latest update. Expand recent beats for context.
- **Beats** — inspect track cards, progress estimates, status and retained history.
- **Subagent attribution** — beats reported by subagents are aggregated into the root session's console and labeled with the subagent's name or path, so you can see who is doing what.
- **[Map](docs/screenshot-map.png)** — inspect the graph of goals, beats and typed relationships, with a legend for the edge colors and patterns.
- **Steering** — send guidance to the whole session or select **Steer here** on a goal. This adds the goal title to the message, not a new conversation or a direct command to a worker.
- **Cross-session list** — a collapsible section in the panel lists every session that has a progress tracker; one click jumps straight to that session's console, no detour through the session switcher.
- **Persistence** — consoles are stored through DSH's `storageDomain` service (JSON backend, one document per session under `~/.dsh/storages/progress_console/`), with record-schema migrations across versions 1→4.
- **Locales** — English, Spanish, and Chinese.

## Requirements

- DeepSeek Harness **0.3.0-rc.2** or newer in the 0.3.x line (declared via `engines.dsh`; peer dependencies: `@deepseek-ai/dsh-tools`, `@deepseek-ai/dsh-storage-domain`, `@deepseek-ai/schemastery`, `zod`).
- The DSH Web GUI — the panel is a web client slot.

## Install

The bundle is designed to be **link-installed** from a clone of this repo:

1. In the DSH GUI, open **Plugins** and install a bundle pointing at this folder (or via the plugin manager with the absolute path of the repo folder).
2. Enable the bundle (`@local/progress-console`).
3. Reload DSH Web and open **Progress**. If a running host has not loaded the plugin, restart it after active tasks finish.

Alternatively, from the clone's root:

```sh
dsh plugin --profile web add "link:$(pwd)"
```

No `npm install` is needed inside the repo: as a linked bundle, the plugin's bare imports resolve from your existing DSH installation's `node_modules` (they are declared in `peerDependencies`). If you ever publish it to a registry, those peers install with the consumer's DSH.

> Note: on some DSH builds the first *enable* after a *disable* does not land in the profile composition — toggling enable a second time fixes it.

## Let the agent run the board

Example prompt:

> Own the Progress board for this task. Keep one outcome, show the build and capture work beneath it, and link the capture to its prerequisite. Report findings and changes of direction. Only ask me to steer if you are blocked.

The host adds a directive to the agent's prompt. Actual progress still depends on agents calling `progress`: the board does not infer completion from tool output or enforce a dependency scheduler.

Example `progress` arguments, one call per line:

```jsonl
{"title":"City","phase":"Establishing the reference views"}
{"title":"Bake","parent":"City","phase":"Building the street frontage"}
{"track":"Bake","status":"done","percent":100,"phase":"Verified ground contact"}
{"title":"Capture","parent":"City","dependsOn":["Bake"],"phase":"Rendering matched views"}
{"track":"Capture","phase":"Found a gap at the corner","relations":[{"type":"related-to","to":"Bake","note":"Check the footprint"}]}
{"action":"inspect"}
```

`title` creates or reuses a goal. `track` selects an existing goal by title or ID. `parent` and `dependsOn` link goals even after their early beats expire. New goals automatically join the oldest unfinished root unless given an explicit parent or `independent: true`. Use `inspect` after resuming to recover the compact board without adding a beat.

The result includes `trackId`, `beatId`, `revision`, `board`, `ok` and `dropped`. If `ok` is false, the beat may already be saved. Correct the missing links rather than posting the beat again. See the [operator and tool guide](docs/DETAIL.md) for link types, attribution and reset behavior.

## Optional visual review

Link `@local/art-director` in the same DSH Web profile. Ask the lead to start a supervised visual task using the same outcome title. Art Director posts attributed updates and links each to the preceding beat on that goal when available. Expand a review round for its verdict, scores, observations and repairs.

**Stop reviews** ends supervision without stopping the coding agent. **Override & accept** records an operator decision, not a critic pass. Both require confirmation. A visual pass does not close the goal: the lead still verifies technical requirements and marks it done. Without Art Director the console operates independently.

## Configuration

Override in your profile's patch layer (`cordis.patch.yml`), under this bundle's config:

| Key | Default | Meaning |
| --- | --- | --- |
| `beatCap` | `60` | Beats kept per track; oldest trimmed, dangling relations pruned. |
| `maxTracksPerSession` | `8` | Tracks per console; exceeding it throws guidance instead of dropping history. |
| `maxTrackedSessions` | `64` | Console retention cap; eviction also removes the stored record. |
| `maxListedSessions` | `24` | Cap on the cross-session list (most recent first). |

## Architecture

| File | Role |
| --- | --- |
| `index.js` | Host plugin: `progress` tool, HTTP routes (`/progress-console/state`, `/progress-console/reset`, `/progress-console/sessions`), system-prompt directive, `storageDomain` record schemas (v4 + migrations), LRU session state. |
| `client.js` | Web client: sidebar, polling, Board/Beats/Map, optional review card and goal-scoped steering. |
| `locale/*.json` | GUI detail-page metadata (en/es/zh); the UI dictionaries live in `client.js`. |
| `cordis.patch.yml` | The bundle's composition patch (inserts the plugin row). |
| `docs/DETAIL.md` | Operator workflow, tool arguments, shared events and data lifecycle. |
| `icon.svg` | Sidebar entry icon. |

## License

[MIT](LICENSE) © adsanz