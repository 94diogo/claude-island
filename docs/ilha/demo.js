// Roteiro da ilha no topo do site: os mesmos eventos que os hooks mandam, em loop.
// index.html, island.css e island.js desta pasta são cópias de ui/, feitas por brand/gerar.py.
(() => {
  const ev = (nome, extra) => window.islandEvent({ hook_event_name: nome, session_id: 'demo', cwd: 'claude-island', ...extra });
  const usar = (tool_name, tool_input) => ev('PreToolUse', { tool_name, tool_input });
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // em tela estreita a ilha diminui para caber
  const ajustar = () => window.islandCfg({ aparencia: { escala: Math.min(1, innerWidth / 446) } });
  ajustar();
  addEventListener('resize', ajustar);
  window.islandAnchor('tc');

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    ev('UserPromptSubmit');
    usar('Bash', { command: 'cargo tauri build' });
    return;
  }

  (async () => {
    for (;;) {
      await wait(1600);
      ev('UserPromptSubmit');
      usar('Edit', { file_path: 'island.css', old_string: 'a', new_string: 'b\nc\nd' });
      await wait(2400);
      usar('Bash', { command: 'cargo tauri build' });
      await wait(2800);
      ev('PermissionRequest', { island_id: 1, tool_name: 'Bash', tool_input: { command: 'git push origin main' }, permission_suggestions: [1] });
      await wait(2800);
      const permitir = document.querySelector('[data-allow]');
      permitir.style.transform = 'scale(0.96)';
      await wait(180);
      permitir.style.transform = '';
      permitir.click();
      usar('Bash', { command: 'git push origin main' });
      await wait(2400);
      ev('Stop');
      await wait(6200);
    }
  })();
})();
