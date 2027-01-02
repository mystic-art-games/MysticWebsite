(() => {
  const toggle = document.getElementById('theme-toggle');
  const applyTheme = dark => {
    document.body.classList.toggle('dark-mode', dark);
    toggle.querySelector('.theme-state').textContent = dark ? 'On' : 'Off';
    toggle.setAttribute('aria-pressed', String(dark));
  };

  let dark = false;
  try { dark = localStorage.getItem('mystic-art-theme') === 'dark'; } catch {}
  applyTheme(dark);
  toggle.addEventListener('click', () => {
    const next = !document.body.classList.contains('dark-mode');
    applyTheme(next);
    try { localStorage.setItem('mystic-art-theme', next ? 'dark' : 'light'); } catch {}
  });
})();
