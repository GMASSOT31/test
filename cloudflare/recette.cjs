process.env.QUIZY_TARGET = 'cloudflare';
const { chromium } = require('playwright');
const {
  makeWorldCf,
  install,
  page,
  login,
  ADM,
  LEO,
  EMMA,
  answerCurrent,
  startLesson,
} = require('../tests/harness');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const w = makeWorldCf(undefined, { timeZone: 'Europe/Paris' });
w.run('adminData', ADM);
const student = w.run('saveStudent', ADM, LEO).id;
const auth = [LEO.classe, LEO.pseudo, LEO.pin];
const studentData = () => w.run('getStudentData', ...auth);
(async () => {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await install(ctx, w);
    ctx.setDefaultTimeout(5000);
    const p = await ctx.newPage();
    const errors = [];
    ctx.on('weberror', (e) => {
      errors.push(e.error().message);
      console.log(e.error().message);
    });
    p.on('dialog', async (dialog) => {
      console.log(dialog.message());
      await dialog.accept().catch(() => {});
    });
    const parent = async () => {
      await p.goto(page('admin.html'));
      await p.fill('#admin-pseudo', ADM.pseudo);
      await p.fill('#password', ADM.password);
      await p.click('#unlock');
      await p.click('#tab-quiz-liste');
      await p.click('#prepare');
    };
    const click = (name) => p.getByRole('button', { name, exact: true }).click();
    const shot = (name) => p.screenshot({ path: '/tmp/' + name + '.png' });
    await parent();
    await shot('parent');
    await click('Continuer');
    const prompt = await p.evaluate(() => preparationPrompt({ classe: '5B' }));
    assert(!prompt.includes(LEO.pseudo));
    const packet = JSON.parse(prompt.split('fictif ')[1].trim());
    const check = (input) => w.ctx.packet_(input);
    assert.deepEqual(check(packet).errors, []);
    for (const field of [
      { correct: 9 },
      { notion: 'nn' },
      { id: 'a2' },
      { question: packet.blanc[0].question },
    ]) {
      const bad = structuredClone(packet);
      Object.assign(bad.exercices[0], field);
      assert(check(bad).errors.length);
    }
    await click('J’ai la réponse');
    const area = p.locator('#steps textarea');
    for (const text of ['Je refuse', '{"version":', 'texte libre']) {
      await area.fill(text);
      assert.equal(await p.getByText('Envoyer à mon enfant').count(), 0);
    }
    await area.fill(JSON.stringify({ ...packet, blanc: [] }));
    await click('Continuer · lot C');
    await parent();
    await click('J’ai la réponse');
    await area.fill(
      'Voici\n```json\n' + JSON.stringify({ version: packet.version, blanc: packet.blanc }) + '\n```',
    );
    assert(!studentData().quizzes.some((q) => q.notions));
    await shot('apercu');
    const confirmation = p.waitForEvent('dialog');
    await click('Envoyer à mon enfant');
    await confirmation;
    await p.waitForSelector('#preparation', { state: 'hidden' });
    const quiz = studentData().quizzes.find((q) => q.notions);
    assert(quiz && !quiz.blanc);
    assert(!JSON.stringify(studentData()).includes('426 est divisible'));
    const id = quiz.id;
    w.run('saveStudent', ADM, EMMA);
    assert.throws(() => w.run('startMock', EMMA.classe, EMMA.pseudo, EMMA.pin, id));
    await p.goto(page('Index.html'));
    await login(p, LEO);
    await startLesson(p, packet.titre);
    await shot('diagnostic');
    await answerCurrent(p, true);
    await p.waitForFunction(() => pendingSaves === 0);
    const proof = () => studentData().srs[id].proofs.n1;
    assert.equal(proof().level, 2);
    await p.reload();
    await p.locator('.card.lecon', { hasText: packet.titre }).first().click();
    await click('Faire mon contrôle blanc');
    await p.locator('.panel textarea').fill('13');
    await shot('blanc');
    await click('Terminer et voir mon bilan');
    await p.getByText('Ton bilan').waitFor();
    await shot('bilan');
    assert(proof().error);
    assert(w.run('startMock', ...auth, id).seen);
    const attempt = (i, ok, sid, op, conf = '') =>
      w.run('answer', ...auth, id, quiz.questions[i].id, i ? 'rappel' : 'qcm', ok, conf, sid, op);
    attempt(0, true, 's', '1');
    attempt(1, true, 's', '2');
    attempt(1, true, 's', '2');
    assert.equal(proof().level, 1);
    w.advance(86400000 * 2);
    attempt(1, true, 't', '3', 'doute');
    assert.equal(proof().level, 1);
    attempt(1, true, 'u', '4');
    assert.equal(proof().level, 2);
    attempt(2, true, 'v', '5');
    assert.equal(proof().level, 2);
    w.advance(86400000 * 4);
    attempt(2, true, 'w', '6');
    assert.equal(proof().level, 3);
    w.advance(86400000 * 8);
    attempt(1, true, 'x', '7');
    assert.equal(proof().level, 3);
    w.advance(86400000 * 8);
    attempt(2, true, 'y', '8');
    assert.equal(proof().level, 3);
    w.advance(86400000 * 8);
    attempt(3, true, 'z', '9');
    assert.equal(proof().level, 4);
    const patch = {
      version: packet.version,
      blanc: [{ ...packet.blanc[0], id: 't2', question: 'Quelle somme tester pour 147 ?' }],
    };
    assert(w.run('extendMock', ADM, id, patch));
    assert.throws(() => w.run('extendMock', ADM, id, patch));
    const resumed = w.run('startMock', ...auth, id);
    const form = ['12'];
    const report = w.run('submitMock', ...auth, id, resumed.token, form, 'op');
    assert(report.rows[0].ok);
    assert.deepEqual(w.run('submitMock', ...auth, id, resumed.token, ['0'], 'op'), report);
    const fresh = w.run('startMock', ...auth, id);
    assert(!fresh.seen && fresh.questions[0] === patch.blanc[0].question);
    assert.deepEqual(errors, []);
    console.log('OK parcours parent, élève, contrôle et preuves');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
