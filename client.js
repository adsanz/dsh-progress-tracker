/**
 * Progress Console — Client half.
 *
 * Registers the sidebar panel entry and its main panel. The panel follows the
 * session shown in the conversation, reads the Host console over two small
 * HTTP routes (a two-second poll while open), and sends user guidance through
 * the session-scoped conversation service. All styling uses host theme tokens.
 */
window.__ModuleLoader__.load({
  id: '@local/progress-console',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useState } = React

    const PANEL_ID = 'progress-console'
    const NS = 'progress-console'
    const STATE_PATH = '/progress-console/state'
    const RESET_PATH = '/progress-console/reset'
    const SESSIONS_PATH = '/progress-console/sessions'
    const POLL_MS = 2000
    const STALE_MS = 45000

    const dictionaries = {
      en: {
        panel: 'Progress',
        heading: 'Progress console',
        'status.working': 'Working',
        'status.blocked': 'Blocked',
        'status.done': 'Done',
        phaseNone: 'No phase reported',
        beatNone: '(no phase)',
        'time.justNow': 'just now',
        'time.seconds': '{count}s',
        'time.minutes': '{count}m',
        'time.hours': '{count}h',
        'time.days': '{count}d',
        updated: 'Updated {time}',
        trackAge: 'Track age {time}',
        stale: 'No update for {time} — the model may be working silently.',
        beats: 'Recent beats',
        'empty.title': 'No progress reported yet',
        'empty.body': 'While the session works, the model reports milestones with the progress tool and this console lights up.',
        noSession: 'No session is open.',
        'steer.placeholder': 'Send guidance to the session…',
        'steer.label': 'Guidance',
        'steer.send': 'Send',
        'steer.sending': 'Sending…',
        'notice.sent': 'Guidance sent.',
        'notice.cleared': 'Console cleared.',
        'steer.failed': 'Could not send: {error}',
        clear: 'Clear console',
        'clear.confirm': 'Confirm clear?',
        openConversation: 'Open conversation',
        loading: 'Loading…',
        'fetchFailed': 'Console unavailable: {error}',
        percentAria: 'Progress',
        'view.group': 'Console view',
        'view.beats': 'Beats',
        'view.board': 'Board',
        'board.goals': 'Goals',
        'board.links': 'Links',
        'board.focus': 'Steering: {title}',
        'board.all': 'Whole session',
        'board.steer': 'Steer here',
        'review.label': 'Art Director',
        'review.round': 'Round {n}/{total}',
        'review.stop': 'Stop reviews',
        'review.accept': 'Override & accept',
        'review.confirm': 'Confirm?',
        'review.awaiting': 'Awaiting frames',
        'review.reviewing': 'Reviewing',
        'review.revise': 'Rework',
        'review.accepted': 'Accepted',
        'review.incomplete': 'Incomplete',
        'review.override': 'Operator accepted',
        'review.stopped': 'Stopped',
        'view.map': 'Map',
        'map.aria': 'Mind map of the progress tracks and their beats',
        'map.hierarchy': 'track → beats',
        untitled: 'Untitled track',
        'rel.related-to': 'related to',
        'rel.caused-by': 'caused by',
        'rel.leads-to': 'leads to',
        'rel.blocks': 'blocks',
        'rel.depends-on': 'depends on',
        'rel.contradicts': 'contradicts',
        'rel.part-of': 'part of',
        'sessions.group': 'Sessions with trackers',
        'sessions.empty': 'No sessions have progress tracks yet.',
        'sessions.current': 'current',
        'sessions.trackCount': '{n} tracks',
        'sessions.jump': 'Open the progress tracker of {name}',
      },
      es: {
        panel: 'Progreso',
        heading: 'Consola de progreso',
        'status.working': 'Trabajando',
        'status.blocked': 'Bloqueado',
        'status.done': 'Hecho',
        phaseNone: 'Sin fase informada',
        beatNone: '(sin fase)',
        'time.justNow': 'ahora mismo',
        'time.seconds': '{count} s',
        'time.minutes': '{count} min',
        'time.hours': '{count} h',
        'time.days': '{count} d',
        updated: 'Actualizado {time}',
        trackAge: 'Antigüedad {time}',
        stale: 'Sin novedades durante {time}: el modelo puede estar trabajando en silencio.',
        beats: 'Hitos recientes',
        'empty.title': 'Aún no se ha informado progreso',
        'empty.body': 'Mientras la sesión trabaja, el modelo informa los hitos con la herramienta de progreso y esta consola se ilumina.',
        noSession: 'No hay ninguna sesión abierta.',
        'steer.placeholder': 'Enviar indicaciones a la sesión…',
        'steer.label': 'Guidación',
        'steer.send': 'Enviar',
        'steer.sending': 'Enviando…',
        'notice.sent': 'Indicaciones enviadas.',
        'notice.cleared': 'Consola vaciada.',
        'steer.failed': 'No se pudo enviar: {error}',
        clear: 'Vaciar consola',
        'clear.confirm': '¿Confirmar vaciado?',
        openConversation: 'Abrir conversación',
        loading: 'Cargando…',
        'fetchFailed': 'Consola no disponible: {error}',
        percentAria: 'Progreso',
        'view.group': 'Vista de la consola',
        'view.beats': 'Hitos',
        'view.board': 'Tablero',
        'board.goals': 'Objetivos',
        'board.links': 'Enlaces',
        'board.focus': 'Orientar: {title}',
        'board.all': 'Toda la sesión',
        'board.steer': 'Orientar aquí',
        'review.label': 'Dirección de arte',
        'review.round': 'Ronda {n}/{total}',
        'review.stop': 'Detener revisiones',
        'review.accept': 'Aceptar manualmente',
        'review.confirm': '¿Confirmar?',
        'review.awaiting': 'Faltan capturas',
        'review.reviewing': 'Revisando',
        'review.revise': 'Revisar',
        'review.accepted': 'Aceptado',
        'review.incomplete': 'Incompleto',
        'review.override': 'Aceptado manualmente',
        'review.stopped': 'Detenido',
        'view.map': 'Mapa',
        'map.aria': 'Mapa mental de las pistas de progreso y sus hitos',
        'map.hierarchy': 'pista → hitos',
        untitled: 'Pista sin título',
        'rel.related-to': 'relacionado con',
        'rel.caused-by': 'causado por',
        'rel.leads-to': 'conduce a',
        'rel.blocks': 'bloquea',
        'rel.depends-on': 'depende de',
        'rel.contradicts': 'contradice',
        'rel.part-of': 'parte de',
        'sessions.group': 'Sesiones con seguimiento',
        'sessions.empty': 'Ninguna sesión tiene pistas de progreso todavía.',
        'sessions.current': 'actual',
        'sessions.trackCount': '{n} pistas',
        'sessions.jump': 'Abrir el seguimiento de progreso de {name}',
      },
      zh: {
        panel: '进度',
        heading: '进度控制台',
        'status.working': '进行中',
        'status.blocked': '受阻',
        'status.done': '已完成',
        phaseNone: '暂无阶段信息',
        beatNone: '(无阶段)',
        'time.justNow': '刚刚',
        'time.seconds': '{count} 秒',
        'time.minutes': '{count} 分钟',
        'time.hours': '{count} 小时',
        'time.days': '{count} 天',
        updated: '{time}前更新',
        trackAge: '已跟踪 {time}',
        stale: '{time}没有更新——模型可能正在静默工作。',
        beats: '最近里程碑',
        'empty.title': '暂无进度报告',
        'empty.body': '会话工作时，模型会用进度工具报告里程碑，此控制台随即点亮。',
        noSession: '没有打开的会话。',
        'steer.placeholder': '向会话发送指导…',
        'steer.label': '指导',
        'steer.send': '发送',
        'steer.sending': '发送中…',
        'notice.sent': '指导已发送。',
        'notice.cleared': '控制台已清空。',
        'steer.failed': '发送失败：{error}',
        clear: '清空控制台',
        'clear.confirm': '确认清空？',
        openConversation: '打开对话',
        loading: '加载中…',
        'fetchFailed': '控制台不可用：{error}',
        percentAria: '进度',
        'view.group': '控制台视图',
        'view.beats': '里程碑',
        'view.map': '导图',
        'map.aria': '进度轨道及其里程碑的思维导图',
        'map.hierarchy': '轨道 → 里程碑',
        'view.board': '看板',
        'board.goals': '目标',
        'board.links': '关联',
        'board.focus': '引导：{title}',
        'board.all': '整个会话',
        'board.steer': '引导此项',
        'review.label': '美术总监',
        'review.round': '第 {n}/{total} 轮',
        'review.stop': '停止评审',
        'review.accept': '手动通过',
        'review.confirm': '确认？',
        'review.awaiting': '等待截图',
        'review.reviewing': '评审中',
        'review.revise': '需修改',
        'review.accepted': '通过',
        'review.incomplete': '未完成',
        'review.override': '手动通过',
        'review.stopped': '已停止',
        untitled: '未命名轨道',
        'rel.related-to': '关联',
        'rel.caused-by': '由…引起',
        'rel.leads-to': '导致',
        'rel.blocks': '阻塞',
        'rel.depends-on': '依赖',
        'rel.contradicts': '矛盾',
        'rel.part-of': '属于',
        'sessions.group': '带进度的会话',
        'sessions.empty': '还没有会话拥有进度轨道。',
        'sessions.current': '当前',
        'sessions.trackCount': '{n} 条轨道',
        'sessions.jump': '打开{name}的进度跟踪',
      },
    }

    const CSS = `
.pc-root { display: flex; flex-direction: column; height: 100%; min-height: 0; box-sizing: border-box; padding: 20px 24px 14px; color: var(--dsw-alias-label-primary); }
.pc-inner { width: 100%; max-width: 760px; margin: 0 auto; }
.pc-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.pc-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.pc-kicker { margin: 0; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.pc-pill { display: inline-flex; align-items: center; gap: 6px; padding: 2px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.pc-pill-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.pc-pill-working .pc-pill-dot { background: var(--dsw-alias-brand-primary); animation: pc-pulse 1.6s ease-in-out infinite; }
.pc-pill-blocked { color: var(--dsw-alias-state-warn-primary); border-color: var(--dsw-alias-state-warn-primary); }
.pc-pill-blocked .pc-pill-dot { background: var(--dsw-alias-state-warn-primary); }
.pc-pill-done { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.pc-pill-done .pc-pill-dot { background: var(--dsw-alias-state-success-primary); }
.pc-title { margin: 14px 0 0; font-size: 20px; font-weight: 600; line-height: 1.3; }
.pc-phase-row { display: flex; align-items: baseline; gap: 10px; margin-top: 10px; }
.pc-phase-dot { width: 10px; height: 10px; border-radius: 50%; flex: none; align-self: center; background: var(--dsw-alias-brand-primary); }
.pc-phase-dot-working { animation: pc-pulse 1.6s ease-in-out infinite; }
.pc-phase-dot-blocked { background: var(--dsw-alias-state-warn-primary); }
.pc-phase-dot-done { background: var(--dsw-alias-state-success-primary); }
.pc-phase { font-size: 18px; font-weight: 600; }
.pc-note { margin: 6px 0 0; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pc-bar { margin-top: 12px; height: 8px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; position: relative; }
.pc-bar-fill { height: 100%; border-radius: 999px; background: var(--dsw-alias-brand-primary); transition: width .4s ease; }
.pc-bar-shimmer { position: absolute; top: 0; bottom: 0; width: 40%; border-radius: 999px; background: linear-gradient(90deg, transparent, var(--dsw-alias-brand-primary), transparent); opacity: .7; animation: pc-shimmer 1.4s ease-in-out infinite; }
.pc-meta { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 10px; font-size: 12px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.pc-stale { margin: 8px 0 0; font-size: 12px; color: var(--dsw-alias-state-warn-primary); }
.pc-section { margin-top: 22px; }
.pc-section-label { margin: 0 0 8px; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.pc-beats { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.pc-beat { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; padding: 6px 2px; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 13px; animation: pc-beat-in .25s ease-out; transition: background .15s ease, box-shadow .15s ease; }
.pc-beat:last-child { border-bottom: none; }
.pc-beat-hovered { background: var(--dsw-alias-interactive-bg-hover); }
.pc-beat-related-caused-by { box-shadow: inset 3px 0 0 0 var(--dsw-alias-brand-primary); }
.pc-beat-related-leads-to { box-shadow: inset 3px 0 0 0 var(--dsw-alias-brand-primary); }
.pc-beat-related-blocks { box-shadow: inset 3px 0 0 0 var(--dsw-alias-state-warn-primary); }
.pc-beat-related-depends-on { box-shadow: inset 3px 0 0 0 var(--dsw-alias-state-idle-primary); }
.pc-beat-related-contradicts { box-shadow: inset 3px 0 0 0 var(--dsw-alias-state-error-primary); }
.pc-beat-related-part-of { box-shadow: inset 3px 0 0 0 var(--dsw-alias-state-success-primary); }
.pc-beat-related-related-to { box-shadow: inset 3px 0 0 0 var(--dsw-alias-border-l2); }
.pc-hover-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 10px; padding: 8px 10px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); }
.pc-beat-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; align-self: center; background: var(--dsw-alias-state-idle-primary); }
.pc-beat-dot-working { background: var(--dsw-alias-brand-primary); }
.pc-beat-dot-blocked { background: var(--dsw-alias-state-warn-primary); }
.pc-beat-dot-done { background: var(--dsw-alias-state-success-primary); }
.pc-beat-time { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; flex: none; }
.pc-beat-agent { flex: none; max-width: 40%; padding: 0 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pc-beat-phase { font-weight: 500; }
.pc-beat-percent { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; flex: none; }
.pc-beat-note { flex-basis: 100%; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.pc-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 48px 24px; gap: 6px; }
.pc-empty-glyph { color: var(--dsw-alias-label-secondary); opacity: .8; margin-bottom: 8px; }
.pc-empty-title { font-size: 15px; font-weight: 600; margin: 0; }
.pc-empty-body { font-size: 13px; color: var(--dsw-alias-label-secondary); margin: 0; max-width: 420px; line-height: 1.5; }
.pc-footer { flex: none; margin-top: 14px; }
.pc-notice { min-height: 18px; font-size: 12px; color: var(--dsw-alias-label-secondary); margin-bottom: 6px; }
.pc-notice-error { color: var(--dsw-alias-state-error-primary); }
.pc-steer { display: flex; gap: 8px; }
.pc-steer-input { flex: 1; min-width: 0; box-sizing: border-box; padding: 8px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; }
.pc-steer-input:focus { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; border-color: var(--dsw-alias-brand-primary); }
.pc-steer-input:disabled { opacity: .6; }
.pc-btn { flex: none; padding: 8px 14px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; cursor: pointer; }
.pc-btn:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); }
.pc-btn:disabled { opacity: .5; cursor: default; }
.pc-actions { display: flex; gap: 8px; margin-top: 8px; }
.pc-actions .pc-btn { font-size: 12px; padding: 5px 10px; }
.pc-track-card { border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; margin-top: 12px; }
.pc-track-card .pc-title { margin-top: 0; font-size: 17px; }
.pc-viewtoggle { display: inline-flex; gap: 2px; padding: 2px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); }
.pc-viewtoggle-btn { border: none; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 2px 10px; border-radius: 999px; cursor: pointer; }
.pc-viewtoggle-btn[aria-pressed="true"] { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); }
.pc-map { display: block; width: 100%; height: auto; margin-top: 12px; }
.pc-map-spine { stroke: var(--dsw-alias-border-l2); stroke-width: 1.5; }
.pc-map-link { stroke: var(--dsw-alias-border-l2); stroke-width: 1; opacity: .5; fill: none; }
.pc-map-track-node { fill: var(--dsw-alias-bg-layer-2); stroke: var(--dsw-alias-border-l2); stroke-width: 1.2; }
.pc-map-track-node-working { stroke: var(--dsw-alias-brand-primary); }
.pc-map-track-node-blocked { stroke: var(--dsw-alias-state-warn-primary); }
.pc-map-track-node-done { stroke: var(--dsw-alias-state-success-primary); }
.pc-map-track-text { fill: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 600; }
.pc-map-beat-dot-working { fill: var(--dsw-alias-brand-primary); }
.pc-map-beat-dot-blocked { fill: var(--dsw-alias-state-warn-primary); }
.pc-map-beat-dot-done { fill: var(--dsw-alias-state-success-primary); }
.pc-map-beat-text { fill: var(--dsw-alias-label-secondary); font-size: 11px; }
.pc-map-edge { fill: none; stroke-width: 2; opacity: .95; }
.pc-map-edge-related-to { stroke: var(--dsw-alias-border-l2); }
.pc-map-edge-caused-by { stroke: var(--dsw-alias-brand-primary); stroke-dasharray: 8 4; }
.pc-map-edge-leads-to { stroke: var(--dsw-alias-brand-primary); stroke-dasharray: 2 4; }
.pc-map-edge-blocks { stroke: var(--dsw-alias-state-warn-primary); }
.pc-map-edge-depends-on { stroke: var(--dsw-alias-state-idle-primary); stroke-dasharray: 5 4; }
.pc-map-edge-contradicts { stroke: var(--dsw-alias-state-error-primary); stroke-dasharray: 10 3 2 3; }
.pc-map-edge-part-of { stroke: var(--dsw-alias-state-success-primary); stroke-dasharray: 2 5; }
.pc-map-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--dsw-alias-border-l1); }
.pc-legend-item { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.pc-legend-sample { flex: none; }
.pc-legend-sample path { stroke-width: 2; }
.pc-legend-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
.pc-sessions { margin: 2px 0 16px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-1); }
.pc-sessions-head { display: flex; align-items: center; gap: 8px; width: 100%; padding: 9px 12px; border: none; background: none; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; text-align: left; }
.pc-sessions-head:hover { background: var(--dsw-alias-interactive-bg-hover); }
.pc-sessions-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pc-sessions-count { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; padding: 0 6px; }
.pc-sessions-caret { flex: none; color: var(--dsw-alias-label-secondary); font-size: 10px; }
.pc-sessions-empty { margin: 0; padding: 6px 10px 10px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.pc-sessions-list { list-style: none; margin: 0; padding: 0 6px 6px; display: flex; flex-direction: column; gap: 2px; }
.pc-session-row { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border: none; border-radius: var(--dsw-radius-sm); background: none; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; text-align: left; }
.pc-session-row:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.pc-session-row:disabled { cursor: default; opacity: .6; }
.pc-session-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pc-session-meta { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.pc-session-age { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.pc-beat-relations { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 2px; }
.pc-beat-relation { font-size: 11px; color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; padding: 0 6px; background: var(--dsw-alias-bg-layer-2); }
.pc-root { padding: 14px clamp(10px, 3%, 24px); overflow-wrap: anywhere; }
.pc-root .pc-head { flex-wrap: wrap; gap: 8px; }
.pc-scroll { scrollbar-gutter: stable; }
.pc-root button:focus-visible, .pc-root summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.pc-counts { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 6px; margin: 14px 0; }
.pc-counts div { padding: 8px; font-size: 11px; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); border-radius: 9px; }
.pc-counts strong { display: block; color: var(--dsw-alias-label-primary); font-size: 19px; font-variant-numeric: tabular-nums; }
.pc-pipeline { list-style: none; margin: 0; padding: 0; }
.pc-pipeline .pc-pipeline { margin-left: 12px; border-left: 1px solid var(--dsw-alias-border-l2); padding-left: 12px; }
.pc-node { position: relative; margin: 9px 0; border: 1px solid var(--dsw-alias-border-l2); border-left: 3px solid var(--dsw-alias-brand-primary); border-radius: 10px; padding: 12px; background: var(--dsw-alias-bg-layer-1); }
.pc-pipeline .pc-pipeline .pc-node:before { content: ""; position: absolute; top: 22px; left: -15px; width: 12px; border-top: 1px solid var(--dsw-alias-border-l2); }
.pc-node-done { border-left-color: var(--dsw-alias-state-success-primary); }
.pc-node-blocked { border-left-color: var(--dsw-alias-state-warn-primary); }
.pc-node .pc-title { flex: 1 1 120px; margin: 0; font-size: 15px; }
.pc-node .pc-meta { margin: 0; align-items: center; gap: 6px; }
.pc-node .pc-beat-relations { margin-top: 6px; }
.pc-node .pc-note { line-height: 1.5; margin: 6px 0; }
.pc-node .pc-bar { margin: 8px 0; height: 4px; }
.pc-node details { font-size: 12px; margin-top: 8px; }
.pc-node summary { cursor: pointer; color: var(--dsw-alias-label-secondary); padding: 3px; }
.pc-node summary:hover, .pc-link:hover { color: var(--dsw-alias-label-primary); }
.pc-link { font: inherit; font-size: 12px; border: none; padding: 3px; cursor: pointer; color: var(--dsw-alias-brand-primary); background: none; }
.pc-review { background: var(--dsw-alias-bg-layer-2); border-left-width: 3px; }
.pc-review .pc-score { font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; }
.pc-review .pc-actions, .pc-actions { flex-wrap: wrap; }
.pc-review .pc-beat-relation { background: var(--dsw-alias-bg-layer-1); }
.pc-root .pc-steer button[type=submit]:enabled { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.pc-root .pc-beat-agent { max-width: 100%; }
.pc-root .pc-footer { margin-top: 6px; }
.pc-root .pc-notice:empty { display: none; }
.pc-root .pc-scroll .pc-inner > .pc-head { margin-bottom: 10px; }
.pc-root .pc-map { min-width: 520px; }
.pc-map-scroll { overflow-x: auto; }
@keyframes pc-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
@keyframes pc-shimmer { 0% { transform: translateX(-110%); } 100% { transform: translateX(320%); } }
@keyframes pc-beat-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .pc-pill-working .pc-pill-dot, .pc-phase-dot-working, .pc-beat { animation: none; }
  .pc-beat { transition: none; }
  /* A frozen shimmer would read as a static partial fill; hide it instead. */
  .pc-bar-shimmer { display: none; }
  .pc-bar-fill { transition: none; }
}
`

    const PULSE_PATH = 'M4 18h6l3-9 4 18 4-12 2 3h9'

    function PanelIcon(props) {
      return h('svg', {
        viewBox: '0 0 36 36',
        width: props.size,
        height: props.size,
        'aria-hidden': true,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: props.active === true ? 3 : 2.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }, h('path', { d: PULSE_PATH }))
    }

    function formatClock(ms) {
      const date = new Date(ms)
      const pad = value => String(value).padStart(2, '0')
      return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    }

    function formatAge(t, fromMs, nowMs) {
      const seconds = Math.max(0, Math.round((nowMs - fromMs) / 1000))
      if (seconds < 5) return t('time.justNow')
      if (seconds < 60) return t('time.seconds', { count: seconds })
      const minutes = Math.floor(seconds / 60)
      if (minutes < 60) return t('time.minutes', { count: minutes })
      const hours = Math.floor(minutes / 60)
      if (hours < 24) return t('time.hours', { count: hours })
      return t('time.days', { count: Math.floor(hours / 24) })
    }

    function StatusPill(props) {
      return h('span', {
        className: `pc-pill pc-pill-${props.status}`,
        role: 'status',
        'aria-live': 'polite',
      },
        h('span', { className: 'pc-pill-dot', 'aria-hidden': true }),
        props.t(`status.${props.status}`))
    }

    function EmptyGlyph() {
      return h('svg', {
        className: 'pc-empty-glyph',
        viewBox: '0 0 36 36',
        width: 56,
        height: 56,
        'aria-hidden': true,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }, h('path', { d: PULSE_PATH }))
    }

    // --- Mind map layout constants (SVG user units; the viewBox scales) ---
    const MAP_WIDTH = 640
    const TRACK_NODE = { x: 32, width: 168, height: 34 }
    const BEAT_X = 248
    const BEAT_ROW = 26

    function truncate(text, max) {
      return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text
    }

    /** Relation chips: "caused by → Discover B" style labels under a beat
     *  or goal; null when there is nothing to show. */
    function RelationChips(props) {
      const { t, relations, labelForRef } = props
      if (relations.length === 0) return null
      return h('span', { className: 'pc-beat-relations' },
        relations.map(rel => h('span', {
          className: 'pc-beat-relation', key: rel.id, title: rel.note ?? undefined,
        }, `${t(`rel.${rel.type}`)} → ${labelForRef(rel.to)}`)))
    }

    /** One goal: its own card with pill, phase, bar, meta, and beat feed. */
    function TrackCard(props) {
      const { t, track, isCurrent, showStale, staleText, now, relations, labelForRef, hoveredBeatId, onHoverBeat, relatedTypes } = props
      const trackRelations = relations.filter(rel =>
        rel.from.kind === 'track' && rel.from.id === track.id)
      return h('section', { className: 'pc-track-card', 'aria-label': track.title ?? t('untitled') },
        h('div', { className: 'pc-head' },
          h('h3', { className: 'pc-title' }, track.title ?? t('untitled')),
          h(StatusPill, { t, status: track.status })),
        h('div', { className: 'pc-phase-row' },
          h('span', { className: `pc-phase-dot pc-phase-dot-${track.status}`, 'aria-hidden': true }),
          h('span', { className: 'pc-phase' }, track.phase ?? t('phaseNone'))),
        track.note === null ? null : h('p', { className: 'pc-note' }, track.note),
        track.percent === null
          ? h('div', {
            className: 'pc-bar', role: 'progressbar', 'aria-label': t('percentAria'),
          }, h('div', { className: 'pc-bar-shimmer' }))
          : h('div', {
            className: 'pc-bar', role: 'progressbar', 'aria-label': t('percentAria'),
            'aria-valuenow': track.percent, 'aria-valuemin': 0, 'aria-valuemax': 100,
          }, h('div', { className: 'pc-bar-fill', style: { width: `${track.percent}%` } })),
        h('div', { className: 'pc-meta' },
          track.percent === null ? null : h('span', null, `${track.percent}%`),
          h('span', null, t('updated', { time: formatAge(t, track.updatedAt, now) })),
          h('span', null, t('trackAge', { time: formatAge(t, track.startedAt, now) }))),
        h(RelationChips, { t, relations: trackRelations, labelForRef }),
        // Only the most recent track can nag about staleness; a dozen quiet
        // finished goals should not stack warnings.
        isCurrent && showStale ? h('p', { className: 'pc-stale' }, staleText) : null,
        track.beats.length === 0 ? null : h('div', { className: 'pc-section' },
          h('h3', { className: 'pc-section-label' }, t('beats')),
          h('ul', { className: 'pc-beats' },
            track.beats.map(beat => {
              // Hovering a beat lights up the beats it relates to, in the
              // mind map's color scheme; the hovered row gets a subtle wash.
              const classes = ['pc-beat']
              if (hoveredBeatId === beat.id) classes.push('pc-beat-hovered')
              const relatedType = relatedTypes.get(beat.id)
              if (relatedType !== undefined) classes.push(`pc-beat-related-${relatedType}`)
              return h('li', {
                className: classes.join(' '),
                key: beat.seq,
                onMouseEnter: () => onHoverBeat(beat.id),
                onMouseLeave: () => onHoverBeat(null),
              },
                h('span', { className: `pc-beat-dot pc-beat-dot-${beat.status ?? 'working'}`, 'aria-hidden': true }),
                h('span', { className: 'pc-beat-time' }, formatClock(beat.at)),
                beat.agent ? h('span', { className: 'pc-beat-agent', title: beat.agent }, beat.agent) : null,
                h('span', { className: 'pc-beat-phase' }, beat.phase ?? t('beatNone')),
                beat.percent === null ? null : h('span', { className: 'pc-beat-percent' }, `${beat.percent}%`),
                beat.note === null ? null : h('span', { className: 'pc-beat-note', title: beat.note }, beat.note),
                h(RelationChips, {
                  t,
                  labelForRef,
                  relations: relations.filter(rel => rel.from.kind === 'beat' && rel.from.id === beat.id),
                }))
            }))))
    }

    /** Legend under the map: every relation type's line sample, the
     *  hierarchy line, and the status dot colors. */
    const RELATION_TYPE_KEYS = ['related-to', 'caused-by', 'leads-to', 'blocks', 'depends-on', 'contradicts', 'part-of']
    const STATUS_KEYS = ['working', 'blocked', 'done']

    function MapLegend(props) {
      const { t } = props
      return h('div', { className: 'pc-map-legend' },
        RELATION_TYPE_KEYS.map(type => h('span', { className: 'pc-legend-item', key: type },
          h('svg', { className: 'pc-legend-sample', viewBox: '0 0 28 8', width: 28, height: 8, 'aria-hidden': true },
            h('path', { className: `pc-map-edge pc-map-edge-${type}`, d: 'M 1 4 H 27' })),
          t(`rel.${type}`))),
        h('span', { className: 'pc-legend-item' },
          h('svg', { className: 'pc-legend-sample', viewBox: '0 0 28 8', width: 28, height: 8, 'aria-hidden': true },
            h('path', { className: 'pc-map-link', d: 'M 1 4 H 27' })),
          t('map.hierarchy')),
        STATUS_KEYS.map(status => h('span', { className: 'pc-legend-item', key: status },
          h('span', { className: `pc-legend-dot pc-beat-dot-${status}`, 'aria-hidden': true }),
          t(`status.${status}`))))
    }

    /**
     * Mind map of the console: a left spine, one node per track (goal), and
     * a fan-out of beat nodes per track in chronological order — plus the
     * relation edges the model declared, drawn between node anchors. The map
     * of what the model is working through, at a glance. Deterministic
     * layout, no measurement; full text lives in <title> tooltips.
     */
    function MindMap(props) {
      const { t, tracks, relations, labelForRef } = props
      const sections = []
      let y = 12
      for (const track of tracks) {
        const trackTop = y
        const rowsHeight = Math.max(TRACK_NODE.height, track.beats.length * BEAT_ROW + 10)
        y += rowsHeight + 18
        sections.push({ track, trackTop, rowsHeight })
      }
      const height = Math.max(80, y)
      const spineTop = sections.length === 0 ? 0 : sections[0].trackTop + TRACK_NODE.height / 2
      const spineBottom = sections.length === 0 ? 0 : sections[sections.length - 1].trackTop + TRACK_NODE.height / 2

      // Node anchors for relation edges: beat dots and track node edges.
      const beatPos = new Map()
      const trackPos = new Map()
      for (const { track, trackTop } of sections) {
        trackPos.set(track.id, { x: TRACK_NODE.x + TRACK_NODE.width, y: trackTop + TRACK_NODE.height / 2 })
        track.beats.forEach((beat, index) => {
          beatPos.set(beat.id, { x: BEAT_X, y: trackTop + 8 + index * BEAT_ROW + BEAT_ROW / 2 })
        })
      }
      const edges = []
      relations.forEach((rel, index) => {
        const from = rel.from.kind === 'beat' ? beatPos.get(rel.from.id) : trackPos.get(rel.from.id)
        const to = rel.to.kind === 'beat' ? beatPos.get(rel.to.id) : trackPos.get(rel.to.id)
        // Dangling endpoints (trimmed beat, deleted track) simply draw nothing.
        if (from === undefined || to === undefined) return
        const dx = to.x - from.x
        const dy = to.y - from.y
        const distance = Math.max(1, Math.hypot(dx, dy))
        // Distance-scaled bow, alternating direction per edge, so parallel
        // links arc apart instead of tracing the same curve.
        const bow = Math.min(34, 10 + distance * 0.25) * (index % 2 === 0 ? 1 : -1)
        const cx = (from.x + to.x) / 2 - (dy / distance) * bow
        const cy = (from.y + to.y) / 2 + (dx / distance) * bow
        edges.push(h('path', {
          className: `pc-map-edge pc-map-edge-${rel.type}`,
          d: `M ${from.x} ${from.y} Q ${cx} ${cy} ${to.x} ${to.y}`,
        }, h('title', null,
          `${labelForRef(rel.from)} — ${rel.type} → ${labelForRef(rel.to)}${rel.note === null ? '' : ` (${rel.note})`}`)))
      })

      return h('svg', {
        className: 'pc-map',
        viewBox: `0 0 ${MAP_WIDTH} ${height}`,
        role: 'img',
        'aria-label': t('map.aria'),
      },
        h('line', { className: 'pc-map-spine', x1: 16, y1: spineTop, x2: 16, y2: spineBottom }),
        edges,
        sections.map(({ track, trackTop }) => {
          const trackCenterY = trackTop + TRACK_NODE.height / 2
          const children = []
          track.beats.forEach((beat, index) => {
            const beatY = trackTop + 8 + index * BEAT_ROW + BEAT_ROW / 2
            children.push(h('path', {
              className: 'pc-map-link',
              d: `M ${TRACK_NODE.x + TRACK_NODE.width} ${trackCenterY}`
                + ` C ${TRACK_NODE.x + TRACK_NODE.width + 28} ${trackCenterY},`
                + ` ${BEAT_X - 28} ${beatY}, ${BEAT_X - 8} ${beatY}`,
            }))
            children.push(h('circle', {
              className: `pc-map-beat-dot pc-map-beat-dot-${beat.status ?? 'working'}`,
              cx: BEAT_X, cy: beatY, r: 4,
            }))
            const label = `${beat.phase ?? t('beatNone')}${beat.agent ? ` · ${beat.agent}` : ''}`
            children.push(h('text', { className: 'pc-map-beat-text', x: BEAT_X + 12, y: beatY + 4 },
              h('title', null, `${formatClock(beat.at)} — ${label}`),
              truncate(label, 52)))
          })
          return h('g', { key: track.id },
            children,
            h('line', { className: 'pc-map-link', x1: 16, y1: trackCenterY, x2: TRACK_NODE.x, y2: trackCenterY }),
            h('rect', {
              className: `pc-map-track-node pc-map-track-node-${track.status}`,
              x: TRACK_NODE.x, y: trackTop, width: TRACK_NODE.width, height: TRACK_NODE.height, rx: 8,
            }),
            h('text', { className: 'pc-map-track-text', x: TRACK_NODE.x + 12, y: trackCenterY + 4 },
              h('title', null, track.title ?? t('untitled')),
              truncate(track.title ?? t('untitled'), 24)))
        }))
    }

    /**
     * Collapsible cross-session list: every session with a progress console,
     * one click from the current panel to that session's tracker.
     */
    function SessionsList(props) {
      const { t, rows, titles, currentSessionId, open, now, onToggle, onJump } = props
      const statusOf = row => {
        if (row.tracks.some(track => track.status === 'working')) return 'working'
        if (row.tracks.some(track => track.status === 'blocked')) return 'blocked'
        return 'done'
      }
      return h('div', { className: 'pc-sessions' },
        h('button', {
          type: 'button',
          className: 'pc-sessions-head',
          'aria-expanded': open,
          onClick: onToggle,
        },
          h('span', { className: 'pc-sessions-title' }, t('sessions.group')),
          h('span', { className: 'pc-sessions-count' }, String(rows.length)),
          h('span', { className: 'pc-sessions-caret', 'aria-hidden': true }, open ? '▾' : '▸')),
        open ? (rows.length === 0
          ? h('p', { className: 'pc-sessions-empty' }, t('sessions.empty'))
          : h('ul', { className: 'pc-sessions-list' },
            rows.map(row => {
              const isCurrent = row.sessionId === currentSessionId
              const name = titles[row.sessionId] ?? row.sessionId.slice(-6)
              return h('li', { key: row.sessionId },
                h('button', {
                  type: 'button',
                  className: isCurrent ? 'pc-session-row pc-session-row-current' : 'pc-session-row',
                  disabled: isCurrent,
                  title: isCurrent ? name : t('sessions.jump', { name }),
                  'aria-label': isCurrent ? name : t('sessions.jump', { name }),
                  onClick: () => onJump(row.sessionId),
                },
                  h('span', { className: `pc-beat-dot pc-beat-dot-${statusOf(row)}`, 'aria-hidden': true }),
                  h('span', { className: 'pc-session-name' }, name),
                  h('span', { className: 'pc-session-meta' },
                    isCurrent ? t('sessions.current') : t('sessions.trackCount', { n: row.tracks.length })),
                  h('span', { className: 'pc-session-age' }, formatAge(t, row.lastActivity, now))))
            }))) : null)
    }

    function ReviewCard({ t, review, onControl }) {
      const [confirm, setConfirm] = useState(null)
      const [busy, setBusy] = useState(false)
      useEffect(() => {
        if (!confirm) return
        const timer = setTimeout(() => setConfirm(null), 4000)
        return () => clearTimeout(timer)
      }, [confirm])
      const { history, status } = review
      const active = ['awaiting', 'reviewing', 'revise'].includes(status)
      const tone = ['accepted', 'override'].includes(status) ? 'done'
        : ['awaiting', 'reviewing'].includes(status) ? 'working' : 'blocked'
      const last = history.at(-1)
      return h('section', { className: `pc-node pc-review pc-node-${tone}` },
        h('div', { className: 'pc-head' },
          h('strong', null, t('review.label')),
          h('span', { className: `pc-pill pc-pill-${tone}` }, t(`review.${status}`))),
        h('div', { className: 'pc-head' },
          h('span', { className: 'pc-meta' }, t('review.round', {
            n: history.length + Number(status === 'reviewing'), total: review.limit,
          })),
          last ? h('span', { className: 'pc-score' }, `${last.score}/100`) : null),
        h('p', { className: 'pc-note' }, review.reason),
        h('div', { className: 'pc-beat-relations' }, review.views.map(view =>
          h('span', { key: view, className: 'pc-beat-relation' }, view))),
        history.map((round, i) => h('details', { key: round.at },
          h('summary', null, `#${i + 1} · ${round.verdict} · ${round.score}/100 · ${formatClock(round.at)}`),
          h('p', null, round.summary),
          h('div', { className: 'pc-beat-relations' }, Object.entries(round.report?.scores ?? {}).map(([key, score]) =>
            h('span', { className: 'pc-beat-relation', key }, `${key} ${score}/10`))),
          Object.entries(round.report?.observations ?? {}).map(([view, text]) =>
            h('p', { key: view }, h('strong', null, `${view} · `), text)),
          h('p', null, round.report?.comparison),
          h('p', null, round.report?.preserve))),
        active ? h('div', { className: 'pc-actions' }, ['stop', 'accept'].map(action => h('button', {
          type: 'button', className: 'pc-btn', key: action, disabled: busy,
          onClick: async () => {
            if (confirm !== action) return setConfirm(action)
            setBusy(true)
            try { await onControl(action) } finally { setBusy(false); setConfirm(null) }
          },
        }, t(confirm === action ? 'review.confirm' : `review.${action}`)))) : null)
    }

    function Board({ tracks, relations, t, labelForRef, now, onFocus }) {
      const parents = new Map(relations.filter(r => r.type === 'part-of'
        && r.from.kind === 'track' && r.to.kind === 'track').map(r => [r.from.id, r.to.id]))
      const ordered = [...tracks].sort((a, b) => a.startedAt - b.startedAt)
      const seen = new Set()
      function branch(track) {
        if (seen.has(track.id)) return null
        seen.add(track.id)
        const children = ordered.filter(child => parents.get(child.id) === track.id)
        const latest = track.beats[0]
        const links = relations.filter(r => r.from.id === track.id && r.type !== 'part-of')
        return h('li', { key: track.id },
          h('section', { className: `pc-node pc-node-${track.status}` },
            h('div', { className: 'pc-head' },
              h('h3', { className: 'pc-title' }, track.title ?? t('untitled')),
              h(StatusPill, { t, status: track.status })),
            h('p', { className: 'pc-note' }, latest?.phase ?? track.phase ?? t('phaseNone')),
            latest?.note ? h('p', { className: 'pc-note' }, latest.note) : null,
            track.percent === null ? null : h('div', { className: 'pc-bar' },
              h('div', { className: 'pc-bar-fill', style: { width: `${track.percent}%` } })),
            h('div', { className: 'pc-head' },
              h('div', { className: 'pc-meta' },
                latest?.agent ? h('span', { className: 'pc-beat-agent' }, latest.agent) : null,
                track.percent === null ? null : `${track.percent}% · `,
                t('updated', { time: formatAge(t, track.updatedAt, now) })),
              h('button', { className: 'pc-link', type: 'button', onClick: () => onFocus(track.id) }, t('board.steer'))),
            h(RelationChips, { t, relations: links, labelForRef }),
            track.beats.length ? h('details', null,
              h('summary', null, `${t('beats')} · ${track.beats.length}`),
              h('ul', { className: 'pc-beats' }, track.beats.map(beat =>
                h('li', { className: 'pc-beat', key: beat.id },
                  h('span', { className: 'pc-beat-time' }, formatClock(beat.at)),
                  beat.agent ? h('span', { className: 'pc-beat-agent' }, beat.agent) : null,
                  beat.phase,
                  beat.note ? h('span', { className: 'pc-beat-note' }, beat.note) : null,
                  h(RelationChips, { t, labelForRef, relations: relations.filter(r => r.from.id === beat.id) }))))) : null),
          children.length ? h('ul', { className: 'pc-pipeline' }, children.map(branch)) : null)
      }
      return h('ul', { className: 'pc-pipeline' },
        ordered.filter(track => !parents.has(track.id)).map(branch),
        ordered.filter(track => !seen.has(track.id)).map(branch))
    }

    function PanelPage(props) {
      const { t, useSessions, api } = props
      const sessionId = useSessions === undefined
        ? undefined
        : useSessions(state => {
          for (const id of state.ids) {
            const summary = state.byId[id]
            if (summary !== undefined && (summary.retainedBy?.mainView ?? 0) > 0) return id
          }
          return undefined
        })
      const [load, setLoad] = useState({ status: 'loading', view: null, error: null })
      const [draft, setDraft] = useState('')
      const [sending, setSending] = useState(false)
      const [clearing, setClearing] = useState(false)
      const [confirmingClear, setConfirmingClear] = useState(false)
      const [notice, setNotice] = useState(null)
      const [viewMode, setViewMode] = useState('board')
      const [focus, setFocus] = useState(null)
      const [sessionRows, setSessionRows] = useState([])
      const [sessionsOpen, setSessionsOpen] = useState(false)
      const [hoveredBeatId, setHoveredBeatId] = useState(null)
      const [, setClock] = useState(0)

      // Display titles for the cross-session list, straight from the client
      // session catalog (a fresh map per notification is fine: the panel
      // already re-renders on its one-second clock).
      const titles = useSessions === undefined ? {} : useSessions(state => {
        const out = {}
        for (const id of state.ids) {
          const summary = state.byId[id]
          out[id] = summary?.displayTitle ?? id.slice(-6)
        }
        return out
      })

      // A draft typed for one session must never ride along to the next: the
      // steering box retargets silently when the conversation switches.
      useEffect(() => {
        setDraft('')
        setFocus(null)
        setNotice(null)
        setConfirmingClear(false)
        setHoveredBeatId(null)
      }, [sessionId])

      useEffect(() => {
        if (!confirmingClear) return
        const timer = setTimeout(() => setConfirmingClear(false), 3000)
        return () => clearTimeout(timer)
      }, [confirmingClear])

      useEffect(() => {
        if (sessionId === undefined) {
          setLoad({ status: 'no-session', view: null, error: null })
          return
        }
        const controller = new AbortController()
        let active = true
        const loadOnce = async () => {
          try {
            const view = await api.getState(sessionId, controller.signal)
            if (active) setLoad({ status: 'ok', view, error: null })
          } catch (error) {
            if (!active || error?.name === 'AbortError') return
            setLoad(previous => ({ ...previous, status: 'error', error: String(error?.message ?? error) }))
          }
        }
        void loadOnce()
        const timer = setInterval(() => { void loadOnce() }, POLL_MS)
        return () => {
          active = false
          controller.abort()
          clearInterval(timer)
        }
      }, [sessionId, api])

      useEffect(() => {
        const timer = setInterval(() => setClock(value => value + 1), 1000)
        return () => clearInterval(timer)
      }, [])

      // Cross-session list: own poll so a failure here never blanks the
      // current session's tracker.
      useEffect(() => {
        const controller = new AbortController()
        let active = true
        const loadOnce = async () => {
          try {
            const rows = await api.listSessions(controller.signal)
            if (active) setSessionRows(rows)
          } catch {
            // keep the previous rows
          }
        }
        void loadOnce()
        const timer = setInterval(() => { void loadOnce() }, POLL_MS)
        return () => {
          active = false
          controller.abort()
          clearInterval(timer)
        }
      }, [api])

      useEffect(() => {
        if (notice === null) return
        const timer = setTimeout(() => setNotice(null), 3000)
        return () => clearTimeout(timer)
      }, [notice])

      const sendGuidance = async () => {
        const text = draft.trim()
        if (text === '' || sessionId === undefined || sending) return
        setSending(true)
        try {
          await api.sendGuidance(sessionId, focused ? `[${focused.title ?? focused.id}] ${text}` : text)
          setDraft('')
          setNotice({ kind: 'ok', text: t('notice.sent') })
        } catch (error) {
          setNotice({ kind: 'error', text: t('steer.failed', { error: String(error?.message ?? error) }) })
        } finally {
          setSending(false)
        }
      }

      const clearConsole = async () => {
        if (sessionId === undefined || clearing) return
        // Destructive and irreversible: the beat history is the user's only
        // observable record, so require a confirming second click.
        if (!confirmingClear) {
          setConfirmingClear(true)
          return
        }
        setClearing(true)
        try {
          const view = await api.reset(sessionId)
          setLoad({ status: 'ok', view, error: null })
          setNotice({ kind: 'ok', text: t('notice.cleared') })
        } catch (error) {
          setNotice({ kind: 'error', text: String(error?.message ?? error) })
        } finally {
          setClearing(false)
          setConfirmingClear(false)
        }
      }

      const now = Date.now()
      const fetched = load.view
      // Only show the console when it belongs to the session on screen; a
      // poll in flight while switching sessions must not flash the old one.
      const view = fetched !== null && fetched.sessionId === sessionId ? fetched : null

      const mismatched = fetched !== null && fetched.sessionId !== sessionId
      const tracks = view === null ? [] : view.tracks
      const focused = tracks.find(track => track.id === focus)
      const control = async action => {
        try {
          await api.control(sessionId, view.review.id, action)
          const next = await api.getState(sessionId)
          setLoad(previous => previous.view?.sessionId === sessionId ? { status: 'ok', view: next, error: null } : previous)
        } catch (error) {
          setNotice({ kind: 'error', text: t('fetchFailed', { error: String(error.message ?? error) }) })
        }
      }
      const hasContent = tracks.length > 0
      // Human label for a relation endpoint: goal title, or the beat's phase.
      const labelForRef = ref => {
        if (ref.kind === 'track') {
          const track = tracks.find(candidate => candidate.id === ref.id)
          return track === undefined ? ref.id.slice(-6) : (track.title ?? t('untitled'))
        }
        for (const track of tracks) {
          const beat = track.beats.find(candidate => candidate.id === ref.id)
          if (beat !== undefined) return beat.phase ?? t('beatNone')
        }
        return ref.id.slice(-6)
      }
      // A failed poll keeps the last view; say so instead of letting the
      // staleness hint blame the model for a transport problem.
      const errorText = load.status === 'error' && view !== null
        ? t('fetchFailed', { error: load.error })
        : null

      // Hover highlights: which beats the hovered beat relates to (either
      // direction), keyed by beat id with the relation type for coloring.
      const relations = view === null ? [] : (view.relations ?? [])
      const relatedTypes = new Map()
      if (hoveredBeatId !== null) {
        for (const rel of relations) {
          if (rel.from.kind === 'beat' && rel.from.id === hoveredBeatId && rel.to.kind === 'beat'
            && !relatedTypes.has(rel.to.id)) {
            relatedTypes.set(rel.to.id, rel.type)
          } else if (rel.to.kind === 'beat' && rel.to.id === hoveredBeatId && rel.from.kind === 'beat'
            && !relatedTypes.has(rel.from.id)) {
            relatedTypes.set(rel.from.id, rel.type)
          }
        }
      }
      const hoverLegendTypes = [...new Set([...relatedTypes.values()])]

      let body
      if (load.status === 'no-session') {
        body = h('div', { className: 'pc-empty' },
          h('p', { className: 'pc-empty-body' }, t('noSession')))
      } else if (view === null && load.status === 'error') {
        body = h('div', { className: 'pc-empty' },
          h('p', { className: 'pc-empty-body pc-notice-error' }, t('fetchFailed', { error: load.error })))
      } else if (view === null && (load.status === 'loading' || mismatched)) {
        body = h('div', { className: 'pc-empty' },
          h('p', { className: 'pc-empty-body' }, t('loading')))
      } else if (!hasContent) {
        body = h('div', { className: 'pc-empty' },
          h(EmptyGlyph, null),
          h('p', { className: 'pc-empty-title' }, t('empty.title')),
          h('p', { className: 'pc-empty-body' }, t('empty.body')))
      } else if (viewMode === 'map') {
        body = h('div', null,
          errorText === null ? null : h('p', { className: 'pc-stale' }, errorText),
          h('div', { className: 'pc-map-scroll' }, h(MindMap, { t, tracks, relations, labelForRef })),
          h(MapLegend, { t }))
      } else if (viewMode === 'board') {
        body = h('div', null,
          errorText ? h('p', { className: 'pc-stale' }, errorText) : null,
          h(Board, { tracks, relations, t, labelForRef, now, onFocus: setFocus }))
      } else {
        const first = tracks[0]
        const stale = first.status === 'working' && load.status !== 'error' && now - first.updatedAt > STALE_MS
        const staleText = t('stale', { time: formatAge(t, first.updatedAt, now) })
        body = h('div', null,
          errorText === null ? null : h('p', { className: 'pc-stale' }, errorText),
          tracks.map((track, index) => h(TrackCard, {
            key: track.id,
            t,
            track,
            isCurrent: index === 0,
            showStale: stale,
            staleText,
            now,
            relations: view.relations ?? [],
            labelForRef,
            hoveredBeatId,
            onHoverBeat: setHoveredBeatId,
            relatedTypes,
          })),
          hoverLegendTypes.length === 0 ? null : h('div', { className: 'pc-hover-legend', 'aria-hidden': true },
            hoverLegendTypes.map(type => h('span', { className: 'pc-legend-item', key: type },
              h('svg', { className: 'pc-legend-sample', viewBox: '0 0 28 8', width: 28, height: 8, 'aria-hidden': true },
                h('path', { className: `pc-map-edge pc-map-edge-${type}`, d: 'M 1 4 H 27' })),
              t(`rel.${type}`)))))
      }

      const footer = h('div', { className: 'pc-inner' },
        focused ? h('div', { className: 'pc-head' },
          h('span', { className: 'pc-kicker' }, t('board.focus', { title: focused.title ?? t('untitled') })),
          h('button', { type: 'button', className: 'pc-link', onClick: () => setFocus(null) }, t('board.all'))) : null,
        h('div', {
          className: notice !== null && notice.kind === 'error' ? 'pc-notice pc-notice-error' : 'pc-notice',
          role: 'status',
          'aria-live': 'polite',
        }, notice === null ? '' : notice.text),
        h('form', {
          className: 'pc-steer',
          onSubmit: event => { event.preventDefault(); void sendGuidance() },
        },
          h('input', {
            className: 'pc-steer-input',
            type: 'text',
            value: draft,
            placeholder: t('steer.placeholder'),
            'aria-label': t('steer.label'),
            maxLength: 2000,
            disabled: sessionId === undefined,
            onChange: event => setDraft(event.target.value),
          }),
          h('button', {
            className: 'pc-btn',
            type: 'submit',
            disabled: sessionId === undefined || draft.trim() === '' || sending,
          }, sending ? t('steer.sending') : t('steer.send'))),
        h('div', { className: 'pc-actions' },
          h('button', {
            className: 'pc-btn', type: 'button',
            disabled: sessionId === undefined || view === null || clearing,
            onClick: () => { void clearConsole() },
          }, confirmingClear ? t('clear.confirm') : t('clear')),
          h('button', {
            className: 'pc-btn', type: 'button',
            onClick: () => api.openConversation(),
          }, t('openConversation'))))

      // The cross-session list only matters once a poll has landed and there
      // is at least one session with a tracker besides the one on screen.
      const sessionsSection = load.status === 'ok' && sessionRows.length > 1
        ? h(SessionsList, {
          t,
          rows: sessionRows,
          titles,
          currentSessionId: sessionId,
          open: sessionsOpen,
          now,
          onToggle: () => setSessionsOpen(value => !value),
          onJump: target => api.openSession(target),
        })
        : null

      return h('div', { className: 'pc-root' },
        h('style', { dangerouslySetInnerHTML: { __html: CSS } }),
        h('div', { className: 'pc-scroll' },
          h('div', { className: 'pc-inner' },
            h('div', { className: 'pc-head' },
              h('h2', { className: 'pc-kicker' }, t('heading')),
              hasContent
                ? h('div', { className: 'pc-viewtoggle', role: 'group', 'aria-label': t('view.group') },
                  h('button', {
                    type: 'button', className: 'pc-viewtoggle-btn',
                    'aria-pressed': viewMode === 'board', onClick: () => setViewMode('board'),
                  }, t('view.board')),
                  h('button', {
                    type: 'button',
                    className: 'pc-viewtoggle-btn',
                    'aria-pressed': viewMode === 'list',
                    onClick: () => setViewMode('list'),
                  }, t('view.beats')),
                  h('button', {
                    type: 'button',
                    className: 'pc-viewtoggle-btn',
                    'aria-pressed': viewMode === 'map',
                    onClick: () => setViewMode('map'),
                  }, t('view.map')))
                : null),
            sessionsSection,
            hasContent ? h('div', { className: 'pc-counts' }, [
              ['board.goals', tracks.length], ['status.done', tracks.filter(track => track.status === 'done').length],
              ['status.blocked', tracks.filter(track => track.status === 'blocked').length], ['board.links', relations.length],
            ].map(([label, n]) => h('div', { key: label }, h('strong', null, n), t(label)))) : null,
            view?.review ? h(ReviewCard, { key: `${view.review.id}-${view.review.status}-${view.review.history.length}`, t, review: view.review, onControl: control }) : null,
            body)),
        h('div', { className: 'pc-footer' }, footer))
    }

    function buildApi(ctx) {
      return {
        async control(sessionId, run, action) {
          const query = new URLSearchParams({ sessionId, run, action })
          const response = await fetch(`/art-director/control?${query}`, {
            method: 'POST', headers: { 'content-type': 'application/json' },
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
        },
        async getState(sessionId, signal) {
          const response = await fetch(`${STATE_PATH}?sessionId=${encodeURIComponent(sessionId)}`, { signal })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const body = await response.json()
          return body.view ?? null
        },
        async listSessions(signal) {
          const response = await fetch(SESSIONS_PATH, { signal })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const body = await response.json()
          return body.sessions ?? []
        },
        openSession(sessionId) {
          // The workspace service owns session navigation; opening a session
          // is how the panel jumps to another session's tracker.
          ctx.get('uiWorkspace')?.openSession(sessionId)
        },
        async reset(sessionId) {
          const response = await fetch(RESET_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ sessionId }),
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const body = await response.json()
          return body.view ?? null
        },
        sendGuidance(sessionId, text) {
          const conversation = ctx.sessions.scope(sessionId)?.get('conversation')
          if (conversation === undefined) return Promise.reject(new Error('the session scope is unavailable'))
          return conversation.send(text)
        },
        openConversation() {
          ctx.layout.selectPanel(null)
        },
      }
    }

    return {
      inject: ['slots', 'locale', 'sessions', 'layout', 'uiWorkspace'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'progress-console: dictionaries')
        const t = ctx.locale.bind(NS)
        const api = buildApi(ctx)

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          locale: NS,
          label: () => t('panel'),
        }, PanelIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({ api }),
        }, PanelPage))
      },
    }
  },
})
