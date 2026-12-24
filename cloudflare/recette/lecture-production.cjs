// Vérification publique après publication. Aucune authentification.
// Les données envoyées au Worker se limitent à des GET de pages et ressources statiques.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');
const root = 'https://quizy.gabriel-massot31.workers.dev';
const versions = new Set();

(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
    const publicFiles = new Set(['/', '/parents', '/installer', '/bienvenue', '/bienvenue.js',
      '/bienvenue.css', '/logo-white.svg', '/nunito.woff2', '/cahier.webp', '/soir.webp']);
    await ctx.route('**/*', route => {
      const request = route.request(), url = new URL(request.url());
      return request.method() === 'GET' && url.origin === root && publicFiles.has(url.pathname)
        ? route.continue() : route.abort();
    });
    const tab = await ctx.newPage();
    const cases = [['/', 'index.html'], ['/parents', 'parents.html'], ['/installer', 'installer.html'],
      ['/bienvenue?v=1', 'bienvenue.html', 'Il a réussi son quiz.'],
      ['/bienvenue?v=2', 'bienvenue.html', '19 h 17.'],
      ['/bienvenue?v=3', 'bienvenue.html', 'Réussir un QCM,']];
    for (const [route, file, title] of cases) {
      const response = await tab.goto(root + route);
      assert.equal(response.status(), 200);
      const version = response.headers()['x-quizy-version'];
      assert.match(version, /^[0-9a-f-]{36}$/i);
      versions.add(version);
      assert((await response.body()).equals(readFileSync(__dirname + '/../public/' + file)));
      if (title) {
        assert((await tab.locator('h1').innerText()).includes(title));
        await tab.locator('main .cta').first().click();
        assert(await tab.locator('dialog').isVisible());
        await tab.keyboard.press('Escape');
      }
      console.log(route, response.status(), version);
    }
    assert.equal(versions.size, 1);
  } finally { await browser.close(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
