// Run in Code mode for Codex's in-app browser with `preview` bound to the
// existing http://127.0.0.1:4178/helianthe/ tab using cua.getTab.
async function checkHeliantheStartup(preview) {
  const started = Date.now();
  const ui = preview.playwright;
  try {
    await preview.goto('http://127.0.0.1:4178/helianthe/#about');
    await preview.reload();

    const menu = ui.getByRole('navigation', { name: 'Site sections' });
    await menu.waitFor({ state: 'visible', timeoutMs: 10000 });
    await ui.getByRole('heading', { name: 'About Helianthe', exact: true })
      .waitFor({ state: 'visible', timeoutMs: 10000 });

    await menu.getByRole('button', { name: 'Cards', exact: true }).click();
    await ui.getByRole('heading', { name: 'Cards', exact: true })
      .waitFor({ state: 'visible', timeoutMs: 10000 });
    await ui.getByRole('searchbox', { name: 'Search by card name' })
      .waitFor({ state: 'visible', timeoutMs: 10000 });
  } finally {
    const errors = (await preview.dev.logs({ levels: ['error'], limit: 100 }))
      .filter(entry => Date.parse(entry.timestamp) >= started);
    const alert = ui.locator('#startup-error');
    if (await alert.isVisible() || errors.length) {
      throw new Error(['Helianthe startup failed.', ...errors.map(entry => entry.message)].join('\n'));
    }
  }
  return 'Passed: navigation, About, Cards, and no new console errors.';
}

nodeRepl.write(await checkHeliantheStartup(preview));
