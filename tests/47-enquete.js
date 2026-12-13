// cible: cloudflare
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { makeWorld, install, login, page, LEO, EMMA, ADM, ok, summary } = require('./harness');
const dossier = {
  version: 1, titre: 'Mystère à la gare', scenes: [{
    lieu: 'La gare', mission: 'Une mauvaise information circule. Démêle les versions.',
    temoins: [
      { nom: 'Jeanne', role: 'Marchande', replique: 'Le train permet d’expédier plus vite.' },
      { nom: 'Roger', role: 'Voyageur', replique: 'La diligence est le seul moyen de voyager entre les villes.' },
      { nom: 'Anna', role: 'Conductrice', replique: 'Je conduis un train qui relie deux villes.' },
    ],
    indices: [
      { titre: 'Horaire', texte: 'Le train assure un départ et une arrivée dans deux villes.' },
      { titre: 'Ticket', texte: 'Sur ce ticket, on lit le prix, mais pas le moyen de transport.' },
      { titre: 'Enveloppe', texte: 'Sur l’enveloppe, on lit le nom du marchand.' },
    ],
    suspect: 1, preuve: 0, resolution: 'L’horaire prouve que le train relie deux villes. La diligence n’est pas le seul moyen.', questions: [1,2]
  }]
};
(async () => {
  const w = makeWorld();
  w.run('adminData', ADM);
  const a = w.run('saveStudent', ADM, LEO).id;
  const b = w.run('saveStudent', ADM, EMMA).id;
  const source = w.run('saveQuiz', ADM, { titre: 'L’Âge industriel', matiere: 'Histoire', pour: [a], questions: [
    { question: 'Quel transport rapproche les villes ?', options: ['Train', 'Autre'], correct: 0 },
    { question: 'Que permet le train ?', reponses: ['Transporter les marchandises plus vite'] }
  ] }).id;
  const before = w.props['quiz_' + source];
  const prompt = w.run('getEnquetePromptData', ADM, source);
  assert.equal(prompt.questions[0].reponse, 'Train');
  assert.equal(prompt.questions[1].reponse, 'Transporter les marchandises plus vite');
  assert.ok(!JSON.stringify(prompt).includes('Léo') && !JSON.stringify(prompt).includes(LEO.pin));
  ok(true, 'le prompt contient le quiz source et ses corrections, sans données élèves');
  assert.throws(() => w.run('validateEnquete', ADM, source, { ...dossier, scenes: [{ ...dossier.scenes[0], questions: [12] }] }), /numéros/);
  const invite = w.run('setInviteCode', ADM, 'new');
  const code = typeof invite === 'string' ? invite : invite.code || w.props.INVITE_CODE;
  const other = { pseudo: 'Maman Test', password: 'autre-secret' };
  w.run('createFamily', code || w.props.INVITE_CODE, { ...other, famille: 'Famille fictive' });
  assert.throws(() => w.run('getEnquetePromptData', other, source), /inaccessible/);
  ok(true, 'rejet des références inventées et accès aux sources cloisonné entre familles');

  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await install(ctx, w);
    await ctx.addInitScript(() => {
      window.qeSpoken = [];
      window.qeCut = 0;
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, 'speechSynthesis', { value: {
        getVoices: () => [{ localService: true, lang: 'fr-FR' }],
        speak(u) { window.qeSpoken.push(u.text); u.onstart(); },
        cancel() { window.qeCut++; }
      } });
    });
    const errors = [];
    const parent = await ctx.newPage();
    parent.on('pageerror', e => errors.push(e.message));
    await parent.goto(page('admin.html'));
    await parent.fill('#admin-pseudo', ADM.pseudo);
    await parent.fill('#password', ADM.password);
    await parent.click('#unlock');
    await parent.click('#tab-quiz-liste');
    const actions = parent.getByRole('group', {name:'Créer dans Leçons'});
    assert.deepEqual((await actions.getByRole('button').allTextContents()).map(x => x.trim()), ['Créer un QUIZy','Créer une enquête QUIZy','Créer une discipline']);
    await actions.getByRole('button', {name:'Créer une discipline'}).click();
    assert.equal(await parent.locator('#discipline-form').isVisible(), true);
    await actions.getByRole('button', {name:'Créer une enquête QUIZy'}).click();
    assert.equal(await parent.locator('#discipline-form').isVisible(), false);
    assert.ok(await parent.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.QUIZY_LESSONS_SCREENSHOT) {
      await parent.evaluate(() => window.scrollTo(0,0));
      await parent.screenshot({path:process.env.QUIZY_LESSONS_SCREENSHOT});
    }
    await parent.selectOption('#qe-source', source);
    await parent.locator('.qe-maker textarea[readonly]').waitFor({ state: 'visible' });
    assert.match(await parent.locator('.qe-maker textarea[readonly]').inputValue(), /Quel transport rapproche les villes/);
    await parent.locator('.qe-maker textarea:not([readonly])').fill('```json\n' + JSON.stringify(dossier) + '\n```');
    await parent.getByRole('button', { name: 'Vérifier l’enquête' }).click();
    await parent.getByRole('button', { name: 'Jouer l’aperçu' }).click();
    await parent.getByRole('button', { name: 'Quitter l’aperçu' }).click();
    await parent.getByRole('button', { name: 'Créer la tuile' }).click();
    const tile = parent.locator('[data-enquete]');
    await tile.waitFor();
    assert.equal(await parent.locator('#enquete-maker').isVisible(), false);
    const id = await tile.getAttribute('data-enquete');
    assert.equal(w.run('getStudentData', LEO.classe, LEO.pseudo, LEO.pin).enquetes, undefined);
    assert.throws(() => w.run('setEnqueteAccess', other, id, []), /introuvable/);
    assert.throws(() => w.run('setEnqueteAccess', ADM, id, ['intrus']), /inaccessible/);
    await tile.getByText('Gérer les destinataires').click();
    await tile.locator('input[value="' + a + '"]').check();
    await tile.getByRole('button', { name: 'Enregistrer les destinataires' }).click();
    await parent.getByText('Destinataires enregistrés.').waitFor();
    ok(true, 'Parents : sélection, prompt, import IA, aperçu, tuile sans destinataire par défaut puis attribution');
    assert.throws(() => w.run('getStudentEnquete', EMMA.classe, EMMA.pseudo, EMMA.pin, id), /attribuée/);
    assert.throws(() => w.run('checkEnqueteVerdict', EMMA.classe, EMMA.pseudo, EMMA.pin, id, 0, 1, 0), /attribuée/);
    assert.equal(w.run('getStudentData', EMMA.classe, EMMA.pseudo, EMMA.pin).enquetes, undefined);
    assert.equal('suspect' in w.run('getStudentEnquete', LEO.classe, LEO.pseudo, LEO.pin, id).scenes[0], false);
    ok(true, 'seul le destinataire reçoit la tuile et aucun corrigé avant le verdict');
    const student = await ctx.newPage();
    student.on('pageerror', e => errors.push(e.message));
    await student.goto(page('Index.html'));
    await login(student, LEO);
    await student.getByRole('button', { name: 'Ouvrir l’enquête' }).click();
    await student.locator('.qe-game').waitFor();
    assert.equal(await student.locator('.qe-portrait svg').count(), 3);
    assert.match(await student.evaluate(() => qeSpoken.at(-1)), /Une mauvaise information circule/);
    await student.getByRole('button', { name: 'Écouter les choix' }).click();
    assert.match(await student.evaluate(() => qeSpoken.at(-1)), /Les témoins :.*Roger.*Les indices :/);
    const confirm = student.getByRole('button', { name: 'Rendre mon verdict' });
    assert.equal(await confirm.isDisabled(), true);
    await student.locator('.qe-game summary').filter({ hasText: 'Roger' }).click();
    assert.equal(await student.locator('.qe-speaking').count(), 1);
    assert.match(await student.evaluate(() => qeSpoken.at(-1)), /^La diligence/);
    if (process.env.QUIZY_SCREENSHOT) await student.locator('.qe-theatre').screenshot({path: process.env.QUIZY_SCREENSHOT});
    await student.getByRole('button', { name: 'Contester Roger' }).click();
    assert.equal(await student.locator('.qe-speaking').count(), 0);
    await student.locator('.qe-game summary').filter({ hasText: 'Ticket' }).click();
    assert.match(await student.evaluate(() => qeSpoken.at(-1)), /^Ticket\. Sur ce ticket/);
    await student.getByRole('button', { name: 'Retenir : Ticket' }).click();
    await confirm.click();
    await student.getByText('Tu as repéré le bon témoin.', { exact: false }).waitFor();
    await student.locator('.qe-game summary').filter({ hasText: 'Horaire' }).click();
    await student.getByRole('button', { name: 'Retenir : Horaire' }).click();
    await confirm.click();
    await student.getByRole('button', { name: 'Clore le dossier' }).waitFor();
    assert.match(await student.evaluate(() => qeSpoken.at(-1)), /^L’horaire prouve/);
    await student.getByRole('button', { name: 'Clore le dossier' }).click();
    await student.getByRole('heading', { name: 'Affaire classée !' }).waitFor();
    await student.getByRole('button', { name: 'Retour à mes leçons' }).click();
    await student.locator('.card.lecon').filter({hasText:'L’Âge industriel'}).waitFor();
    assert.equal(w.props['quiz_' + source], before);
    assert.equal(Object.keys(w.props).filter(k => k.startsWith('srs_')).length, 0);
    assert.ok(await student.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
    w.run('setEnqueteAccess', ADM, id, [a,b]);
    w.run('deleteStudent', ADM, b);
    assert.deepEqual(w.run('adminData', ADM).enquetes[0].pour, [a]);
    w.run('deleteEnquete', ADM, id);
    assert.equal(w.run('getStudentData', LEO.classe, LEO.pseudo, LEO.pin).enquetes, undefined);
    ok(true, 'élève sur téléphone : choix de preuve, erreur, correction, finale et retour, sans modifier le quiz ni sa progression');
  } finally { await browser.close(); }
  process.exit(summary() ? 1 : 0);
})().catch(e => { console.log('ECHEC:', e.stack); process.exit(1); });
