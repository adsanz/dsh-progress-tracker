# DSH Progress Console

A [DeepSeek Harness](https://www.npmjs.com/package/@deepseek-ai/dsh-base) plugin that adds a live **Progress Console** to the sidebar — an operational console for steering a model that works too fast to read its output. It is not a goal or todo list: the model reports short, frequent beats while it works, and you watch the state live and steer the session from the panel.

![Mind-map view of the Progress Console](docs/screenshot-map.png)

## What it does

- **Live sidebar console** — the model calls the `progress` tool with a one-line phrase per meaningful step (start investigating, discover something, pivot, finish a stage); the panel polls every two seconds and renders the feed. Cheap for the model, comprehensive for you.
- **Multi-goal tracks** — a `title` that matches no existing track starts a new track (goal). Each track renders as its own card with a status pill, progress bar, and beat history, so work on different goals never bleeds into one another. The `track` parameter targets a specific track by title.
- **Subagent attribution** — beats reported by subagents are aggregated into the root session's console and labeled with the subagent's name or path, so you can see who is doing what.
- **Mind-map view** — a Beats/Map toggle switches between track cards and a deterministic SVG mind map: a spine, one node per track, a fan-out of beats per track, and **typed relation edges** between beats and goals (`related-to`, `caused-by`, `leads-to`, `blocks`, `depends-on`, `contradicts`, `part-of`), with a legend and per-type color/dash encoding.
- **Steering** — a steer form in the panel sends a message straight into the session; Clear (two-step confirm) empties the console.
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
3. Refresh the page.

No `npm install` is needed inside the repo: as a linked bundle, the plugin's bare imports resolve from your existing DSH installation's `node_modules` (they are declared in `peerDependencies`). If you ever publish it to a registry, those peers install with the consumer's DSH.

> Note: on some DSH builds the first *enable* after a *disable* does not land in the profile composition — toggling enable a second time fixes it.

## Using it (for the model)

The `progress` tool takes `action` (`update`/`reset`) plus any of `title`, `track`, `phase`, `percent`, `status`, `note`, and `relations`. A system-prompt directive tells every agent to keep the console current with frequent, cheap calls; a new `title` starts a new track.

`relations` declares how a report connects to other beats or goals — each entry is `{to, type, note?}` where `to` is a beat id (returned by earlier calls as `beatId`) or a goal title. Unresolvable references are dropped and reported; a call with only `relations` adds edges without creating a beat (edges then originate from the current goal).

## Configuration

Override in your profile's patch layer (`cordis.patch.yml`), under this bundle's config:

| Key | Default | Meaning |
| --- | --- | --- |
| `beatCap` | `60` | Beats kept per track; oldest trimmed, dangling relations pruned. |
| `maxTracksPerSession` | `8` | Tracks per console; exceeding it throws guidance instead of dropping history. |
| `maxTrackedSessions` | `64` | LRU cap on in-memory consoles. |
| `maxListedSessions` | `24` | Cap on the cross-session list (most recent first). |

## Architecture

| File | Role |
| --- | --- |
| `index.js` | Host plugin: `progress` tool, HTTP routes (`/progress-console/state`, `/progress-console/reset`, `/progress-console/sessions`), system-prompt directive, `storageDomain` record schemas (v4 + migrations), LRU session state. |
| `client.js` | Web client: sidebar slot panel, polling, track cards, mind-map SVG with relation edges and legend, steer form. |
| `locale/*.json` | GUI detail-page metadata (en/es/zh); the UI dictionaries live in `client.js`. |
| `cordis.patch.yml` | The bundle's composition patch (inserts the plugin row). |
| `docs/DETAIL.md` | Deeper design notes: schema versions and migration behavior, lifecycle decisions, event wiring. |
| `icon.svg` | Sidebar entry icon. |

## License

[MIT](LICENSE) © adsanz