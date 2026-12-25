process.env.QUIZY_TARGET = 'cloudflare';
const { makeWorldCf, install, page, ADM } = require('../../tests/harness');
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const w = makeWorldCf(),
  url = page('bienvenue');
const offers = ['Il a réussi', '19 h 17', 'Réussir un QCM', '19 h 17'];
(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await install(ctx, w);
    const p = await ctx.newPage(),
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const external = (r) => {
      if (!r.url().startsWith(new URL(url).origin)) errors.push(r.url());
    };
    p.on('request', external);
    p.setDefaultTimeout(7000);
    const title = () => p.locator('h1').innerText();
    for (const width of [390, 1366, 320]) {
      await p.setViewportSize({ width, height: 844 });
      for (const v of [1, 2, 3, 4]) {
        await p.goto(url + '?v=' + v);
        assert((await title()).includes(offers[v - 1]));
        assert.equal(await p.locator('.openloop').isVisible(), v === 4);
        assert.equal(await p.locator('.science').isVisible(), v === 4);
        assert.equal(await p.locator('.outcome').isVisible(), v === 4);
        if (v === 4) {
          assert((await p.locator('.openloop').innerText()).includes('Mais est-ce suffisant'));
          assert.equal(await p.locator('.science .card').count(), 4);
        }
        await p.evaluate(() => document.fonts.ready);
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (width !== 320)
          await p.screenshot({ fullPage: true, path: __dirname + '/' + v + '-' + width + '.png' });
        if (process.env.AXE && width === 390) {
          await p.addScriptTag({ path: process.env.AXE });
          const issues = await p.evaluate(async () =>
            (await axe.run()).violations.map((x) => [x.id, x.nodes[0].target]),
          );
          console.log('axe', v, issues);
          assert.deepEqual(issues, []);
        }
        await p.locator('main .cta').first().click();
        assert(await p.locator('dialog').isVisible());
        if (process.env.AXE && width === 390) {
          const issues = await p.evaluate(async () => (await axe.run()).violations.map((x) => x.id));
          assert.deepEqual(issues, []);
        }
        await p.keyboard.press('Escape');
        assert(!(await p.locator('dialog').isVisible()));
      }
    }
    assert(!w.props.landing_abc);
    await p.goto(url);
    const first = await title();
    assert(first.includes(offers[3]));
    assert(await p.locator('.science').isVisible());
    await p.reload();
    assert.equal(await title(), first);
    await p.goto(url + '?v=3');
    await p.goto(url + '?v=8');
    assert.equal(await title(), first);
    await p.locator('main .cta').last().click();
    await p.fill('#email', 'adulte@example.invalid');
    await p.click('form button');
    await p.getByText('Demande reçue').waitFor();
    await p.reload();
    const totals = () => w.run('adminData', ADM).landingCounts;
    assert.deepEqual(totals(), [[0,0],[0,0],[0,0],[1,1]]);
    assert.deepEqual(
      totals().reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]),
      [1, 1],
    );
    const baseline = totals();
    const forcedPage = await ctx.newPage();
    await forcedPage.goto(url + '?v=3');
    await forcedPage.locator('main .cta').last().click();
    await forcedPage.fill('#email', 'campagne@example.invalid');
    await forcedPage.click('form button');
    await forcedPage.getByText('Demande reçue').waitFor();
    assert.deepEqual(totals(), baseline);
    const campaign = w.run('adminData', ADM).applications.find((x) => x.email === 'campagne@example.invalid');
    w.run('decideAdmission', ADM, campaign.id, 'reject');
    await forcedPage.close();
    const disabled = await ctx.newPage();
    await disabled.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('indisponible');
        },
      }),
    );
    await disabled.goto(url);
    assert((await disabled.locator('h1').innerText()).includes(offers[3]));
    await disabled.reload();
    assert((await disabled.locator('h1').innerText()).includes(offers[3]));
    assert.deepEqual(totals(), baseline);
    await disabled.close();
    for (const n of [1, 2, 3]) {
      const fresh = await browser.newContext();
      await fresh.addInitScript((v) => localStorage.setItem('quizy-abc', String(v)), n);
      const tab = await fresh.newPage();
      await tab.goto(url);
      assert((await tab.locator('h1').innerText()).includes(offers[3]));
      assert(await tab.locator('.science').isVisible());
      await tab.goto(url + '?v=' + n);
      assert(!(await tab.locator('.science').isVisible()));
      await tab.goto(url);
      assert(await tab.locator('.science').isVisible());
      await fresh.close();
    }
    // Les statistiques existantes A/B/C ne sont ni effacées ni attribuées à la version 4.
    const historique = [[10, 2], [12, 3], [8, 1]];
    w.props.landing_abc = JSON.stringify(historique);
    assert.deepEqual(totals(), [...historique, [0, 0]]);
    w.run('landingVisit', randomUUID(), 4);
    assert.deepEqual(totals(), [...historique, [1, 0]]);
    const requests = () => w.run('adminData', ADM).applications;
    w.run('requestAdmission', 'ADULTE@example.invalid', '', '');
    assert.equal(requests().length, 1);
    assert.throws(() => w.run('requestAdmission', 'test@example.invalid', 'robot', ''));
    assert(!JSON.stringify(w.run('backupData', ADM)).includes('adulte@example.invalid'));
    const family = { pseudo: 'Autre', famille: 'Test', password: randomUUID() };
    const code = w.run('setInviteCode', ADM, 'new').code;
    w.run('createFamily', code, family);
    w.run('setInviteCode', ADM, 'close');
    const pending = requests()[0];
    assert(!w.run('adminData', family).applications);
    assert.throws(() => w.run('decideAdmission', family, pending.id, 'accept'));
    assert.throws(() => w.run('createFamily', pending.id, { ...family, pseudo: 'NonAutorise' }));
    p.off('request', external);
    await p.goto(page('admin.html'));
    await p.fill('#admin-pseudo', ADM.pseudo);
    await p.fill('#password', ADM.password);
    await p.click('#unlock');
    await p.click('#acct-btn');
    await p.click('#menu-parents');
    await p.locator('#admissions button', { hasText: 'Accepter' }).click();
    const personal = await p.locator('#admissions code').innerText();
    const other = await ctx.newPage();
    await other.goto(url + '?v=2');
    await other.getByText('Activer mon invitation').click();
    await other.locator('#su-code').waitFor({ timeout: 5000 });
    await other.fill('#su-code', personal);
    await other.fill('#su-famille', 'Exemple');
    await other.fill('#su-pseudo', 'ParentExemple');
    await other.fill('#su-pw', family.password);
    await other.fill('#su-pw2', family.password);
    await other.click('#su-save');
    await other.waitForSelector('#admin-area:not([hidden])', { timeout: 6000 });
    assert(!requests().length);
    assert.throws(() => w.run('createFamily', personal, { ...family, pseudo: 'Encore' }));
    for (const action of ['reject', 'expire']) {
      w.run('requestAdmission', 'autre@example.invalid', '', '');
      const id = requests()[0].id;
      w.run('decideAdmission', ADM, id, 'accept');
      const invite = requests()[0].code;
      if (action === 'reject') w.run('decideAdmission', ADM, id, 'reject');
      else w.advance(49 * 3600000);
      assert.throws(() => w.run('createFamily', invite, { ...family, pseudo: 'Encore' }));
    }
    for (let i = 0; i < 10; i++) w.run('requestAdmission', i + '@example.invalid', '', '');
    assert.throws(() => w.run('requestAdmission', 'extra@example.invalid', '', ''));
    w.advance(8 * 86400000);
    assert.equal(requests().length, 0);
    for (const path of ['/', '/parents', '/installer', '/?invitation=1'])
      assert.equal((await ctx.request.get(new URL(path, url).href)).status(), 200);
    assert.deepEqual(errors, []);
    console.log('OK 4 variantes, CTA, attribution, mesures, accès, invitation, limites et anciennes routes');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
