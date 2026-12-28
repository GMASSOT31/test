// cible: cloudflare
// Envoi d'un quiz par SMS, sans compte (/q#<jeton>) : recette A1 à A15 du cahier des charges. Données fictives, en mémoire.
// QUIZY_CAPTURES=<dossier> : enregistre aussi des captures d'écran (aucune par défaut).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { makeWorld, makeWorldCf, install, login, page, CF, LEO, ADM, ok, summary } = require('./harness');

const DAY = 86400000, MIN = 60000;
const GONE = "Ce lien n'est plus disponible.";
const CAP = process.env.QUIZY_CAPTURES;
const shot = async (p, name, opts = {}) => { if (CAP) { fs.mkdirSync(CAP, { recursive: true }); await p.screenshot({ path: path.join(CAP, name + '.png'), ...opts }); } };
const IMG = { src: '/media/' + 'ab'.repeat(16) };
const TOKEN = /^[0-9a-f]{32}$/;

// n questions à choix ; la bonne réponse est toujours « Juste k » (jamais première dans l'ordre alphabétique)
const qcm = (n, tag = '') => Array.from({ length: n }, (_, i) => ({ question: `Question ${tag}${i + 1} ?`, options: ['Juste ' + (i + 1), 'Autre ' + (i + 1), 'Zut ' + (i + 1)],
  correct: 0, explication: 'SECRET-EXPLICATION ' + (i + 1), rappel: ['SECRET-RAPPEL'] }));
const juste = question => 'Juste ' + /(\d+) \?$/.exec(question)[1];

(async () => {
  const w = makeWorld({ ADMIN_PASSWORD: 'secret' }, {});
  w.run('adminData', ADM);
  const leo = w.run('saveStudent', ADM, LEO).id;
  w.run('setInviteCode', ADM, 'new');
  const DUP = { pseudo: 'Parent Fictif', password: 'autre-secret' };
  w.run('createFamily', w.props.INVITE_CODE, { ...DUP, famille: 'Famille fictive' });
  const fam = w.run('adminData', ADM).parents[0].id;
  const main = w.run('saveQuiz', ADM, { titre: 'Capitales fictives', emoji: '🗺️', matiere: 'Test', pour: [leo], questions: [
    ...qcm(6),
    { question: 'Doublon 7 ?', options: ['Juste 7', 'Juste 7', 'Autre 7'], correct: 1 },
    { question: 'Avec image ?', options: ['a', 'b'], correct: 0, image: IMG },
    { question: 'Image en correction ?', options: ['a', 'b'], correct: 0, imageReponse: IMG },
    { question: 'Écrite ?', reponses: ['mot'] },
  ] }).id;
  const famQuiz = w.run('saveQuiz', DUP, { titre: 'Leçon de la famille', questions: qcm(5) }).id;
  const T = (fn, ...a) => w.try(fn, ...a);
  const shares = () => Object.keys(w.props).filter(k => k.startsWith('partage_'));
  const open = t => T('openQuizShare', t), check = (t, q, r) => T('checkQuizShareAnswer', t, q, r);
  const create = (cred, kind, id) => { w.advance(MIN); return w.run('createQuizShare', cred, kind, id); };   // une minute plus tard : hors limite de création

  // ---------- coupé par défaut, pilote ----------
  ok(!w.props.share_access && w.run('getShareSettings', ADM).on === false, 'coupé par défaut : aucun réglage enregistré');
  ok(T('createQuizShare', ADM, 'quiz', main).err && w.run('listQuizShares', ADM).enabled === false && !shares().length, 'coupé : aucun lien possible, même pour l’administrateur');
  ok(!/partage|sms/i.test(JSON.stringify(Object.keys(w.run('adminData', ADM)).filter(k => k !== 'partagees'))), 'adminData est inchangé');
  ok(/administrateur principal/.test(T('setShareAccess', DUP, true, []).err) && /administrateur principal/.test(T('getShareSettings', DUP).err), 'réglage réservé à l’administrateur principal');
  ok(/Pilote/.test(T('setShareAccess', ADM, true, [fam]).err) && !w.props.share_access, 'pilote : aucune autre famille ne peut être ouverte');
  ok(T('setShareAccess', ADM, 'oui', []).err && T('setShareAccess', ADM, true).err, 'réglage mal formé refusé');
  ok(w.run('setShareAccess', ADM, true, []).on === true, 'activé par l’administrateur');
  ok(T('createQuizShare', DUP, 'quiz', famQuiz).err && w.run('listQuizShares', DUP).enabled === false, 'pilote activé : l’autre famille n’a toujours aucun accès');
  const publiques = [...w.core.PUBLIC].filter(n => /share/i.test(n)).sort();
  const attendues = ['checkQuizShareAnswer', 'createQuizShare', 'getShareSettings', 'listQuizShares', 'openQuizShare', 'revokeQuizShare', 'setShareAccess'];
  ok(attendues.every(n => publiques.includes(n)) && publiques.filter(n => n !== 'setShare').length === 7, 'sept fonctions publiques, pas une de plus');

  // ---------- A1 : aucune correction avant la réponse ----------
  const l1 = create(ADM, 'quiz', main);
  ok(TOKEN.test(l1.token) && TOKEN.test(l1.id) && l1.expires === w.now() + 7 * DAY, 'lien créé : jeton de 32 caractères, 7 jours');
  ok(!JSON.stringify({ ...w.props }).includes(l1.token) && !JSON.stringify(w.sql.exec('SELECT * FROM cache').toArray()).includes(l1.token), 'le jeton n’est enregistré nulle part (props, cache)');
  const o1 = open(l1.token).ok, brut = JSON.stringify(o1);
  ok(Object.keys(o1).sort().join() === 'emoji,expires,questions,titre' && o1.questions.every(q => Object.keys(q).sort().join() === 'id,options,question'), 'A1 liste blanche : champs attendus seulement');
  ok(!/correct|explication|rappel|imageReponse|SECRET|fam|media|pour/i.test(brut), 'A1 ni correction, ni explication, ni rappel, ni image, ni famille');
  ok(o1.questions.length === 7 && !/image/i.test(brut) && !brut.includes('Écrite'), 'questions avec image (énoncé ou correction) et réponses écrites écartées');
  ok(o1.questions.every(q => q.options.join() === [...q.options].sort().join()), 'A1 options dans l’ordre alphabétique : la bonne réponse n’est pas trahie');
  const dbl = o1.questions.find(q => q.question === 'Doublon 7 ?');
  ok(dbl.options.join() === 'Autre 7,Juste 7' && check(l1.token, dbl.id, 'Juste 7').ok.ok === true, 'options identiques : proposées une fois, comparées par leur texte');

  // ---------- A2, A3 ----------
  const q1 = o1.questions[0];
  for (const bad of ['Inventée', '', null, 0, ['Juste 1'], { a: 1 }, 'juste 1']) {
    const r = check(l1.token, q1.id, bad);
    if (!r.err || /Juste|SECRET/.test(r.err)) ok(false, 'A2 réponse hors options : ' + JSON.stringify(bad));
  }
  ok(/a changé/.test(check(l1.token, q1.id, 'Inventée').err) && /a changé/.test(check(l1.token, 'deadbeef', 'Juste 1').err), 'A2 réponse hors options ou question inconnue : refusée sans correction');
  const avecImage = w.run('adminData', ADM).quizzes.find(q => q.id === main).questions.find(q => q.image);
  ok(/a changé/.test(check(l1.token, avecImage.id, 'a').err), 'question avec image : impossible à corriger par le lien');
  const avant = JSON.stringify({ ...w.props });
  for (let k = 0; k < 10; k++) { const q = o1.questions[k % 6]; check(l1.token, q.id, k % 2 ? q.options[0] : juste(q.question)); }
  ok(JSON.stringify({ ...w.props }) === avant, 'A3 dix réponses : base strictement identique');
  const faux = check(l1.token, q1.id, 'Autre 1').ok;
  ok(faux.ok === false && faux.correct === 'Juste 1' && faux.explication === 'SECRET-EXPLICATION 1' && Object.keys(faux).sort().join() === 'correct,explication,ok', 'correction calculée par le serveur, après la réponse');

  // ---------- A4 : identifiants et mots de passe ----------
  ok(T('revokeQuizShare', ADM, 'quiz_' + main).err && T('createQuizShare', ADM, 'deck', main).err && T('createQuizShare', ADM, 'quiz', '../x').err && T('createQuizShare', ADM, 'quiz', { a: 1 }).err, 'A4 identifiants et types mal formés refusés');
  ok(/incorrect/.test(T('createQuizShare', { pseudo: ADM.pseudo, password: 'faux' }, 'quiz', main).err), 'A4 mauvais mot de passe refusé');
  ok(/introuvable/.test(T('createQuizShare', ADM, 'quiz', famQuiz).err), 'A4 l’administrateur ne peut pas envoyer la leçon d’une famille');

  // ---------- PILOTE : le verrou tient à l'exécution, quel que soit le contenu de la base ----------
  // Lien falsifié mais cohérent : bonne empreinte, bonnes dates, réglage ouvert à la famille. Seul le pilote peut le refuser.
  const jetonFaux = 'c0ffee'.repeat(5) + 'ab', idFaux = w.ctx.shareId_(jetonFaux);
  const parentFam = JSON.parse(w.props['parent_' + fam]), lecon = w.run('adminData', DUP).quizzes.find(q => q.id === famQuiz);
  const lienFaux = (plus = {}) => JSON.stringify({ kind: 'quiz', quizId: famQuiz, quizAjoute: lecon.ajoute, fam, famAjoute: parentFam.ajoute, created: w.now(), expires: w.now() + DAY, ...plus });
  const reglageOuvert = JSON.stringify({ on: true, familles: [fam] });
  const qFam = lecon.questions[0];
  const etrangerRefuse = () => T('createQuizShare', DUP, 'quiz', famQuiz).err === "L'envoi par SMS n'est pas disponible." && T('createQuizShare', DUP, 'builtin', 'byzance').err
    && JSON.stringify(w.run('listQuizShares', DUP)) === '{"enabled":false,"links":[]}' && open(jetonFaux).err === GONE && check(jetonFaux, qFam.id, qFam.options[0]).err === GONE;
  w.props.share_access = reglageOuvert;
  w.props['partage_' + idFaux] = lienFaux();
  ok(etrangerRefuse(), 'PILOTE réglage injecté en base avec une autre famille + lien falsifié : créer, lister, ouvrir, répondre refusés');
  ok(open(l1.token).ok && w.run('listQuizShares', ADM).links.map(l => l.id).join() === l1.id, 'PILOTE l’administrateur garde son lien et ne voit pas le lien falsifié');
  const variantes = [{ fam: null }, { fam: undefined }, { fam: 0 }, { fam: [] }, { fam: [''] }, { fam: false }, { fam: '', famAjoute: 0 }, { fam: '', famAjoute: 0, quizId: main, quizAjoute: 1 }, { fam: '', famAjoute: 0, kind: 'builtin', quizId: 'poker-outs' }];
  ok(variantes.every(v => { w.props['partage_' + idFaux] = lienFaux(v); return open(jetonFaux).err === GONE && check(jetonFaux, qFam.id, qFam.options[0]).err === GONE; }), 'PILOTE champ « famille » falsifié (absent, nul, tableau, administrateur) : refusé');
  for (const mauvais of ['{"on":"true","familles":["' + fam + '"]}', '{"on":1}', '[]', 'null', '{', '"on"']) {
    w.props.share_access = mauvais;
    if (open(l1.token).err !== GONE || !etrangerRefuse()) ok(false, 'PILOTE réglage abîmé : ' + mauvais);
  }
  ok(T('createQuizShare', ADM, 'quiz', main).err, 'PILOTE réglage abîmé : tout est coupé, même pour l’administrateur');
  w.props.share_access = reglageOuvert;
  w.props['partage_' + idFaux] = lienFaux();
  create(ADM, 'builtin', 'byzance');
  ok(!shares().includes('partage_' + idFaux) && open(l1.token).ok && shares().length === 2, 'PILOTE la création suivante supprime le lien étranger, pas les autres');

  // Restauration d'un fichier altéré : réglage ouvert à la famille, lien falsifié et vrai lien de l'administrateur
  w.props['partage_' + idFaux] = lienFaux();
  const sain = w.run('backupData', ADM);
  ok(!Object.keys(sain.proprietes).some(k => k === 'share_access' || k.startsWith('partage_')), 'PILOTE sauvegarde : ni réglage, ni lien');
  const attendu = { ...w.props }; delete attendu.share_access; for (const k of shares()) delete attendu[k];
  const altere = { ...sain, proprietes: { ...sain.proprietes, share_access: reglageOuvert, ['partage_' + idFaux]: lienFaux(), ['partage_' + l1.id]: w.props['partage_' + l1.id] } };
  w.core.importData({ cred: ADM, data: altere });
  ok(JSON.stringify(Object.entries({ ...w.props }).sort()) === JSON.stringify(Object.entries(attendu).sort()), 'PILOTE restauration : toutes les autres données sont identiques, rien d’autre ne manque');
  ok(!w.props.share_access && !shares().length && w.run('getShareSettings', ADM).on === false && T('createQuizShare', ADM, 'quiz', main).err, 'PILOTE restauration : envoi coupé, aucun lien');
  ok(etrangerRefuse() && open(l1.token).err === GONE, 'PILOTE restauration : lien falsifié et ancien lien refusés');
  w.props['partage_' + l1.id] = altere.proprietes['partage_' + l1.id];   // lien resté en base par un autre chemin, fonction coupée
  w.run('setShareAccess', ADM, true, []);
  ok(!shares().length && open(l1.token).err === GONE && etrangerRefuse(), 'PILOTE réactivation après restauration : aucun ancien lien ne revit, la famille reste refusée');
  // même fichier à la première installation d'une base vide
  const neuf = makeWorldCf({}, { env: { INSTALL_CODE: 'code-fictif' }, now: w.now() });
  neuf.core.install({ code: 'code-fictif', data: altere, pseudo: 'Papa', password: 'mot-de-passe-fictif' });
  ok(!Object.keys(neuf.props).some(k => k === 'share_access' || k.startsWith('partage_')) && neuf.try('openQuizShare', l1.token).err === GONE && neuf.try('listQuizShares', DUP).ok.enabled === false && neuf.props['quiz_' + main], 'PILOTE installation avec ce fichier : leçons reprises, envoi coupé, aucun lien');
  w.servir();
  // aucune porte de sortie dans la version livrée
  const livre = fs.readFileSync(CF + 'src/app.gen.js', 'utf8');
  ok(livre.split('var SHARE_PILOT = true;').length === 2 && (livre.match(/SHARE_PILOT\s*=[^=]/g) || []).length === 1 && !/SHARE_PILOT/.test(fs.readFileSync(CF + 'src/core.js', 'utf8') + fs.readFileSync(CF + 'src/worker.js', 'utf8') + fs.readFileSync(CF + 'wrangler.toml', 'utf8')), 'PILOTE version construite : verrou actif, sans variable ni paramètre pour le lever');
  const l2 = create(ADM, 'quiz', main);

  // ---------- contenus refusés ----------
  const court = w.run('saveQuiz', ADM, { titre: 'Trop court', questions: qcm(4) }).id;
  const images = w.run('saveQuiz', ADM, { titre: 'Que des images', questions: [...qcm(4), ...qcm(3, 'i').map(q => ({ ...q, image: IMG }))] }).id;
  w.advance(MIN);
  ok(/au moins 5/.test(T('createQuizShare', ADM, 'quiz', court).err), 'moins de 5 questions à choix : refusé');
  ok(/sans image/.test(T('createQuizShare', ADM, 'quiz', images).err) && listCount('quiz:' + images) === 4, 'images écartées du compte : 4 questions sûres sur 7, refusé');
  function listCount(k) { return w.run('listQuizShares', ADM).questions[k]; }
  ok(['poker-all-in', 'poker-outs'].every(id => /introuvable/.test(T('createQuizShare', ADM, 'builtin', id).err) && listCount('builtin:' + id) === 0), 'poker-all-in et poker-outs écartés');
  ok(/au moins 5/.test(T('createQuizShare', ADM, 'builtin', 'zootopia').err) && listCount('builtin:byzance') === 10, 'leçon fournie à réponses écrites refusée ; Byzance : 10 questions');
  const paquet = { version: 'quizy-1', notions: [{ id: 'n1' }], blanc: [{ id: 'b1', question: 'BLANC' }], creation: 'x' };
  w.props.quiz_prepa = JSON.stringify({ id: 'prepa', titre: 'Préparation', ajoute: 5, pour: [], questions: qcm(6).map((q, i) => ({ id: 'aaaaaaa' + i, ...q })), ...paquet });
  ok(/au moins 5/.test(T('createQuizShare', ADM, 'quiz', 'prepa').err) && listCount('quiz:prepa') === 0, 'préparation « Préparer un contrôle » refusée');
  delete w.props.quiz_prepa;

  // ---------- A5 : même message partout ----------
  const lien = create(ADM, 'quiz', main);
  w.run('revokeQuizShare', ADM, lien.id);
  const lectures = [];
  for (const t of ['f'.repeat(32), lien.token, 'court', '', null, 12, { a: 1 }, ['a'], l2.token.toUpperCase(), l2.token + ' ', l2.id, '__proto__']) lectures.push(open(t).err, check(t, q1.id, 'Juste 1').err);
  ok(lectures.every(e => e === GONE), 'A5 jeton faux, mal formé, coupé, ou identifiant à la place du jeton : même message');
  ok(w.run('revokeQuizShare', ADM, lien.id) === true, 'couper deux fois ne gêne pas');
  const court7 = create(ADM, 'quiz', main);
  w.advance(7 * DAY - 1); ok(open(court7.token).ok, 'A5 encore ouvert juste avant 7 jours');
  w.advance(1); ok(open(court7.token).err === GONE && check(court7.token, q1.id, 'Juste 1').err === GONE, 'A5 expiré à 7 jours pile : ouverture et réponse refusées');
  ok(w.run('listQuizShares', ADM).links.length === 0, 'lien expiré absent de la liste');
  const frais = create(ADM, 'quiz', main);
  ok(shares().join() === 'partage_' + frais.id, 'liens expirés purgés à la création suivante');

  // ---------- A6 : identifiants réutilisés ----------
  const tmp = () => w.run('saveQuiz', ADM, { titre: 'Même titre', questions: qcm(5) }).id;
  const id1 = tmp(), lt = create(ADM, 'quiz', id1), garde = w.props['partage_' + lt.id];
  w.run('deleteQuiz', ADM, id1);
  ok(!shares().includes('partage_' + lt.id) && open(lt.token).err === GONE, 'A6 leçon supprimée : lien purgé');
  w.advance(1000);
  ok(tmp() === id1, 'A6 la leçon recréée reprend le même identifiant');
  w.props['partage_' + lt.id] = garde;   // même si la purge avait manqué
  ok(open(lt.token).err === GONE, 'A6 ancien lien refusé sur la leçon recréée (date d’ajout comparée)');
  delete w.props['partage_' + lt.id];
  const lb = create(ADM, 'builtin', 'byzance');
  ok(open(lb.token).ok.questions.length === 10, 'leçon fournie envoyée');

  // ---------- A7 : fonction coupée ----------
  w.run('setShareAccess', ADM, false, []);
  ok(open(lb.token).err === GONE && check(lb.token, 'x', 'y').err === GONE && !shares().length, 'A7 fonction coupée : tous les liens refusés aussitôt et supprimés');
  w.run('setShareAccess', ADM, true, []);
  ok(open(lb.token).err === GONE, 'réactivée : les anciens liens ne revivent pas');

  // ---------- A8 : le jeton n'ouvre rien d'autre ----------
  const l8 = create(ADM, 'quiz', main);
  ok([['getStudentData', '@invitation', l8.token, l8.token], ['getStudentData', '@invitation', 'invite-' + l8.id, l8.token], ['answer', '@invitation', l8.token, l8.token, main, q1.id, 'qcm', true, '', 's1', 'x'],
    ['adminData', { pseudo: 'Papa', password: l8.token }], ['createFamily', l8.token, { famille: 'Xx', pseudo: 'Yy', password: 'azertyuiop' }], ['revokeQuizShare', { pseudo: '', password: l8.token }, l8.id]]
    .every(([fn, ...a]) => T(fn, ...a).err) && open(l8.token).ok, 'A8 jeton refusé par getStudentData, answer, adminData, createFamily et revokeQuizShare');

  // ---------- A9 : limites ----------
  const l9 = create(ADM, 'quiz', main);
  w.advance(MIN);
  let n = 0; while (open(l9.token).ok && n < 200) n++;
  ok(n === 60 && /Trop de demandes/.test(open(l9.token).err), 'A9 60 ouvertures par minute et par lien');
  n = 0; while (check(l9.token, q1.id, 'Juste 1').ok && n < 300) n++;
  ok(n === 120 && !/Juste|SECRET/.test(check(l9.token, q1.id, 'Juste 1').err), 'A9 120 réponses par minute et par lien');
  ok(open(l8.token).ok && T('getStudentData', LEO.classe, LEO.pseudo, LEO.pin).ok, 'A9 un lien saturé n’affecte ni un autre lien, ni la connexion élève');
  w.advance(MIN);
  ok(open(l9.token).ok && check(l9.token, q1.id, 'Juste 1').ok, 'A9 rétabli la minute suivante');
  const cacheAvant = w.sql.exec('SELECT COUNT(*) AS n FROM cache').toArray()[0].n;
  for (let k = 0; k < 500; k++) open(k.toString(16).padStart(32, '0'));
  ok(open(l8.token).ok && w.sql.exec('SELECT COUNT(*) AS n FROM cache').toArray()[0].n <= cacheAvant + 1, 'A9 500 mauvais jetons : aucun compteur, les bons liens marchent');
  w.advance(MIN);
  const faits = []; for (let k = 0; k < 6; k++) faits.push(T('createQuizShare', ADM, 'quiz', main));
  ok(faits.slice(0, 5).every(r => r.ok) && /Trop de demandes/.test(faits[5].err), 'A9 5 créations par minute');
  w.advance(MIN); let dernier; for (let k = 0; k < 5; k++) dernier = T('createQuizShare', ADM, 'quiz', main);
  ok(/10 liens actifs/.test(dernier.err) && w.run('listQuizShares', ADM).links.length === 10, 'A9 10 liens actifs par famille');
  w.advance(MIN); w.run('revokeQuizShare', ADM, l9.id);
  ok(T('createQuizShare', ADM, 'quiz', main).ok, 'A9 un lien coupé libère sa place');
  w.run('revokeQuizShare', ADM, w.run('listQuizShares', ADM).links[0].id);

  // ---------- A15 : sauvegarde et import ----------
  const sauve = w.run('backupData', ADM), vivants = w.run('listQuizShares', ADM).links;
  ok(vivants.length === 9 && !Object.keys(sauve.proprietes).some(k => k.startsWith('partage_')) && 'quiz_' + main in sauve.proprietes, 'A15 export sans aucun lien');
  const l15 = shares()[0], v15 = w.props[l15];
  w.core.importData({ cred: ADM, data: { ...sauve, proprietes: { ...sauve.proprietes, share_access: '{"on":true,"familles":[]}', [l15]: v15 } } });
  ok(!shares().length && !w.props.share_access && w.run('adminData', ADM).quizzes.length > 0, 'A15 import : liens actifs coupés, aucun lien du fichier réactivé');
  w.run('setShareAccess', ADM, true, []);

  // ================= HORS PILOTE (harnais seulement) : règles entre familles, prêtes pour une ouverture ultérieure =================
  await (async () => {
    const v = makeWorldCf({ ADMIN_PASSWORD: 'secret' }, { horsPilote: true, now: w.now() });
    v.run('adminData', ADM); v.run('setInviteCode', ADM, 'new');
    const inscrire = () => { v.run('createFamily', v.props.INVITE_CODE, { ...DUP, famille: 'Famille fictive' }); return v.run('adminData', ADM).parents[0].id; };
    const vf = inscrire(), T = (f, ...a) => v.try(f, ...a), open = t => T('openQuizShare', t), check = (...a) => T('checkQuizShareAnswer', ...a);
    const shares = () => Object.keys(v.props).filter(k => k.startsWith('partage_'));
    const create = (...a) => { v.advance(MIN); return v.run('createQuizShare', ...a); };
    const aAdm = v.run('saveQuiz', ADM, { titre: 'Leçon admin', questions: qcm(5) }).id, aFam = v.run('saveQuiz', DUP, { titre: 'Leçon de la famille', questions: qcm(5) }).id;
    const ouvrir = (f = [vf]) => v.run('setShareAccess', ADM, true, f);
    ok(/Famille inconnue/.test(T('setShareAccess', ADM, true, ['inconnue']).err) && ouvrir().familles.join() === vf, 'hors pilote : seule une famille existante peut être ajoutée');
    const la = create(ADM, 'quiz', aAdm), lf = create(DUP, 'quiz', aFam);
    ok(open(lf.token).ok.titre === 'Leçon de la famille', 'A4 hors pilote : une famille autorisée envoie sa leçon');
    v.run('setShare', ADM, 'quiz', aAdm, [vf]);
    ok(/introuvable/.test(T('createQuizShare', DUP, 'quiz', aAdm).err), 'A4 hors pilote : leçon de l’administrateur, même partagée, refusée');
    ok(/introuvable/.test(T('createQuizShare', DUP, 'builtin', 'byzance').err), 'A4 hors pilote : leçon fournie que la famille ne voit pas, refusée');
    const listF = v.run('listQuizShares', DUP), listA = v.run('listQuizShares', ADM);
    ok(listF.links.map(l => l.id).join() === lf.id && listA.links.map(l => l.id).join() === la.id, 'A4 hors pilote : chacun ne liste que ses liens');
    ok(!JSON.stringify([listF, listA]).includes(la.token) && !('quiz:' + aAdm in listF.questions), 'A4 hors pilote : aucun jeton ni leçon d’autrui dans la liste');
    ok(/introuvable/.test(T('revokeQuizShare', DUP, la.id).err) && /introuvable/.test(T('revokeQuizShare', ADM, lf.id).err) && open(la.token).ok && open(lf.token).ok, 'A4 hors pilote : personne ne coupe le lien d’un autre');
    v.run('setShare', ADM, 'builtin', 'byzance', [vf]);
    const lb = create(ADM, 'builtin', 'byzance'), lfb = create(DUP, 'builtin', 'byzance'), garde = v.props['partage_' + lfb.id];
    ok(open(lfb.token).ok, 'A7 hors pilote : leçon fournie visible par la famille, lien ouvert');
    v.run('setShare', ADM, 'builtin', 'byzance', []);
    ok(open(lfb.token).err === GONE && open(lb.token).ok, 'A7 hors pilote : leçon retirée à la famille, son lien est refusé, pas celui de l’administrateur');
    v.run('setShare', ADM, 'builtin', 'byzance', [vf]);
    v.props.share_access = JSON.stringify({ on: true, familles: [] });
    ok(open(lfb.token).err === GONE && check(lfb.token, 'x', 'y').err === GONE, 'A7 hors pilote : famille plus autorisée, refusée à la lecture');
    v.props.share_access = JSON.stringify({ on: true, familles: [vf] });
    ouvrir([]);
    ok(open(la.token).ok && !shares().includes('partage_' + lfb.id) && !shares().includes('partage_' + lf.id), 'A7 hors pilote : retirer une famille supprime ses liens, pas les autres');
    ouvrir();
    ok(open(lfb.token).err === GONE && open(lf.token).err === GONE, 'A7 hors pilote : famille réautorisée, ses anciens liens ne revivent pas');
    const lDup = create(DUP, 'builtin', 'byzance');
    v.run('deleteFamily', ADM, vf);
    ok(!shares().includes('partage_' + lDup.id) && open(lDup.token).err === GONE, 'A6 hors pilote : famille supprimée, liens purgés');
    v.advance(1000);
    const vf2 = inscrire();
    v.run('setShare', ADM, 'builtin', 'byzance', [vf]);
    v.props['partage_' + lfb.id] = garde;
    ok(vf2 === vf && open(lfb.token).err === GONE, 'A6 hors pilote : famille recréée sous le même identifiant, ancien lien refusé');
    v.props.share_access = JSON.stringify({ on: true, familles: [vf, 'x'] });
    for (let k = 0; shares().length < 100; k++) v.props['partage_' + (k + 1).toString(16).padStart(32, 'e')] = JSON.stringify({ fam: 'x', kind: 'quiz', quizId: 'x', expires: v.now() + DAY });
    v.advance(MIN);
    ok(/Trop de liens actifs/.test(T('createQuizShare', ADM, 'quiz', aAdm).err), 'A9 hors pilote : 100 liens actifs au total');
    // la même base, relue par la version livrée : le pilote reprend la main
    const livree = v.relireLivre().app, lit = f => { try { return { ok: f() }; } catch (e) { return { err: e.message }; } };
    v.props['partage_' + lDup.id] = JSON.stringify({ ...JSON.parse(garde), famAjoute: JSON.parse(v.props['parent_' + vf]).ajoute, expires: v.now() + DAY });
    ok(open(lDup.token).ok && lit(() => v.relireLivre().app.openQuizShare(lDup.token)).err === GONE && livree.listQuizShares(DUP).enabled === false && lit(() => livree.createQuizShare(DUP, 'quiz', aFam)).err
      && lit(() => livree.openQuizShare(la.token)).ok.titre === 'Leçon admin', 'PILOTE même base, lien valable hors pilote : refusé par la version livrée ; lien de l’administrateur intact');
    w.servir();
  })();

  // ================= NAVIGATEUR =================
  const browser = await chromium.launch();
  const base = page('Index.html').replace(/\/$/, '');
  try {
    const r = await fetch(base + '/q'), csp = r.headers.get('content-security-policy') || '';
    ok(r.status === 200 && /default-src 'none'/.test(csp) && !/unsafe|https?:|data:/.test(csp) && r.headers.get('referrer-policy') === 'no-referrer' && /noindex/.test(r.headers.get('x-robots-tag')), '/q : politique de contenu stricte, no-referrer, noindex');
    const html = await r.text();
    ok(/og:title" content="QUIZy · À toi de jouer !"/.test(html) && /quizy-apercu-invitation\.png/.test(html), '/q : vignette « À toi de jouer ! »');
    ok(!(await fetch(base + '/')).headers.get('content-security-policy'), 'les autres pages ne sont pas touchées');

    // ---------- espace parents ----------
    const tel = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
    const actx = await browser.newContext({ ...tel, permissions: ['clipboard-read', 'clipboard-write'] });
    await install(actx, w);
    w.run('setShareAccess', ADM, false, []);
    const a = await actx.newPage();
    const errs = []; a.on('pageerror', e => errs.push(e.message));
    const entrer = async (p, cred) => {
      await p.goto(page('admin.html')); await p.fill('#admin-pseudo', cred.pseudo); await p.fill('#password', cred.password);
      await p.click('#unlock'); await p.waitForSelector('#admin-area:not([hidden])'); await p.click('#tab-quiz-liste');
      for (const k of ['my-lessons', 'provided-lessons']) { const b = p.locator('#' + k + ' .ls-toggle'); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); }
    };
    await entrer(a, ADM);
    await a.waitForTimeout(300);
    ok(await a.locator('.partage-envoyer').count() === 0 && await a.locator('.builtin-head .builtin-toggle').count() > 10, 'fonction coupée : l’onglet Leçons est inchangé');
    await a.click('#acct-btn'); await a.click('#menu-partage');
    await a.locator('#partage-switch:not([disabled])').waitFor();
    ok(await a.locator('#partage-switch').getAttribute('aria-checked') === 'false', 'panneau : coupé par défaut');
    await a.click('#partage-switch');
    await a.locator('#partage-status.ok').waitFor();
    await a.locator('.partage-envoyer').first().waitFor();
    await shot(a, '01-reglage-390');
    await a.click('#partage-close');
    const ligne = a.locator('#quiz-list .builtin[data-id="' + main + '"]');
    ok(await ligne.locator('.partage-envoyer').isEnabled() && await ligne.locator('.builtin-toggle').isVisible(), 'bouton « Envoyer par SMS » sur la leçon, à côté de « Gérer »');
    const courte = a.locator('#quiz-list .builtin[data-id="' + court + '"]');
    ok(await courte.locator('.partage-envoyer').isDisabled() && /au moins 5 questions à choix sans image \(ici 4\)/.test(await courte.innerText()), 'leçon trop courte : bouton grisé, raison affichée');
    ok(await a.locator('#builtin-list .builtin[data-id="poker-outs"] .partage-envoyer').isDisabled() && await a.locator('#family-list .partage-envoyer').count() === 0, 'poker grisé ; pas de bouton sur les leçons des familles');
    await ligne.scrollIntoViewIfNeeded(); await shot(a, '02-lecons-390');

    // Annuler révoque ; Échap aussi
    const sheet = a.locator('#partage-feuille');
    const ouvrirFeuille = async () => { w.advance(MIN); await ligne.locator('.partage-envoyer').click(); await sheet.getByRole('button', { name: /Annuler/ }).waitFor(); };
    await ouvrirFeuille();
    ok(shares().length === 1, 'le lien est créé à l’ouverture de la feuille');
    await sheet.getByRole('button', { name: 'Annuler' }).click();
    await sheet.waitFor({ state: 'hidden' });
    ok(shares().length === 0 && await ligne.locator('.partage-lien').count() === 0 && await ligne.locator('.partage-envoyer').evaluate(e => e === document.activeElement), 'Annuler coupe le lien et rend le focus au bouton');
    await ouvrirFeuille(); await a.keyboard.press('Escape'); await sheet.waitFor({ state: 'hidden' });
    ok(shares().length === 0, 'Échap : même effet qu’Annuler');

    await ouvrirFeuille();
    await shot(a, '03-feuille-390');
    const sms = decodeURIComponent(await sheet.locator('a[href^="sms:"]').getAttribute('href'));
    const envoi = /^sms:\?&body=Un petit quiz pour toi, sans inscription : (http\S+\/q#([0-9a-f]{32}))$/.exec(sms);
    ok(!!envoi && !sms.includes('Capitales'), '« Ouvrir Messages » : texte exact et lien, sans le titre');
    ok(!(await sheet.innerText()).includes(envoi[2]) && await sheet.evaluate(d => d.scrollWidth <= d.clientWidth), 'le lien entier n’est pas affiché ; pas de débordement');
    // aucun SMS réel : le navigateur de test n'a pas d'application Messages ; seul le geste est simulé
    await sheet.locator('a[href^="sms:"]').evaluate(e => { e.addEventListener('click', ev => ev.preventDefault()); e.click(); });
    ok(/Le lien est prêt/.test(await sheet.innerText()) && !/envoyé\b/i.test((await sheet.innerText()).replace('envoyé un', '')), 'message « Le lien est prêt », jamais « SMS envoyé »');
    await sheet.getByRole('button', { name: 'Copier le lien' }).click();
    await a.waitForFunction(() => /copié/.test(document.querySelector('.partage-etat').textContent));
    ok(await a.evaluate(() => navigator.clipboard.readText()) === sms.replace('sms:?&body=', ''), '« Copier le lien » : même texte');
    await sheet.getByRole('button', { name: 'Terminé' }).click();
    ok(shares().length === 1 && /Lien valable jusqu'au/.test(await ligne.innerText()) && /Le lien est prêt/.test(await ligne.innerText()), 'lien actif affiché avec sa date de fin');
    ok(!(await a.content()).includes(envoi[2]) && !(await a.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]))).includes(envoi[2]), 'le lien ne peut pas être réaffiché : aucune trace dans la page ni sur l’appareil');
    await shot(a, '04-lien-actif-390');
    const lienSms = envoi[1];

    // ---------- destinataire ----------
    const journal = [];
    async function dest(opts = {}) {
      const c = await browser.newContext({ ...tel, ...opts });
      const p = await c.newPage();
      p.on('pageerror', e => errs.push(e.message));
      p.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET|ERR_FAILED|Failed to load/.test(m.text())) errs.push(m.text()); });
      p.on('request', q => journal.push([q.method(), q.url(), q.headers().referer || '']));
      return { c, p };
    }
    const repondre = async (p, bon) => {
      const q = await p.locator('.q').innerText(), b = /Doublon/.test(q) ? 'Juste 7' : juste(q);
      await p.locator('.option').filter(bon ? { hasText: new RegExp('^' + b + '$') } : { hasNotText: b }).first().click();
      await p.locator('.retour.ok, .retour.ko').waitFor();
    };
    const go = p => p.getByRole('button', { name: /C'est parti/ });

    const { c: c1, p: p1 } = await dest();
    await p1.goto(lienSms);
    await go(p1).waitFor();
    ok(await p1.evaluate(() => location.pathname + location.hash) === '/q' && await p1.evaluate(() => history.length) <= 2, 'le jeton quitte l’adresse dès l’ouverture');
    ok(/Capitales fictives/.test(await p1.locator('h1').innerText()) && /7 questions/.test(await p1.locator('#quiz').innerText()), 'accueil : titre et nombre de questions');
    await shot(p1, '05-accueil-390');
    ok(await p1.locator('#infos').isHidden(), '« C’est quoi QUIZy ? » replié');
    await p1.getByRole('button', { name: /C'est quoi QUIZy/ }).click();
    ok(await p1.locator('#infos').isVisible() && await p1.locator('#infos a').getAttribute('href') === '/bienvenue?v=4', 'présentation : lien discret, sans mesure de visite');
    await go(p1).click();
    ok(await p1.locator('.options .correct').count() === 0 && !/SECRET/.test(await p1.content()) && !/SECRET|"correct"/.test(await p1.evaluate(() => sessionStorage.getItem('quizy-partage'))), 'avant la réponse : aucune correction dans la page ni dans la session');
    await shot(p1, '06-question-390');
    await repondre(p1, false);
    ok(/Pas grave\. La bonne réponse : Juste/.test(await p1.locator('.retour').innerText()) && await p1.locator('.option.incorrect').count() === 1 && await p1.locator('.option:enabled').count() === 0, 'erreur : correction affichée, réponse verrouillée');
    await shot(p1, '07-correction-390');

    // A10 : deuxième destinataire, même lien
    const { c: c2, p: p2 } = await dest({ viewport: { width: 320, height: 568 } });
    await p2.goto(lienSms); await go(p2).click();
    for (let k = 0; k < 7; k++) { await repondre(p2, true); await p2.locator('.suite .btn').click(); }
    ok(await p2.locator('.score').innerText() === '7 sur 7' && /1 \/ 7/.test(await p1.locator('.compte').innerText()), 'A10 deux navigateurs : scores et positions indépendants');
    await shot(p2, '08-bilan-320');
    const score = decodeURIComponent(await p2.locator('a[href^="sms:"]').getAttribute('href'));
    ok(score === "sms:?&body=J'ai fait 7 sur 7 au quiz « Capitales fictives »." && !/http|\/q/.test(score), 'score par SMS facultatif : ni nom, ni lien');
    ok(!/inscri|install|sondage/i.test(await p2.locator('#quiz').innerText()), 'fin : ni inscription, ni sondage, ni installation');

    // rechargement : position, correction et score gardés ; la première réponse compte seule
    await p1.reload();
    await p1.getByRole('button', { name: /Continuer/ }).click();
    ok(await p1.locator('.option.incorrect').count() === 1 && /1 \/ 7/.test(await p1.locator('.compte').innerText()), 'rechargement : même question, réponse déjà donnée');
    await p1.locator('.suite .btn').click();
    // réseau coupé pendant une réponse
    await c1.setOffline(true);
    const q2 = await p1.locator('.q').innerText();
    await p1.locator('.option').first().click();
    await p1.getByRole('button', { name: 'Réessayer' }).waitFor();
    const choisi = await p1.locator('.option.choisi').innerText();
    ok(/Pas de connexion\. Ta réponse est gardée/.test(await p1.locator('.retour').innerText()) && await p1.locator('.option:enabled').count() === 0, 'réseau coupé : réponse gardée, avec « Réessayer »');
    await shot(p1, '09-hors-ligne-390');
    await p1.getByRole('button', { name: 'Réessayer' }).click();
    await p1.getByRole('button', { name: 'Réessayer' }).waitFor();
    await c1.setOffline(false);
    await p1.reload();
    await p1.getByRole('button', { name: /Continuer/ }).click();
    await p1.locator('.retour.ok, .retour.ko').waitFor();
    ok(await p1.locator('.q').innerText() === q2 && (await p1.locator('.option.incorrect').count() ? await p1.locator('.option.incorrect').innerText() : await p1.locator('.option.correct').innerText()) === choisi, 'réseau revenu, page rechargée : la réponse choisie est reprise, sans pouvoir en changer');
    // double envoi : deux touches rapides ne comptent qu'une fois
    await p1.locator('.suite .btn').click();
    await p1.locator('.option').evaluateAll(l => { l[0].click(); l[1].click(); l[0].click(); });
    await p1.locator('.retour.ok, .retour.ko').waitFor();
    ok(/3 \/ 7/.test(await p1.locator('.compte').innerText()) && await p1.locator('.suite .btn').count() === 1, 'touches répétées : une seule réponse comptée');
    // réponse lente : passée 15 s, « Réessayer », et la réponse tardive est ignorée
    await p1.locator('.suite .btn').click();
    await p1.clock.install();
    let lache; const attente = new Promise(res => { lache = res; });
    await p1.route('**/api/checkQuizShareAnswer', async rt => { await attente; await rt.continue(); });
    await p1.locator('.option').first().click();
    await p1.clock.runFor(16000);
    ok(await p1.getByRole('button', { name: 'Réessayer' }).isVisible(), 'serveur muet : « Réessayer » après 15 secondes');
    lache(); await p1.waitForTimeout(300);
    ok(await p1.locator('.retour.ok, .retour.ko').count() === 0, 'réponse tardive ignorée : pas de double compte');
    await p1.unroute('**/api/checkQuizShareAnswer');
    await p1.getByRole('button', { name: 'Réessayer' }).click();
    await p1.locator('.retour.ok, .retour.ko').waitFor();
    await p1.locator('.suite .btn').click();
    while (await p1.locator('.q').count()) { await repondre(p1, true); await p1.locator('.suite .btn').click(); }
    const [bons] = (await p1.locator('.score').innerText()).split(' sur ').map(Number);
    ok(bons >= 3 && bons <= 6 && !/Sans faute/.test(await p1.locator('.mot').innerText()), 'score final : la première erreur reste comptée (' + bons + ' sur 7)');
    await p1.reload(); ok(await p1.locator('.score').isVisible(), 'rechargement du bilan : score conservé');
    await p1.getByRole('button', { name: 'Rejouer' }).click();
    ok(/1 \/ 7/.test(await p1.locator('.compte').innerText()) && await p1.locator('.option:enabled').count() >= 2, 'Rejouer relance un tirage');

    // A12 : leçon modifiée en cours de partie
    const complet = w.run('adminData', ADM).quizzes.find(q => q.id === main);
    w.run('saveQuiz', ADM, { ...complet, questions: qcm(12, 'v2-') });
    await p1.locator('.option').first().click();
    await p1.getByRole('button', { name: 'Recommencer' }).waitFor();
    ok(/vient d'être modifié/.test(await p1.locator('#quiz').innerText()), 'A12 leçon modifiée en cours de partie : message clair');
    await p1.getByRole('button', { name: 'Recommencer' }).click();
    await p1.locator('.q').waitFor();
    ok(/v2-/.test(await p1.locator('.q').innerText()) && /1 \/ 10/.test(await p1.locator('.compte').innerText()), 'A12 nouvelle version aussitôt jouable, 10 questions au plus par partie');
    await p2.reload(); await p2.locator('.accueil, h1').first().waitFor(); await go(p2).waitFor();
    ok(/10 questions, tirées au sort parmi 12/.test(await p2.locator('#quiz').innerText()), 'A12 partie devenue obsolète : retour à l’accueil, sans blocage');

    // A11 : élève connecté dans le même navigateur
    const ectx = await browser.newContext(tel); await install(ectx, w, { profils: true });
    const e = await ectx.newPage(); await e.goto(page('Index.html')); await login(e, LEO);
    await e.waitForTimeout(200);
    const local = () => e.evaluate(() => JSON.stringify({ ...localStorage })), avantE = await local();
    const srs = JSON.stringify(Object.entries({ ...w.props }).filter(([k]) => k.startsWith('srs_')));
    const eq = await ectx.newPage(); await eq.goto(lienSms); await go(eq).click();
    await eq.locator('.option').first().click(); await eq.locator('.retour.ok, .retour.ko').waitFor();
    ok(await local() === avantE && await e.locator('#app').isVisible() && srs === JSON.stringify(Object.entries({ ...w.props }).filter(([k]) => k.startsWith('srs_'))), 'A11 élève connecté : session et progression intactes');
    ok((await ectx.cookies()).length === 0 && await eq.evaluate(() => Object.keys(sessionStorage).join()) === 'quizy-partage', 'A11 /q n’écrit que sa propre clé d’onglet, aucun cookie');
    ok((await e.evaluate(() => document.querySelector('#content').innerText)).includes('Capitales fictives'), 'A11 l’élève retrouve ses leçons');
    await ectx.close();

    // coupure pendant une partie, depuis l'espace parents
    await go(p2).click();
    await ligne.getByRole('button', { name: /Couper le lien/ }).click();
    ok(/Couper ce lien \? Il ne marchera plus pour personne/.test(await ligne.innerText()), 'Couper demande une confirmation');
    await shot(a, '10-couper-390');
    await ligne.getByRole('button', { name: 'Garder' }).click();
    ok(shares().length === 1, 'Garder : lien conservé');
    await ligne.getByRole('button', { name: /Couper le lien/ }).click();
    await ligne.getByRole('button', { name: 'Couper', exact: true }).click();
    await a.waitForFunction(() => /Lien coupé/.test(document.querySelector('#quiz-list').textContent));
    ok(!shares().length, 'Couper : lien supprimé');
    await p2.locator('.option').first().click();
    await p2.locator('h1', { hasText: "Ce lien n'est plus disponible" }).waitFor();
    ok(await p2.locator('.option').count() === 0 && await p2.evaluate(() => sessionStorage.length) === 0, 'coupé pendant une partie : refus immédiat, session de l’onglet effacée');
    await shot(p2, '11-indisponible-320');
    for (const h of ['', '#' + 'f'.repeat(32), '#nimporte', '#%22%3E%3Cimg']) { await p2.goto('about:blank'); await p2.goto(base + '/q' + h); await p2.locator('h1', { hasText: "n'est plus disponible" }).waitFor(); }
    ok(true, 'A5 page sans jeton, jeton faux ou mal formé : même écran');

    // contenu affiché en texte
    const piege = w.run('saveQuiz', ADM, { titre: '<img src=x onerror=alert(1)>', questions: qcm(5).map(q => ({ ...q, question: '<b>' + q.question, explication: '<script>window.x=1</script>' })) }).id;
    const lp = create(ADM, 'quiz', piege);
    await p2.goto('about:blank'); await p2.goto(base + '/q#' + lp.token); await go(p2).waitFor();
    ok(await p2.locator('h1').innerText() === '<img src=x onerror=alert(1)>' && await p2.locator('#quiz img').count() === 0, 'contenu affiché en texte, jamais en HTML');
    // hors ligne dès l'ouverture, puis limite de fréquence
    const { c: c3, p: p3 } = await dest();
    await p3.route('**/api/openQuizShare', rt => rt.abort());
    await p3.goto(base + '/q#' + lp.token);
    await p3.getByRole('button', { name: 'Réessayer' }).waitFor();
    ok(/Pas de connexion/.test(await p3.locator('h1').innerText()), 'ouverture sans réseau : « Pas de connexion »');
    await p3.unroute('**/api/openQuizShare');
    w.advance(MIN); while (open(lp.token).ok);
    await p3.getByRole('button', { name: 'Réessayer' }).click();
    await p3.locator('p', { hasText: 'Trop de demandes' }).waitFor();
    w.advance(MIN);
    await p3.getByRole('button', { name: 'Réessayer' }).click(); await go(p3).waitFor();
    ok(true, 'trop de demandes : message distinct, puis reprise');

    // ---------- A13 : tailles d'écran, cibles, clavier ----------
    const long = w.run('saveQuiz', ADM, { titre: 'Un titre volontairement très long pour vérifier que rien ne déborde sur un petit téléphone, anticonstitutionnellement', questions:
      qcm(5).map((q, i) => ({ ...q, question: 'Énoncé long '.repeat(20) + (i + 1) + ' ?', options: [('Juste ' + (i + 1) + ' ').repeat(12).trim(), 'x'.repeat(140), 'Non'] })) }).id;
    const ll = create(ADM, 'quiz', long);
    for (const width of [320, 390, 1280]) {
      const mobile = width < 700;
      const { c, p } = await dest({ viewport: { width, height: mobile ? 700 : 800 }, hasTouch: mobile, isMobile: mobile });
      const pb = [];
      const mesure = async ou => pb.push(...await p.evaluate(ou => {
        const r = document.documentElement.scrollWidth > innerWidth ? [ou + ' déborde'] : [];
        document.querySelectorAll('button, a').forEach(b => { const x = b.getBoundingClientRect(); if (x.width && (x.height < 44 || x.width < 44 || x.right > innerWidth + 1)) r.push(ou + ' ' + b.textContent + ' ' + x.width + 'x' + x.height); });
        return r;
      }, ou));
      await p.goto(base + '/q#' + ll.token); await go(p).waitFor();
      await p.getByRole('button', { name: /C'est quoi/ }).click(); await mesure('accueil');
      if (!mobile) await shot(p, '12-accueil-1280');
      // clavier seul
      await go(p).focus(); await p.keyboard.press('Enter'); await p.locator('.q').waitFor();
      ok(await p.evaluate(() => document.activeElement.className) === 'q', width + ' px : le focus passe à la question');
      await p.keyboard.press('Tab'); await p.keyboard.press('Enter');
      await p.locator('.retour.ok, .retour.ko').waitFor(); await mesure('question');
      ok(await p.evaluate(() => document.activeElement.closest('.suite') && document.activeElement.getAttribute('aria-describedby') === 'explique'), width + ' px : clavier seul, le focus passe à « Continuer », relié à l’explication');
      if (width !== 390) await shot(p, '13-correction-longue-' + width);
      for (let k = 0; k < 5; k++) { if (k) { await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await p.locator('.retour.ok, .retour.ko').waitFor(); } await p.keyboard.press('Enter'); }
      await p.locator('.score').waitFor(); await mesure('bilan');
      if (!mobile) { await shot(p, '14-bilan-1280'); ok(await p.locator('a[href^="sms:"]').count() === 0, 'ordinateur : pas de bouton SMS inutile'); }
      ok(!pb.length, 'A13 ' + width + ' px : ni débordement, ni cible de moins de 44 px ' + pb.join(' | '));
      ok(await p.evaluate(() => document.querySelectorAll('h1').length === 1 && document.documentElement.lang === 'fr'), width + ' px : un titre principal, langue déclarée');
      await c.close();
    }
    for (const width of [320, 1280]) {
      const mobile = width < 700, c = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: mobile, isMobile: mobile }); await install(c, w);
      const p = await c.newPage(); p.on('pageerror', x => errs.push(x.message));
      await entrer(p, ADM); await p.locator('.partage-envoyer').first().waitFor();
      w.advance(MIN);
      await p.locator('#quiz-list .builtin[data-id="' + long + '"] .partage-envoyer').click();
      const f = p.locator('#partage-feuille'); await f.getByRole('button', { name: 'Annuler' }).waitFor();
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#partage-feuille button, #partage-feuille a')].every(b => b.getBoundingClientRect().height >= 44)), 'A13 espace parents ' + width + ' px : ni débordement, ni petite cible dans la feuille');
      ok(/Copier/.test(await p.evaluate(() => document.activeElement.textContent)) !== mobile, width + ' px : action principale « ' + (mobile ? 'Ouvrir Messages' : 'Copier le lien') + ' »');
      await shot(p, '15-feuille-' + width);
      await f.getByRole('button', { name: 'Annuler' }).click(); await f.waitFor({ state: 'hidden' });
      if (!mobile) {   // déconnexion : rien ne reste
        await p.click('#acct-btn'); await p.click('#lock');
        ok(await p.locator('.partage-envoyer, .partage-lien').count() === 0, 'déconnexion : ni bouton ni lien laissés à l’écran');
        await entrer(p, DUP); await p.waitForTimeout(300);
        ok(await p.locator('.partage-envoyer').count() === 0 && await p.locator('#menu-partage').isHidden(), 'pilote : une famille invitée ne voit rien de nouveau');
      }
      await c.close();
    }

    // ---------- A14 ----------
    const jetons = [envoi[2], lp.token, ll.token];
    ok(journal.length > 50 && journal.every(([, u]) => u.startsWith(base) || u === 'about:blank'), 'A14 aucune requête externe');
    ok(journal.every(([, u, ref]) => !ref && !/Capitales|titre/.test(u)) && journal.filter(([, u]) => /\/api\//.test(u)).every(([m, u]) => m === 'POST' && /\/api\/(openQuizShare|checkQuizShareAnswer)$/.test(u)), 'A14 adresses sans nom, titre ni identifiant ; aucune adresse de provenance');
    ok(journal.every(([, u]) => !jetons.some(t => u.split('#')[0].includes(t))), 'A14 aucun jeton dans une adresse reçue par le serveur');
    ok(!/console\.|console\[/.test(fs.readFileSync(CF + 'source/partage.js', 'utf8') + fs.readFileSync(CF + 'static/partage.js', 'utf8') + fs.readFileSync(CF + 'src/core.js', 'utf8')), 'aucune écriture dans un journal');
    ok(!errs.length, 'aucune erreur JavaScript ni refus de la politique de contenu : ' + errs.slice(0, 3).join(' | '));
  } finally { await browser.close(); }
  process.exit(summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
