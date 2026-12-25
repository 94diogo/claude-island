// Claude Island: recebe os eventos dos hooks do Claude Code (via Rust) e decide o que a ilha mostra.
// Prioridade: permissão pendente > sessão trabalhando > aviso > "pronto" > parada.
(() => {
  const T = window.__TAURI__;
  const invoke = T ? T.core.invoke : async () => {};
  const listen = T ? T.event.listen : () => {};
  const log = msg => invoke('log', { msg: String(msg) }).catch(() => {});
  addEventListener('error', e => log(`erro: ${e.message} @${e.lineno}`));
  addEventListener('unhandledrejection', e => log(`promise: ${e.reason}`));
  log(`ui carregada, tauri=${!!T}`);

  const island = document.getElementById('island');
  const $ = s => island.querySelector(s);
  const $$ = s => island.querySelectorAll(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const SIZES = {
    idle:       { w: 120, h: 32,  r: 15 },
    working:    { w: 340, h: 38,  r: 17 },
    expanded:   { w: 400, h: 176, r: 22 },
    permission: { w: 420, h: 142, r: 22 },
    notice:     { w: 280, h: 38,  r: 17 },
    task:       { w: 440, h: 38,  r: 17 },
    done:       { w: 236, h: 38,  r: 17 },
  };
  // modo compacto: pílulas menores, sem texto enquanto trabalha
  const COMPACT = {
    idle:    { w: 40,  h: 22, r: 11 },
    working: { w: 124, h: 30, r: 15 },
    notice:  { w: 210, h: 30, r: 15 },
    task:    { w: 320, h: 30, r: 15 },
    done:    { w: 120, h: 30, r: 15 },
    info:    { w: 280, h: 30, r: 15 },
  };
  SIZES.info = { w: 320, h: 38, r: 17 };
  SIZES.home = { w: 400, h: 172, r: 22 };
  SIZES.focus = { w: 156, h: 32, r: 15 };
  SIZES.file = { w: 400, h: 138, r: 22 };
  COMPACT.focus = { w: 134, h: 30, r: 15 };
  // no meio das laterais (ml, mr): pílula em pé; cartões (aberta, permissão, aviso) seguem horizontais
  const VERTICAL = {
    idle:    { w: 22, h: 44,  r: 11 },
    working: { w: 38, h: 146, r: 19 },
    done:    { w: 38, h: 128, r: 19 },
  };
  // encaixada, a ilha encosta na borda e uma curva de cada lado a liga à moldura;
  // arrastando, ela solta: afasta PAD, as curvas somem e os quatro cantos arredondam
  const PAD = 8, CURVA = 10;
  let Z = 1;          // escala (aparência > tamanho); a janela cresce junto no Rust
  let cfg = null;     // config.json
  let usage = null;   // rate_limits da statusline
  let update = null;  // versão nova disponível
  let updating = false, showingUpdate = false;
  let platform = '';  // windows / macos / linux (só o Windows sabe trazer o terminal para a frente)
  // canto onde a ilha está: linha (t/m/b) + coluna (l/c/r). A ilha cresce para dentro da tela;
  // no meio das laterais (ml, mr) ela cresce para cima e para baixo a partir do centro.
  let anchor = 'tc';
  function offset(w, h, pad = Math.max(0, cur.p)) {
    const col = anchor[1], row = anchor[0];
    const vw = innerWidth / Z, vh = innerHeight / Z;
    const x = col === 'l' ? pad : col === 'r' ? vw - w - pad : (vw - w) / 2;
    const y = row === 'b' ? vh - h - pad : row === 'm' ? (vh - h) / 2 : pad;
    return { x, y };
  }

  /* ---------- mola: interrompível, quase sem passar do ponto ---------- */
  const K = 480, C = 38;
  // p = distância até a borda: 0 encaixada, PAD solta
  const cur = { ...SIZES.idle, p: 0 }, vel = { w: 0, h: 0, r: 0, p: 0 };
  let target = { ...cur }, raf = 0, last = 0;

  function frame(t) {
    const dt = Math.min(0.032, (t - (last || t)) / 1000) || 1 / 60;
    last = t;
    let moving = false;
    for (const k of ['w', 'h', 'r', 'p']) {
      vel[k] += (-K * (cur[k] - target[k]) - C * vel[k]) * dt;
      cur[k] += vel[k] * dt;
      if (Math.abs(vel[k]) > 0.05 || Math.abs(cur[k] - target[k]) > 0.05) moving = true;
      else { cur[k] = target[k]; vel[k] = 0; }
    }
    paint();
    if (moving) raf = requestAnimationFrame(frame);
    else { raf = 0; last = 0; sendHit(cur.w, cur.h); }
  }
  function paint() {
    const p = Math.max(0, cur.p), o = offset(cur.w, cur.h);
    const [row, col] = anchor, st = island.style;
    // preso pela direita ou por baixo, usa right/bottom: com left/top o arredondamento abre fresta na borda
    st.left = col === 'r' ? 'auto' : o.x + 'px';
    st.right = col === 'r' ? p + 'px' : 'auto';
    st.top = row === 'b' ? 'auto' : o.y + 'px';
    st.bottom = row === 'b' ? p + 'px' : 'auto';
    island.style.width = cur.w + 'px';
    island.style.height = cur.h + 'px';
    // canto que toca a borda é reto; os outros são redondos
    const solta = Math.min(1, p / PAD);
    const canto = (v, h) => (row === v || col === h ? cur.r * solta : cur.r) + 'px';
    st.borderRadius = [canto('t', 'l'), canto('t', 'r'), canto('b', 'r'), canto('b', 'l')].join(' ');
    st.setProperty('--f', Math.min(CURVA, cur.h / 3) * (1 - solta) + 'px');
  }
  function sendHit(w, h) {
    const o = offset(w, h);
    invoke('set_hit_rect', { x: o.x * Z, y: o.y * Z, w: w * Z, h: h * Z }).catch(() => {});
  }

  function move() {
    if (reduce) { Object.assign(cur, target); paint(); sendHit(cur.w, cur.h); }
    else if (!raf) raf = requestAnimationFrame(frame);
  }
  let shown = 'idle', shownKey = '';
  function sizeOf(state) {
    if (anchor[0] === 'm' && VERTICAL[state]) return VERTICAL[state];
    return (cfg?.aparencia?.compacto && COMPACT[state]) || SIZES[state];
  }
  // expressão do sol em cada estado
  const mascote = document.getElementById('mascote');
  function moodOf(state) {
    switch (state) {
      case 'working': case 'expanded': return 'working';
      case 'permission': case 'question': return 'needs';
      case 'notice': return showingUpdate ? 'awake' : notice?.tone === 'ok' ? 'done' : 'notice';
      case 'task': return { start: 'awake', done: 'done', fail: 'error' }[flash?.kind] || 'awake';
      case 'file': return file?.phase === 'sent' ? 'done' : 'file';
      case 'home': return 'awake';
      case 'done': case 'focus': return state;
      default: return 'idle';
    }
  }
  function setMood(mood) {
    if (mascote.dataset.mood === mood) return;
    const loops = reduce ? [] : [...mascote.querySelectorAll('[data-loop]')].map(el => [el, getComputedStyle(el).transform]);
    mascote.dataset.mood = mood;
    // o laço antigo volta ao zero antes de o novo aparecer
    for (const [el, from] of loops) {
      if (from !== 'none') el.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    }
  }
  // lê da esquerda para a direita, volta e pisca; acordado sem trabalhar, só pisca
  const pisca = mascote.querySelector('.pisca');
  let gaze = 0;
  if (!reduce) setInterval(() => {
    const mood = mascote.dataset.mood;
    if (document.body.classList.contains('meeting') || (mood !== 'working' && mood !== 'awake')) return;
    gaze += 1;
    mascote.dataset.look = gaze % 2 ? 'fim' : 'ini';
    if (gaze % 2 === 0) pisca.animate([{ transform: 'none' }, { transform: 'scaleY(0.1)' }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
  }, 1700);
  function show(state, size) {
    setMood(moodOf(state));
    const sz = size || sizeOf(state);
    const key = state + ':' + sz.w + 'x' + sz.h;
    if (key === shownKey) return;
    shown = state; shownKey = key;
    island.dataset.state = state;
    target = { ...sz, p: target.p };
    // enquanto anima, a área clicável cobre o maior dos dois tamanhos
    sendHit(Math.max(cur.w, target.w), Math.max(cur.h, target.h));
    move();
  }

  /* ---------- estado ---------- */
  const sessions = new Map(); // id -> { cwd, tool, arg, steps, start, working, seen }
  let perms = [];             // { id, session, tool, input, cwd }
  let notice = null;          // { session, text, cwd }
  let done = null;            // { elapsed }
  let doneTimer = 0;
  let hovering = false;
  let pinned = false;         // clique na ilha trabalhando: fica aberta até outro clique
  let flash = null;           // aviso de tarefa agendada: { kind, title, meta }
  let asks = [];              // AskUserQuestion esperando resposta: { id, session, input, cwd, idx, answers, picked }
  let file = null;            // arquivo solto na ilha: { paths, phase: 'over'|'ready'|'sent', msg }
  let focus = null;           // timer de foco: { end, paused (ms restantes) }
  const FOCUS_MS = 25 * 60 * 1000;
  // tarefas concluídas hoje (guardadas no navegador da ilha, zeram à meia-noite)
  const todayKey = () => new Date().toDateString();
  let tasks = (() => { try { const t = JSON.parse(localStorage.getItem('ci-tasks') || '{}'); return t.d === todayKey() ? t.n : 0; } catch { return 0; } })();
  function addTask() {
    tasks += 1;
    try { localStorage.setItem('ci-tasks', JSON.stringify({ d: todayKey(), n: tasks })); } catch {}
  }
  let flashTimer = 0;

  const TASK_KICKER = { start: 'Tarefa iniciada', done: 'Tarefa concluída', fail: 'Tarefa falhou' };

  function showFlash(kind, title, meta, ms) {
    flash = { kind, title, meta };
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { flash = null; render(); }, ms);
  }

  const base = p => String(p || '').split(/[\\/]/).filter(Boolean).pop() || '';
  const shortTool = t => (t || '').startsWith('mcp__') ? t.split('__').pop() : (t || '');

  function summarize(tool, input = {}) {
    switch (tool) {
      case 'Bash': case 'PowerShell': return String(input.command || '').split('\n')[0];
      case 'Read': case 'Edit': case 'Write': case 'MultiEdit': return base(input.file_path);
      case 'NotebookEdit': return base(input.notebook_path);
      case 'Grep': case 'Glob': return input.pattern || '';
      case 'WebFetch': try { return new URL(input.url).host; } catch { return ''; }
      case 'WebSearch': return input.query || '';
      case 'Task': case 'Agent': return input.description || '';
      default: return '';
    }
  }

  // +linhas / −linhas de uma edição, contadas pelo texto que o Claude manda trocar
  const lines = t => (typeof t === 'string' && t.length ? t.split('\n').length : 0);
  function diffOf(tool, input = {}) {
    if (tool === 'Edit') return { a: lines(input.new_string), r: lines(input.old_string) };
    if (tool === 'MultiEdit') return (input.edits || []).reduce((d, e) => ({ a: d.a + lines(e.new_string), r: d.r + lines(e.old_string) }), { a: 0, r: 0 });
    if (tool === 'Write') return { a: lines(input.content), r: 0 };
    return null;
  }
  const fmtDiff = d => (d && (d.a || d.r) ? `+${d.a} −${d.r}` : '');

  function session(id, cwd) {
    if (!sessions.has(id)) sessions.set(id, { cwd: '', tool: '', arg: '', steps: [], start: 0, working: false, seen: 0, n: 0, add: 0, del: 0, pid: 0 });
    const s = sessions.get(id);
    if (cwd) s.cwd = cwd;
    s.seen = performance.now();
    return s;
  }

  function onEvent(e) {
    log(`evento ${e.hook_event_name}`);
    const sid = e.session_id || 'local';
    const s = session(sid, e.cwd);
    if (e.island_ppid) s.pid = e.island_ppid;
    switch (e.hook_event_name) {
      case 'UserPromptSubmit':
        Object.assign(s, { working: true, start: performance.now(), tool: 'Pensando', arg: '', steps: [], n: 0, add: 0, del: 0 });
        perms = perms.filter(p => p.session !== sid);
        if (notice?.session === sid) notice = null;
        done = null;
        if (e.scheduled_task) {
          s.scheduled = e.scheduled_task;
          showFlash('start', s.scheduled.title, 'agendada', 3500);
        }
        break;
      case 'PreToolUse': {
        if (e.island_ask && e.island_id != null) {
          asks.push({ id: e.island_id, session: sid, input: e.tool_input || {}, cwd: s.cwd, idx: 0, answers: {}, picked: new Set() });
          break;
        }
        if (!s.working) Object.assign(s, { working: true, start: performance.now(), steps: [], n: 0, add: 0, del: 0 });
        s.tool = shortTool(e.tool_name);
        s.arg = summarize(e.tool_name, e.tool_input);
        const d = diffOf(e.tool_name, e.tool_input);
        s.n += 1;
        if (d) { s.add += d.a; s.del += d.r; }
        s.steps.push({ tool: s.tool, arg: s.arg, st: 'run', diff: fmtDiff(d) });
        s.steps = s.steps.slice(-3);
        break;
      }
      case 'PostToolUse':
      case 'PostToolUseFailure': {
        const step = s.steps.find(x => x.st === 'run' && x.tool === shortTool(e.tool_name));
        if (step) step.st = e.hook_event_name === 'PostToolUse' ? 'ok' : 'fail';
        perms = perms.filter(p => p.session !== sid);
        break;
      }
      case 'PermissionRequest':
        if (e.island_id != null) perms.push({ id: e.island_id, session: sid, tool: e.tool_name, input: e.tool_input || {}, cwd: s.cwd,
          canAlways: Array.isArray(e.permission_suggestions) && e.permission_suggestions.length > 0 });
        break;
      case 'Notification': {
        const type = e.notification_type;
        if (type === 'permission_prompt' && perms.some(p => p.session === sid)) break;
        const text = type === 'idle_prompt' ? 'Esperando você'
          : type === 'permission_prompt' ? 'Pedindo permissão'
          : (e.message || 'Aviso');
        notice = { session: sid, text, cwd: s.cwd };
        break;
      }
      case 'StopFailure':
        if (s.working || s.scheduled) {
          showFlash('fail', s.scheduled ? s.scheduled.title : base(s.cwd) || 'Sessão', 'erro', 8000);
        }
        s.working = false;
        perms = perms.filter(p => p.session !== sid);
        break;
      case 'Stop':
        if (s.working && s.scheduled) {
          showFlash('done', s.scheduled.title, fmtElapsed(performance.now() - s.start), 6000);
        } else if (s.working) {
          done = { elapsed: fmtElapsed(performance.now() - s.start), pid: s.pid };
          clearTimeout(doneTimer);
          doneTimer = setTimeout(() => { done = null; render(); }, 6000);
        }
        if (s.working) addTask();
        s.working = false;
        perms = perms.filter(p => p.session !== sid);
        break;
      case 'SessionEnd':
        sessions.delete(sid);
        perms = perms.filter(p => p.session !== sid);
        asks = asks.filter(q => q.session !== sid);
        if (notice?.session === sid) notice = null;
        break;
    }
    render();
  }

  // sessão sem sinal há 20 min (terminal fechado sem Stop) deixa de contar
  const STALE = 20 * 60 * 1000;
  function workingSessions() {
    const now = performance.now();
    return [...sessions.values()].filter(s => s.working && now - s.seen < STALE).sort((a, b) => a.start - b.start);
  }
  function focusSession() {
    let best = null;
    for (const s of workingSessions()) if (!best || s.seen > best.seen) best = s;
    return best;
  }

  /* ---------- uso do plano ---------- */
  function usageWindows() {
    const rl = usage?.rate_limits;
    if (!rl || !cfg?.uso?.mostrar) return [];
    const out = [];
    for (const [k, label] of [['five_hour', '5h'], ['seven_day', 'semana']]) {
      const w = rl[k];
      if (w && typeof w.used_percentage === 'number') out.push({ label, pct: Math.round(w.used_percentage), reset: w.resets_at });
    }
    return out;
  }
  const fmtReset = ts => {
    if (!ts) return '';
    const d = new Date(ts * 1000);
    const same = d.toDateString() === new Date().toDateString();
    const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return same ? hm : d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') + ' ' + hm;
  };
  function renderUsage() {
    const ws = usageWindows();
    const el = $('[data-usage]');
    el.hidden = !ws.length;
    el.replaceChildren(...ws.map(w => {
      const span = document.createElement('span');
      span.className = 'u' + (w.pct >= 80 ? ' hot' : '');
      const bar = document.createElement('i');
      bar.style.setProperty('--p', Math.min(100, w.pct) + '%');
      const t = document.createElement('span');
      t.textContent = `${w.label} ${w.pct}%`;
      const r = document.createElement('em');
      r.textContent = w.reset ? 'volta ' + fmtReset(w.reset) : '';
      span.append(t, bar, r);
      return span;
    }));
    return ws.length ? 26 : 0;
  }

  function renderSessions(list) {
    const ul = $('[data-sess]');
    ul.replaceChildren(...list.map(s => {
      const li = document.createElement('li');
      const dot = document.createElement('span'); dot.className = 'st-run';
      const name = document.createElement('span'); name.className = 'name'; name.textContent = s.scheduled ? s.scheduled.title : (base(s.cwd) || 'sessão');
      const what = document.createElement('span'); what.className = 'what'; what.textContent = s.arg ? `${s.tool} ${s.arg}` : s.tool;
      const t = document.createElement('span'); t.className = 'time'; t.dataset.since = s.start;
      li.append(dot, name, what, t);
      return li;
    }));
  }

  /* ---------- desenho ---------- */
  let lastLabel = '';
  function setLabel(tool, arg) {
    const key = tool + '\u0000' + arg;
    if (key === lastLabel) return;
    lastLabel = key;
    $$('[data-tool-label]').forEach(el => {
      const b = document.createElement('b');
      b.textContent = tool;
      el.replaceChildren(b, document.createTextNode(arg));
      if (!reduce) el.animate(
        [{ opacity: 0, filter: 'blur(4px)', transform: 'translateY(4px)' },
         { opacity: 1, filter: 'blur(0)', transform: 'none' }],
        { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    });
  }

  function renderSteps(s) {
    const ul = $('[data-steps]');
    ul.replaceChildren(...s.steps.map(step => {
      const li = document.createElement('li');
      const mark = document.createElement('span');
      if (step.st === 'run') mark.className = 'st-run';
      else { mark.className = step.st === 'ok' ? 'st-ok' : 'st-fail'; mark.textContent = step.st === 'ok' ? '✓' : '✕'; }
      const tool = document.createElement('span'); tool.className = 'tool'; tool.textContent = step.tool;
      const arg = document.createElement('span'); arg.textContent = step.arg;
      if (step.diff) { const d = document.createElement('i'); d.className = 'diff'; d.textContent = step.diff; arg.append(' ', d); }
      li.append(mark, tool, arg);
      return li;
    }));
  }

  function renderPerm(p) {
    const shell = p.tool === 'Bash' || p.tool === 'PowerShell';
    const edit = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(p.tool);
    $('[data-perm-title]').textContent = shell ? 'Quer rodar um comando'
      : edit ? 'Quer editar um arquivo'
      : p.tool === 'WebFetch' ? 'Quer abrir um site'
      : `Quer usar ${shortTool(p.tool)}`;
    const extra = perms.length > 1 ? ` · +${perms.length - 1}` : '';
    $('[data-perm-where]').textContent = base(p.cwd) + extra;
    const body = shell ? p.input.command
      : edit ? (p.input.file_path || p.input.notebook_path)
      : p.tool === 'WebFetch' ? p.input.url
      : JSON.stringify(p.input);
    const pre = document.createElement('span');
    pre.className = 'p';
    pre.textContent = shell ? '$' : shortTool(p.tool);
    $('[data-perm-cmd]').replaceChildren(pre, document.createTextNode(String(body || '').slice(0, 300)));
    $('[data-always]').hidden = !p.canAlways;
  }

  /* ---------- pergunta do Claude (AskUserQuestion) ---------- */
  function renderQuestion(q) {
    const qs = q.input.questions || [];
    const cur = qs[q.idx] || {};
    $('[data-q-title]').textContent = cur.header || 'Claude pergunta';
    $('[data-q-where]').textContent = (qs.length > 1 ? `${q.idx + 1}/${qs.length} · ` : '') + base(q.cwd);
    $('[data-q-text]').textContent = cur.question || '';
    const multi = !!cur.multiSelect;
    $('[data-q-opts]').replaceChildren(...(cur.options || []).map(o => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt' + (q.picked.has(o.label) ? ' on' : '');
      b.textContent = o.label;
      if (o.description) b.title = o.description;
      b.addEventListener('click', () => pick(q, o.label, multi));
      return b;
    }));
    $('[data-q-send]').hidden = !multi;
  }
  function pick(q, label, multi) {
    const cur = (q.input.questions || [])[q.idx] || {};
    if (multi) {
      q.picked.has(label) ? q.picked.delete(label) : q.picked.add(label);
      renderQuestion(q);
      return;
    }
    q.answers[cur.question] = label;
    nextQuestion(q);
  }
  function nextQuestion(q) {
    const qs = q.input.questions || [];
    q.idx += 1;
    q.picked = new Set();
    if (q.idx < qs.length) { shownKey = ''; return render(); }
    asks.shift();
    invoke('answer', { id: q.id, answers: q.answers }).catch(() => {});
    render();
  }

  /* ---------- tela inicial: mostradores ---------- */
  const two = n => String(n).padStart(2, '0');
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return two(Math.floor(s / 60)) + ':' + two(s % 60); };
  const focusLeft = () => !focus ? FOCUS_MS : focus.paused != null ? focus.paused : focus.end - Date.now();
  function setRing(el, p) { if (el) el.style.setProperty('--p', Math.max(0, Math.min(100, p))); }
  function renderHome() {
    const now = new Date();
    $('[data-h-date]').textContent = now.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
    $('[data-h-time]').textContent = two(now.getHours()) + ':' + two(now.getMinutes());
    $('[data-h-tasks]').textContent = tasks;
    const w = usageWindows().find(x => x.label === '5h');
    $('[data-h-plan]').textContent = w ? w.pct + '%' : '—';
    $('[data-h-plan-reset]').textContent = w && w.reset ? 'volta ' + fmtReset(w.reset) : 'sem dados';
    $('[data-dial="plano"]').classList.toggle('hot', !!w && w.pct >= 80);
    setRing($('[data-dial="plano"] .ring-svg'), w ? w.pct : 0);
    renderFocus();
  }
  function renderFocus() {
    const left = focusLeft();
    const txt = mmss(left);
    const pct = focus ? (left / FOCUS_MS) * 100 : 0;
    $('[data-h-focus]').textContent = txt;
    const st = $('[data-h-focus-st]');
    st.textContent = focus ? 'parar' : 'começar';
    st.classList.toggle('parar', !!focus);
    $('[data-dial="foco"]').classList.toggle('rodando', !!focus && focus.paused == null);
    setRing($('[data-dial="foco"] .ring-svg'), pct);
    $('[data-focus-left]').textContent = txt;
  }
  function tickFocus() {
    if (!focus) return;
    if (focus.paused == null && focus.end - Date.now() <= 0) {
      focus = null;
      notice = { session: null, text: 'Foco de 25 min terminou', cwd: '', tone: 'ok' };
      render();
      return;
    }
    renderFocus();
  }

  /* ---------- arquivo solto na ilha ---------- */
  function renderFile() {
    const n = file.paths.length;
    $('[data-f-name]').textContent = n > 1 ? `${n} arquivos` : base(file.paths[0]);
    const paste = platform === 'macos' ? 'Cmd+V' : 'Ctrl+V';
    $('[data-f-msg]').textContent = file.msg
      || (file.phase === 'over' ? 'Solte para mandar ao Claude.'
        : platform === 'windows' ? `Copio o caminho e abro o terminal da sessão. Depois é só colar (${paste}).`
        : `Copio o caminho. Depois é só colar no Claude (${paste}).`);
    $('.l-file .actions').hidden = file.phase !== 'ready';
  }
  function sessionPid() {
    const s = focusSession() || [...sessions.values()].sort((a, b) => b.seen - a.seen)[0];
    return s ? s.pid : 0;
  }

  let current = null;
  function render() {
    island.dataset.tone = notice?.tone || '';
    if (perms.length) { renderPerm(perms[0]); return show('permission'); }
    if (asks.length) {
      renderQuestion(asks[0]);
      const layer = $('.l-question');
      let h = 0;
      layer.style.width = '420px'; // mede na largura final, não na da pílula de agora
      for (const el of layer.children) if (el.offsetParent) h = Math.max(h, el.offsetTop + el.offsetHeight);
      layer.style.width = '';
      return show('question', { w: 420, h: Math.max(140, h + 16), r: 22 });
    }
    if (file) { renderFile(); return show('file'); }
    const s = focusSession();
    current = s;
    if (flash) {
      $('[data-task-icon]').dataset.kind = flash.kind;
      $('[data-task-kicker]').textContent = TASK_KICKER[flash.kind];
      $('[data-task-title]').textContent = flash.title;
      $('[data-task-meta]').textContent = flash.meta;
      return show('task');
    }
    if (s) {
      const list = workingSessions();
      const many = list.length > 1;
      setLabel(s.tool, s.arg);
      $('[data-diff]').textContent = fmtDiff({ a: s.add, r: s.del });
      const cnt = $('[data-count]');
      cnt.hidden = !many;
      cnt.textContent = list.length;
      const where = s.cwd ? `${base(s.cwd)} · ${s.cwd}` : '';
      const stats = [s.n ? `${s.n} ${s.n === 1 ? 'passo' : 'passos'}` : '', fmtDiff({ a: s.add, r: s.del })].filter(Boolean).join(' · ');
      $('[data-meta]').textContent = many ? `${list.length} sessões trabalhando`
        : s.scheduled ? `Tarefa agendada: ${s.scheduled.title}` : [stats, where].filter(Boolean).join(' · ');
      island.classList.toggle('many', many);
      if (many) renderSessions(list.slice(0, 5)); else renderSteps(s);
      renderUsage();
      tickTimer();
      if (!(hovering || pinned)) return show('working');
      // altura pelo conteúdo: cabeçalho, lista ou passos, e a linha de uso
      const layer = $('.l-expanded');
      let h = 0;
      for (const el of layer.children) if (el.offsetParent) h = Math.max(h, el.offsetTop + el.offsetHeight);
      h = Math.max(96, h + 14);
      return show('expanded', { w: 400, h, r: 22 });
    }
    pinned = false;
    if (done) {
      $('[data-done-time]').textContent = done.elapsed;
      const canTerm = platform === 'windows' && !!done.pid;
      $('[data-open-term]').hidden = !canTerm;
      return show('done', canTerm && anchor[0] !== 'm' ? { ...sizeOf('done'), w: 300 } : undefined);
    }
    if (notice) {
      showingUpdate = false;
      $('[data-notice]').textContent = notice.text;
      $('[data-notice-where]').textContent = base(notice.cwd);
      return show('notice');
    }
    // versão nova: aviso fica até o clique (que instala)
    if (update) {
      showingUpdate = true;
      $('[data-notice]').textContent = updating ? 'Atualizando…' : `Versão ${update} disponível`;
      $('[data-notice-where]').textContent = updating ? '' : 'clique para atualizar';
      return show('notice', { ...sizeOf('notice'), w: 384 });
    }
    showingUpdate = false;
    // parada, com o mouse em cima: tela inicial com os mostradores
    if (hovering) { renderHome(); return show('home'); }
    if (focus) { renderFocus(); return show('focus'); }
    show('idle');
  }

  function fmtElapsed(ms) {
    const s = Math.max(1, Math.round(ms / 1000));
    return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
  }
  function tickTimer() {
    if (!current) return;
    const s = Math.floor((performance.now() - current.start) / 1000);
    const txt = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    $$('[data-timer]').forEach(el => { if (el.textContent !== txt) el.textContent = txt; });
    const now = performance.now();
    $$('[data-since]').forEach(el => {
      const t = Math.floor((now - Number(el.dataset.since)) / 1000);
      const v = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
      if (el.textContent !== v) el.textContent = v;
    });
  }
  setInterval(tickTimer, 250);
  setInterval(() => { tickFocus(); if (shown === 'home') renderHome(); }, 1000);

  /* ---------- interação ---------- */
  function decide(allow, always = false) {
    const p = perms.shift();
    if (!p) return;
    invoke('decide', { id: p.id, allow, always }).catch(() => {});
    render();
  }
  $('[data-allow]').addEventListener('click', () => decide(true));
  $('[data-deny]').addEventListener('click', () => decide(false));
  $('[data-always]').addEventListener('click', () => decide(true, true));
  $('[data-q-skip]').addEventListener('click', () => {
    const q = asks.shift();
    if (q) invoke('answer', { id: q.id, answers: null }).catch(() => {});
    render();
  });
  $('[data-q-send]').addEventListener('click', () => {
    const q = asks[0];
    if (!q) return;
    const cur = (q.input.questions || [])[q.idx] || {};
    q.answers[cur.question] = [...q.picked].join(', ');
    nextQuestion(q);
  });
  $('[data-open-term]').addEventListener('click', e => {
    e.stopPropagation();
    if (done?.pid) invoke('focus_terminal', { pid: done.pid }).catch(() => {});
    done = null; render();
  });
  $('[data-dial="foco"]').addEventListener('click', e => {
    e.stopPropagation();
    // "parar" encerra; o resto do mostrador começa e pausa
    if (focus && e.target.closest('[data-h-focus-st]')) { focus = null; return render(); }
    if (!focus) focus = { end: Date.now() + FOCUS_MS, paused: null };
    else if (focus.paused != null) { focus.end = Date.now() + focus.paused; focus.paused = null; }
    else focus.paused = focus.end - Date.now();
    renderHome();
  });
  $('[data-f-cancel]').addEventListener('click', e => { e.stopPropagation(); file = null; render(); });
  $('[data-f-copy]').addEventListener('click', e => {
    e.stopPropagation();
    if (!file) return;
    const text = file.paths.map(p => (/\s/.test(p) ? `"${p}"` : p)).join(' ');
    invoke('copy_text', { text }).then(() => {
      const pid = sessionPid();
      const go = platform === 'windows' && pid ? invoke('focus_terminal', { pid }) : Promise.resolve(false);
      return go.then(ok => {
        file.phase = 'sent';
        file.msg = ok ? 'Caminho copiado e terminal na frente: cole com Ctrl+V.' : 'Caminho copiado: cole no Claude.';
        render();
        setTimeout(() => { file = null; render(); }, 3500);
      });
    }).catch(err => { file.msg = 'Não deu para copiar: ' + err; render(); });
  });
  $('.l-notice').addEventListener('click', () => {
    if (showingUpdate && !notice) {
      if (updating) return;
      updating = true; render();
      invoke('install_update').catch(e => { updating = false; log('atualizacao: ' + e); update = null; render(); });
      return;
    }
    notice = null; render();
  });
  $('.l-focus').addEventListener('click', () => { hovering = true; render(); });
  $('.l-done').addEventListener('click', () => { done = null; render(); });
  $('.l-working').addEventListener('click', () => { pinned = true; render(); });
  $('.l-expanded').addEventListener('click', () => { pinned = false; hovering = false; render(); });

  // Passar o mouse a caminho de outra coisa não abre a ilha: só depois de parar em cima.
  const HOVER_WAIT = 450;
  let enterT = 0, leaveT = 0;
  function setHover(on) {
    clearTimeout(leaveT); clearTimeout(enterT);
    document.body.classList.toggle('hot', on);
    if (dragging) return;
    if (on) enterT = setTimeout(() => { hovering = true; render(); }, HOVER_WAIT);
    else leaveT = setTimeout(() => { hovering = false; render(); }, 180);
  }

  /* ---------- arrastar: solta e ela encaixa no canto mais perto ---------- */
  let press = null, dragging = false, swallowClick = false;
  island.addEventListener('pointerdown', e => {
    log('pointerdown ' + e.button);
    if (e.button !== 0 || e.target.closest('button')) return;
    press = { x: e.screenX, y: e.screenY, id: e.pointerId };
  });
  island.addEventListener('pointermove', e => {
    if (!press || dragging) return;
    if (Math.hypot(e.screenX - press.x, e.screenY - press.y) < 5) return;
    dragging = true;
    island.setPointerCapture(press.id);
    island.classList.add('dragging');
    clearTimeout(enterT);
    hovering = false; pinned = false; render();
    target.p = PAD; move();
    invoke('drag_start').catch(() => {});
  });
  const release = e => {
    log(e.type + ' dragging=' + dragging);
    press = null;
    if (!dragging) return;
    dragging = false;
    swallowClick = true;
    island.classList.remove('dragging');
    // o Rust parte da posição exata de agora, com a distância que ainda falta para a borda
    sendHit(cur.w, cur.h);
    invoke('drag_end', { pad: Math.max(0, cur.p) * Z }).catch(() => {});
    target.p = 0; move();
  };
  island.addEventListener('pointerup', release);
  island.addEventListener('pointercancel', release);
  // o clique que fecha um arraste não conta como clique
  island.addEventListener('click', e => {
    if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault(); }
  }, true);

  function applyCfg(c) {
    cfg = c;
    const ap = c.aparencia || {};
    Z = Math.min(1.4, Math.max(0.8, Number(ap.escala) || 1));
    document.documentElement.style.zoom = Z;
    document.body.style.setProperty('--op', Math.min(1, Math.max(0.3, Number(ap.opacidade) || 1)));
    document.body.classList.toggle('compact', !!ap.compacto);
    shownKey = '';
    render();
    paint();
    sendHit(Math.max(cur.w, target.w), Math.max(cur.h, target.h));
  }

  function setAnchor(a) {
    anchor = a;
    island.dataset.anchor = a;
    shownKey = '';
    render();
    paint();
    sendHit(Math.max(cur.w, target.w), Math.max(cur.h, target.h));
  }

  if (T) {
    listen('island-event', e => onEvent(e.payload));
    listen('island-expire', e => { perms = perms.filter(p => p.id !== e.payload); asks = asks.filter(q => q.id !== e.payload); render(); });
    try {
      T.webview.getCurrentWebview().onDragDropEvent(ev => {
        const p = ev.payload;
        if (p.type === 'enter') { file = { paths: p.paths || [], phase: 'over' }; island.classList.add('dropping'); }
        else if (p.type === 'drop') { file = { paths: p.paths || [], phase: 'ready' }; island.classList.remove('dropping'); }
        else if (p.type === 'leave') { if (file?.phase === 'over') file = null; island.classList.remove('dropping'); }
        else return;
        if (file && !file.paths.length) file = null;
        render();
      });
    } catch (err) { log('arrastar arquivo indisponível: ' + err); }
    listen('island-hover', e => setHover(!!e.payload));
    listen('island-anchor', e => setAnchor(e.payload));
    listen('island-meeting', e => document.body.classList.toggle('meeting', !!e.payload));
    listen('island-config', e => applyCfg(e.payload));
    listen('island-usage', e => { usage = e.payload; render(); });
    listen('island-update', e => { update = e.payload; render(); });
    invoke('get_config').then(r => { platform = r.plataforma || ''; usage = r.uso && r.uso.rate_limits ? r.uso : null; update = r.atualizacao || null; applyCfg(r.cfg); }).catch(() => {});
    invoke('get_anchor').then(setAnchor).catch(() => {});
  } else {
    // fora do Tauri (navegador): hover normal e window.islandEvent para testar
    island.addEventListener('pointerenter', () => setHover(true));
    island.addEventListener('pointerleave', () => setHover(false));
    window.islandEvent = onEvent;
    window.islandCfg = applyCfg;
    window.islandAnchor = setAnchor;
    window.islandUsage = u => { usage = u; render(); };
    window.islandFile = (paths, phase = 'ready') => { file = paths ? { paths, phase } : null; render(); };
    window.islandHover = on => { hovering = on; render(); };
    platform = 'windows';
  }

  paint();
  sendHit(cur.w, cur.h);
})();
