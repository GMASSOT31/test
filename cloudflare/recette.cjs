process.env.QUIZY_TARGET = 'cloudflare';
const { chromium, devices } = require('playwright');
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
const { randomUUID } = require('node:crypto');
const w = makeWorldCf(undefined, { timeZone: 'Europe/Paris' });
w.run('adminData', ADM);
const student = w.run('saveStudent', ADM, LEO).id;
const auth = [LEO.classe, LEO.pseudo, LEO.pin];
const studentData = () => w.run('getStudentData', ...auth);
(async () => {
  const browser = await chromium.launch();
  try {
    const standalone = process.env.QUIZY_STANDALONE === '1';
    const ctx = await browser.newContext(
      standalone ? devices['iPhone 13'] : { viewport: { width: 375, height: 812 } },
    );
    await install(ctx, w, { installation: standalone });
    await ctx.addInitScript((flag) => {
      if (flag) Object.defineProperty(navigator, 'standalone', { value: true });
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.copied = text;
          },
          readText: async () => {
            throw new Error('Collage refusé');
          },
        },
      });
    }, standalone);
    ctx.setDefaultTimeout(12000);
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
    await click('Copier la demande');
    const prompt = await p.evaluate(() => window.copied);
    assert(prompt.includes(LEO.classe));
    assert(!prompt.includes(LEO.pin));
    assert(!prompt.includes(LEO.pseudo));
    const packet = JSON.parse(prompt.split('fictif ')[1].trim());
    const check = (input) => w.ctx.packet_(input);
    assert.deepEqual(check(packet).errors, []);
    const partial = await p.evaluate(
      (raw) => readPreparation(raw),
      JSON.stringify(packet).split(',"blanc":')[0] + ',"blanc":[{"id":"',
    );
    assert(partial.errors.length && partial.data.exercices.length === packet.exercices.length);
    assert.deepEqual(w.ctx.packet_(packet, check(packet).data), check(packet));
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
    await click('Coller la réponse de l’IA');
    await p.waitForFunction(() => document.activeElement.tagName === 'TEXTAREA');
    for (const text of ['Je refuse', '{"version":', 'texte libre']) {
      await area.fill(text);
      assert.equal(await p.getByText('Envoyer à mon enfant').count(), 0);
    }
    const mode = process.argv[2] || 'normal';
    if (mode === 'normal') {
      await area.fill(
        'Voici le cours ' + JSON.stringify(packet).replace(/"/g, (v, i) => (i % 2 ? '”' : '“')),
      );
    } else {
      if (mode === 'quota') {
        await click('Quota atteint ou réponse coupée ? Fractionner');
        await click('J’ai la réponse');
        await area.fill(JSON.stringify({ ...packet, exercices: [], blanc: [] }));
        await click('Continuer · lot B');
        await click('J’ai la réponse');
        await area.fill(JSON.stringify({ version: packet.version, exercices: packet.exercices }));
      } else {
        const bad = structuredClone(packet);
        bad.exercices[0].correct = 12;
        bad.blanc = [];
        await area.fill(JSON.stringify(bad));
        await click('Corriger avec mon IA');
        await click('J’ai la réponse');
        await area.fill(JSON.stringify({ version: packet.version, exercices: [packet.exercices[0]] }));
      }
      await click('Continuer · lot C');
      await parent();
      await click('J’ai la réponse');
      await area.fill(
        'Voici\n```json\n' + JSON.stringify({ version: packet.version, blanc: packet.blanc }) + '\n```',
      );
    }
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
    assert(!JSON.stringify(await p.evaluate(() => allDecks())).includes('426 est divisible'));
    await shot('diagnostic');
    await answerCurrent(p, true);
    await p.waitForFunction(() => pendingSaves === 0);
    const proof = () => studentData().srs[id].proofs.n1;
    assert.equal(proof().level, 2);
    await p.reload();
    await p.locator('.card.lecon', { hasText: packet.titre }).first().click();
    await click('Faire mon contrôle blanc');
    await p.locator('.panel textarea').fill('13');
    await p.reload();
    await p.locator('.card.lecon', { hasText: packet.titre }).first().click();
    await click('Faire mon contrôle blanc');
    assert.equal(await p.locator('.panel textarea').inputValue(), '13');
    assert(!(await p.locator('.panel').innerText()).includes('Correction'));
    await shot('blanc');
    await click('Terminer et voir mon bilan');
    await p.getByText('Ton bilan').waitFor();
    await shot('bilan');
    assert(proof().error);
    const before = structuredClone(proof());
    assert.throws(() =>
      w.run(
        'answer',
        ...auth,
        id,
        quiz.questions.find((q) => q.reponses).id,
        'rappel',
        true,
        '',
        's',
        'forged',
      ),
    );
    assert.deepEqual(proof(), before);
    await click('Revoir mes erreurs');
    await p.locator('.panel.session .question').waitFor();
    assert(!(await p.locator('.panel.session').innerText()).includes('426 est divisible'));
    await p.goto(page('admin.html'));
    await p.fill('#admin-pseudo', ADM.pseudo);
    await p.fill('#password', ADM.password);
    await p.click('#unlock');
    const card = p.locator('.kid[data-student="' + student + '"]');
    await card.waitFor();
    if ((await card.locator('.kid-head').getAttribute('aria-expanded')) === 'false')
      await card.locator('.kid-head').click();
    await card.locator('.lr-main', { hasText: packet.titre }).click();
    await card.locator('summary', { hasText: 'notions rappelées' }).click();
    const details = card.locator('details[open]').first();
    assert((await details.innerText()).includes('13'));
    await details.scrollIntoViewIfNeeded();
    await shot('suivi');
    assert(w.run('startMock', ...auth, id).seen);
    const attempt = (i, ok, sid, op, conf = '') =>
      w.run(
        'answer',
        ...auth,
        id,
        quiz.questions.find((q) => q.variante === packet.exercices[i].id).id,
        i ? 'rappel' : 'qcm',
        ok ? (i ? packet.exercices[i].reponses[0] : packet.exercices[i].options[0]) : '',
        conf,
        sid,
        op,
      );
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
    const code = w.run('setInviteCode', ADM, 'new').code;
    const outsider = { pseudo: 'AutreFoyer', password: randomUUID().slice(0, 14) };
    w.run('createFamily', code, { ...outsider, famille: 'Autre' });
    assert.throws(() => w.run('sendPreparation', outsider, packet, student, '', randomUUID()));
    assert.throws(() => w.run('extendMock', outsider, id, patch));
    assert(!JSON.stringify(w.run('adminData', outsider)).includes(packet.titre));
    const subjects = [
      ['Histoire', 'fait', 'Bastille', '1789', 'En quelle année a eu lieu la prise de la Bastille ?', 1],
      ['Anglais', 'concept', 'Prétérit', 'went', 'Complète « She … home yesterday » avec go.', 3],
      ['Vocabulaire', 'fait', 'Félin', 'chat', 'Quel félin domestique miaule ?', 0],
    ];
    for (const [matiere, type, libelle, response, question, days] of subjects) {
      const lesson = structuredClone(packet);
      lesson.matiere = matiere;
      lesson.titre = libelle;
      Object.assign(lesson.notions[0], { type, libelle, attendu: question, explication: response });
      lesson.exercices.forEach((q, i) => {
        q.question = ['Reconnais', 'Rappelle', 'Applique', 'Complète'][i] + ' · ' + question;
        q.explication = response;
        if (q.options) q.options = [response, 'Autre'];
        else q.reponses = [response];
      });
      lesson.blanc = [
        {
          id: 'o1',
          notion: 'n1',
          forme: 'ouverte',
          question: 'Explique avec tes mots · ' + question,
          modele: response,
          criteres: [response],
          explication: response,
        },
      ];
      const date = days ? new Date(w.now() + days * 86400000).toISOString().slice(0, 10) : '';
      const token = randomUUID();
      const saved = w.run('sendPreparation', ADM, lesson, student, date, token);
      assert.deepEqual(w.run('sendPreparation', ADM, lesson, student, date, token), saved);
      const r = studentData().srs[saved.id];
      assert.equal(r.exam, date);
      assert.equal(Boolean(r.plan.length), Boolean(days));
      const exam = w.run('startMock', ...auth, saved.id);
      assert(!JSON.stringify(exam).includes(response));
      const summary = w.run('submitMock', ...auth, saved.id, exam.token, [response], randomUUID());
      assert.equal(summary.rows[0].ok, null);
      assert(!studentData().srs[saved.id].proofs);
    }
    // Restauration entièrement isolée dans une deuxième base SQLite en mémoire.
    const snapshot = structuredClone(w.run('backupData', ADM));
    const env = { INSTALL_CODE: randomUUID() };
    const restored = makeWorldCf({}, { env, timeZone: 'Europe/Paris', now: w.now() });
    restored.core.install({ code: env.INSTALL_CODE, data: snapshot, pseudo: ADM.pseudo, password: randomUUID() });
    const after = restored.reopen().app.getStudentData(...auth);
    assert.deepEqual(after.srs[id], studentData().srs[id]);
    assert.deepEqual(after.quizzes.find(q => q.id === id), quiz);
    assert.deepEqual(restored.run('startMock', ...auth, id),fresh);
    assert.deepEqual(errors, []);
    console.log('OK parcours parent, élève, contrôle et preuves');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
