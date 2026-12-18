// cible: cloudflare
// « Fil » (module interne Découvrir) : contrôle serveur, cloisonnement, coupure, navigation, mobile. Données fictives en mémoire.
const { chromium, devices } = require('playwright');
const fs = require('fs');
const { makeWorld, install, login, page, pageFile, CF, LEO, EMMA, ADM, ok, summary } = require('./harness');

(async () => {
  const w = makeWorld();
  w.run('adminData', ADM);
  const leo = w.run('saveStudent', ADM, LEO).id;
  const emma = w.run('saveStudent', ADM, EMMA).id;
  w.run('setBuiltinAssign', ADM, 'byzance-30', [leo]);
  const code = w.run('setInviteCode', ADM, 'new');
  const autre = { pseudo: 'Parent Fictif', password: 'autre-secret' };
  w.run('createFamily', typeof code === 'string' ? code : w.props.INVITE_CODE, { ...autre, famille: 'Famille fictive' });
  const nino = w.run('saveStudent', autre, { classe: 'CM2', pseudo: 'Nino', pin: '5555' }).id;
  const NINO = { classe: 'CM2', pseudo: 'Nino', pin: '5555' };
  w.run('saveQuiz', ADM, { titre: 'Partagée', matiere: 'Test', questions: [{ question: 'Un ?', options: ['1', '2'], correct: 0 }], pour: [] });
  const shared = w.run('adminData', ADM).quizzes[0].id;
  const guest = w.run('createQuizInvitation', ADM, 'quiz', shared, 'Invité test', '');
  const [gid, gsecret] = guest.link.split('.');
  const feedOf = c => w.try('getDiscoverFeed', c.classe, c.pseudo, c.pin);
  const data = c => w.run('getStudentData', c.classe, c.pseudo, c.pin);

  // ---------- coupé par défaut ----------
  ok(!w.props.discover_access, 'aucun réglage enregistré au départ');
  ok(!data(LEO).decouvrir && !data(EMMA).decouvrir, 'par défaut, aucun enfant ne voit l’onglet');
  ok(/fil n’est pas disponible/.test(feedOf(LEO).err || ''), 'par défaut, le catalogue est refusé par le serveur');
  ok(w.run('discoverStatus', LEO.classe, LEO.pseudo, LEO.pin) === false, 'par défaut, l’état renvoyé est « coupé »');
  ok(w.run('getDiscoverSettings', ADM).on === false, 'l’administrateur voit le fil coupé');

  // ---------- qui peut régler ----------
  ok(/administrateur principal/.test(w.try('setDiscoverAccess', autre, true, [nino]).err || ''), 'un parent invité ne peut pas activer le fil');
  ok(/administrateur principal/.test(w.try('getDiscoverSettings', autre).err || ''), 'un parent invité ne lit pas le réglage');
  ok(!('decouvrir' in w.run('adminData', autre)) && !('decouvrir' in w.run('adminData', ADM)), 'adminData ne contient pas le réglage (lu à part par l’administrateur)');
  ok(/incorrect/.test(w.try('setDiscoverAccess', { pseudo: ADM.pseudo, password: 'faux' }, true, [leo]).err || ''), 'mauvais mot de passe refusé');
  ok(/inaccessible/.test(w.try('setDiscoverAccess', ADM, true, [nino]).err || ''), 'un enfant d’une autre famille ne peut pas être ajouté');
  ok(/invalide/.test(w.try('setDiscoverAccess', ADM, 'oui', [leo]).err || ''), 'réglage mal formé refusé');
  ok(/inaccessible/.test(w.try('setDiscoverAccess', ADM, true, [gid]).err || ''), 'un invité ne peut pas être ajouté');

  // ---------- activé pour Léo seulement ----------
  const set = w.run('setDiscoverAccess', ADM, true, [leo]);
  ok(set.on === true && set.eleves.join() === leo, 'l’administrateur active le fil pour Léo');
  ok(data(LEO).decouvrir === true && !data(EMMA).decouvrir, 'Léo voit l’onglet, Emma (non cochée) non');
  const feed = feedOf(LEO).ok;
  ok(feed && feed.cards.length === 7 && /fil n’est pas disponible/.test(feedOf(EMMA).err || ''), 'catalogue servi à Léo, refusé à Emma');
  ok(/fil n’est pas disponible/.test(w.try('getDiscoverFeed', '@invitation', gid, gsecret).err || '') && !w.run('getStudentData', '@invitation', gid, gsecret).decouvrir,
    'invitation quiz : ni onglet ni catalogue');
  ok(/fil n’est pas disponible/.test(feedOf(NINO).err || ''), 'enfant d’une famille invitée : refusé');
  ok(/incorrect/.test(w.try('getDiscoverFeed', LEO.classe, LEO.pseudo, '0000').err || ''), 'mauvais PIN : refusé');
  const txt = JSON.stringify(feed);
  ok(!/youtu|https?:/i.test(txt), 'catalogue sans YouTube ni adresse extérieure');
  ok(['fiche', 'video', 'game', 'quizys'].every(k => feed.cards.some(c => c.kind === k)), 'fiches, vidéo locale, mini-jeux et carte des leçons');
  const js = fs.readFileSync(CF + 'public/decouvrir.js', 'utf8');
  ok(!/youtu|iframe|https?:\/\//i.test(js.replace(/\/\*[\s\S]*?\*\//, '')), 'le script du fil ne contient ni lecteur ni adresse tierce');

  // ---------- route vidéo protégée ----------
  const base = page('Index.html').replace(/\/$/, '');
  const vurl = feed.cards.find(c => c.kind === 'video').media.mp4;
  ok(/^\/decouvrir\/tir-courbe\.mp4\?j=[0-9a-f]{32}$/.test(vurl), 'adresse vidéo locale avec jeton');
  let r = await fetch(base + vurl);
  const full = Buffer.from(await r.arrayBuffer());
  ok(r.status === 200 && r.headers.get('content-type') === 'video/mp4' && full.equals(fs.readFileSync(CF + 'decouvrir/tir-courbe.mp4')), 'vidéo servie à Léo (octets identiques)');
  ok(/no-store/.test(r.headers.get('cache-control')) && r.headers.get('accept-ranges') === 'bytes', 'pas de cache, requêtes partielles annoncées');
  r = await fetch(base + vurl, { headers: { range: 'bytes=0-1' } });
  ok(r.status === 206 && r.headers.get('content-range') === `bytes 0-1/${full.length}` && (await r.arrayBuffer()).byteLength === 2, 'requête partielle (Safari) : 206');
  r = await fetch(base + vurl, { headers: { range: 'bytes=999999999-' } });
  ok(r.status === 416, 'plage impossible : 416');
  ok((await fetch(base + '/decouvrir/tir-courbe.mp4')).status === 403, 'anonyme sans jeton : 403');
  ok((await fetch(base + '/decouvrir/tir-courbe.mp4?j=' + 'a'.repeat(32))).status === 403, 'jeton inventé : 403');
  ok((await fetch(base + '/decouvrir/inconnu.mp4?j=' + vurl.slice(-32))).status === 404, 'fichier inconnu : 404');
  for (const f of ['/tir-courbe.mp4', '/tir-courbe.webm', '/tir-courbe-poster.jpg', '/decouvrir/tir-courbe.webm'])
    ok((await fetch(base + f)).status !== 200, `pas d’accès public à ${f}`);
  ok(!fs.existsSync(CF + 'public/tir-courbe.mp4'), 'la vidéo n’est pas dans les fichiers publics');

  // ---------- coupure : tout est refusé aussitôt ----------
  w.run('setDiscoverAccess', ADM, false, [leo]);
  ok((await fetch(base + vurl)).status === 403, 'fil coupé : l’ancien jeton est refusé');
  ok(!data(LEO).decouvrir && /fil n’est pas disponible/.test(feedOf(LEO).err || ''), 'fil coupé : onglet et catalogue refusés');
  ok(w.run('setDiscoverAccess', ADM, true, [leo]).on, 'réactivé (choix des enfants conservé)');
  w.run('setDiscoverAccess', ADM, true, []);
  ok((await fetch(base + vurl)).status === 403, 'Léo décoché : l’ancien jeton est refusé');
  w.run('setDiscoverAccess', ADM, true, [leo]);

  // ---------- suppression d’un enfant : l’accès ne se transmet pas ----------
  const tmp = w.run('saveStudent', ADM, { classe: '5B', pseudo: 'Temp', pin: '7777' }).id;
  w.run('setDiscoverAccess', ADM, true, [leo, tmp]);
  w.run('deleteStudent', ADM, tmp);
  ok(!JSON.parse(w.props.discover_access).eleves.includes(tmp), 'enfant supprimé retiré du fil');
  ok('discover_access' in w.run('backupData', ADM).proprietes, 'réglage inclus dans la sauvegarde');

  // ---------- navigateur ----------
  const browser = await chromium.launch();
  try {
    const iphone = { ...devices['iPhone SE'] };
    delete iphone.defaultBrowserType;
    const ctx = await browser.newContext(iphone);
    await install(ctx, w);
    const p = await ctx.newPage();
    const errors = [], foreign = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', rq => { if (!rq.url().startsWith(base)) foreign.push(rq.url()); });

    // anonyme : lien direct, rien du fil
    await p.goto(page('Index.html') + '#decouvrir');
    await p.waitForSelector('#login-form');
    ok(await p.locator('#tab-decouvrir').isHidden() && await p.locator('.qd').count() === 0, 'anonyme : pas de fil, écran de connexion');

    // Emma (non autorisée) avec lien direct → Mes leçons + message
    await p.goto(page('Index.html') + '#decouvrir');
    await login(p, EMMA);
    ok(await p.locator('#tab-decouvrir').isHidden(), 'Emma : onglet Fil absent');
    ok(await p.locator('#tab-quiz[aria-selected=true]').count() === 1 && /Le fil n’est pas disponible/.test(await p.locator('#content').innerText()), 'Emma : lien direct → Mes leçons avec message');
    ok(await p.evaluate(() => location.hash) === '', 'lien direct effacé');
    await p.evaluate(() => { document.getElementById('tab-decouvrir').hidden = false; document.getElementById('tab-decouvrir').click(); });
    await p.waitForTimeout(300);
    ok(await p.locator('.qd').count() === 0 && await p.locator('#tab-quiz[aria-selected=true]').count() === 1, 'Emma : onglet forcé dans la page → rien, retour aux leçons');
    await p.evaluate(() => { localStorage.setItem('decouvrir', 'on'); });
    await p.click('#logout');

    // Léo autorisé
    await p.goto(page('Index.html'));
    await login(p, LEO);
    const tab = p.locator('#tab-decouvrir');
    ok(await tab.isVisible() && (await tab.innerText()).trim().endsWith('Fil'), 'Léo : onglet visible, nommé « Fil »');
    ok(!/Découvrir|Scroll/.test(await p.locator('#app').innerText()), 'aucun libellé visible « Découvrir » ou « Scroll »');
    const tops = await p.locator('.sidebar .tab:not([hidden])').evaluateAll(l => l.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.top), r.right <= innerWidth + 1]; }));
    ok(tops.length === 5 && new Set(tops.map(t => t[0])).size === 1 && tops.every(t => t[1]), '320 px : 5 boutons (dont Fil) sur une ligne, dans l’écran');
    await tab.click();
    await p.waitForSelector('.qd-card[data-kind]');
    ok(await p.evaluate(() => location.hash) === '#decouvrir', 'adresse #decouvrir pendant le fil');
    const box = await p.locator('.qd').boundingBox(), bar = await p.locator('.sidebar').boundingBox();
    ok(box.y + box.height <= bar.y + 1 && box.height > 400, 'le fil occupe l’écran au-dessus de la barre d’onglets');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas de débordement horizontal');
    ok(await p.locator('.qd-card').first().getAttribute('data-kind') === 'fiche', '1re carte : fiche originale');

    // geste tactile vers la carte suivante (vidéo)
    const feedBox = await p.locator('.qd-feed').boundingBox();
    const cdp = await ctx.newCDPSession(p);
    async function swipeUp() {
      const x = feedBox.x + feedBox.width / 2, y0 = feedBox.y + feedBox.height * 0.8, y1 = feedBox.y + feedBox.height * 0.2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
      for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + (y1 - y0) * i / 12 }] }); await p.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.waitForTimeout(700);
    }
    await swipeUp();
    const cur = () => p.evaluate(() => { const l = document.querySelector('.qd-feed'); return Math.round(l.scrollTop / l.clientHeight); });
    ok(await cur() === 1, 'balayage tactile : carte suivante');
    ok(await p.locator('.qd-card').nth(1).getAttribute('data-kind') === 'video', '2e carte : vidéo locale');
    await p.locator('.qd-card').nth(1).locator('.qd-pill', { hasText: 'Regarder' }).tap();
    await p.waitForFunction(() => { const v = document.querySelector('.qd-video'); return v && !v.paused && v.currentTime > 0.2; }, null, { timeout: 8000 });
    ok(true, 'la vidéo locale joue (Chromium)');
    await p.click('.qd-arrow[aria-label="Carte suivante"]');
    await p.waitForTimeout(500);
    ok(await p.evaluate(() => document.querySelector('.qd-video').paused), 'carte suivante : vidéo arrêtée');
    ok(await p.locator('.qd-card').nth(2).getAttribute('data-kind') === 'game', '3e carte : mini-jeu');
    const game = p.locator('.qd-card').nth(2);
    const cv = await game.locator('canvas').boundingBox();
    await p.touchscreen.tap(cv.x + cv.width * 0.39, cv.y + cv.height * 0.15);
    await game.locator('.qd-pill', { hasText: 'Tirer' }).tap();
    await p.waitForFunction(() => /Dans le mille|Pas loin|Raté/.test(document.querySelectorAll('.qd-card')[2].querySelector('.qd-gstatus').textContent), null, { timeout: 5000 });
    ok(true, 'mini-jeu : viseur au doigt et tir jugé');

    // mini-quiz d'une fiche : rien n'est envoyé au serveur
    await p.click('.qd-arrow[aria-label="Carte précédente"]'); await p.click('.qd-arrow[aria-label="Carte précédente"]');
    await p.waitForTimeout(500);
    const calls = [];
    p.on('request', rq => { if (rq.url().includes('/api/')) calls.push(rq.url()); });
    await p.locator('.qd-card').first().locator('.qd-pill', { hasText: 'Mini-quiz' }).click();
    await p.locator('.qd-card').first().locator('.qd-choice').nth(1).click();
    ok(/Bien vu/.test(await p.locator('.qd-card').first().locator('.qd-feedback').innerText()) && calls.length === 0, 'mini-quiz corrigé sans appel serveur (aucune collecte)');

    // carte « Tes leçons » → vraie leçon, puis retour au même endroit
    for (let i = 0; i < 3; i++) { await p.click('.qd-arrow[aria-label="Carte suivante"]'); await p.waitForTimeout(350); }
    const qz = p.locator('.qd-card[data-kind=quizys]');
    ok(/Byzance/i.test(await qz.innerText()), 'carte « Tes leçons » : les vraies leçons de Léo');
    const here = await cur();
    await qz.locator('.qd-qz-lesson').first().click();
    await p.waitForSelector('.lesson-head, .setup');
    ok(await p.locator('.qd').count() === 0 && await p.locator('#tab-quiz[aria-selected=true]').count() === 1, 'leçon ouverte depuis le fil, fil démonté');
    await p.goto(page('Index.html') + '#decouvrir');
    await p.waitForTimeout(300);
    ok(await p.locator('.qd').count() === 0 && await p.evaluate(() => location.hash) === '', 'lien #decouvrir pendant une leçon : la leçon n’est pas interrompue');
    await p.locator('.back').first().click();
    await p.goto(page('Index.html') + '#decouvrir');
    await p.waitForSelector('.qd-card[data-kind]');
    ok(await p.locator('#tab-decouvrir[aria-selected=true]').count() === 1, 'lien #decouvrir, appli ouverte : le fil se rouvre');
    await p.reload();
    await p.waitForSelector('.qd-card[data-kind]');
    ok(await p.locator('#tab-decouvrir[aria-selected=true]').count() === 1, 'recharge avec #decouvrir : le fil se rouvre');
    await p.click('#tab-programme');
    await p.click('#tab-decouvrir');
    await p.waitForSelector('.qd-card[data-kind]');

    // revenir sur la carte des leçons puis aller ailleurs et revenir : même carte
    for (let i = 0; i < here; i++) { await p.click('.qd-arrow[aria-label="Carte suivante"]'); await p.waitForTimeout(300); }
    await p.click('#tab-flashcards');
    await p.click('#tab-decouvrir');
    await p.waitForSelector('.qd-card[data-kind]');
    await p.waitForTimeout(500);
    ok(await cur() === here, 'autre onglet puis Fil : même carte qu’avant');

    // coupure pendant la lecture : vidéo arrêtée, retour à Mes leçons
    for (let i = 0; i < 10 && await p.locator('.qd-card').nth(await cur()).getAttribute('data-kind') !== 'video'; i++) { await p.click('.qd-arrow[aria-label="Carte précédente"]'); await p.waitForTimeout(600); }
    await p.locator('.qd-card[data-kind=video] .qd-pill', { hasText: 'Regarder' }).click();
    await p.waitForFunction(() => { const v = document.querySelector('.qd-video'); return v && !v.paused; }, null, { timeout: 8000 });
    await p.evaluate(() => { window.__vid = document.querySelector('.qd-video'); });
    w.run('setDiscoverAccess', ADM, false, [leo]);
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // retour sur l’appli (sinon : vérification toutes les 20 s)
    await p.waitForSelector('#fil-coupe', { timeout: 5000 });
    ok(await p.evaluate(() => window.__vid.paused && !window.__vid.isConnected), 'coupure : la vidéo s’arrête et disparaît');
    ok(await p.locator('#tab-decouvrir').isHidden() && await p.locator('#tab-quiz[aria-selected=true]').count() === 1 && await p.locator('.qd').count() === 0, 'coupure : onglet masqué, retour à Mes leçons');
    ok(/Byzance/i.test(await p.locator('#content').innerText()), 'leçons toujours accessibles');

    // coupure détectée par la vérification périodique (horloge accélérée)
    w.run('setDiscoverAccess', ADM, true, [leo]);
    await p.clock.install();
    await p.reload();
    await p.waitForSelector('#app:not([hidden])');
    await p.click('#tab-decouvrir');
    await p.waitForSelector('.qd-card[data-kind]');
    w.run('setDiscoverAccess', ADM, false, [leo]);
    await p.clock.runFor(21000);
    await p.waitForSelector('#fil-coupe', { timeout: 5000 });
    ok(await p.locator('.qd').count() === 0, 'vérification toutes les 20 s : fil coupé sans action de l’enfant');

    // seule exception : la police du site QUIZy (thème existant, chargée sur toutes les pages avant ce chantier)
    const other = foreign.filter(u => !/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u));
    ok(other.length === 0, 'aucune requête vers un autre site que la police existante du site : ' + other.slice(0, 3).join(' '));
    ok(errors.length === 0, 'aucune erreur JavaScript : ' + errors.join(' | '));
    await ctx.close();

    // invitation : jamais d'onglet
    const g = await browser.newContext(iphone);
    await install(g, w);
    const gp = await g.newPage();
    await gp.goto(page('Index.html') + '#quiz=' + guest.link);
    await gp.waitForSelector('#app:not([hidden])');
    ok(await gp.locator('#tab-decouvrir').isHidden(), 'lien invité : pas d’onglet Fil');
    await g.close();

    // iPhone 15 Pro Max : fil réactivé, mise en page
    w.run('setDiscoverAccess', ADM, true, [leo]);
    const big = { ...devices['iPhone 15 Pro Max'] }; delete big.defaultBrowserType;
    const c2 = await browser.newContext(big);
    await install(c2, w);
    const p2 = await c2.newPage();
    await p2.goto(page('Index.html'));
    await login(p2, LEO);
    await p2.click('#tab-decouvrir');
    await p2.waitForSelector('.qd-card[data-kind]');
    const s = await p2.locator('.qd-stage').first().boundingBox();
    ok(s.height >= 200 && await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'iPhone 15 Pro Max : visuel ≥ 200 px, sans débordement');
    if (process.env.QUIZY_FIL_SCREENSHOT) await p2.screenshot({ path: process.env.QUIZY_FIL_SCREENSHOT });
    await c2.close();

    // espace parents : interrupteur
    const a = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await install(a, w);
    const ap = await a.newPage();
    const aerr = []; ap.on('pageerror', e => aerr.push(e.message));
    await ap.goto(page('admin.html'));
    await ap.fill('#admin-pseudo', ADM.pseudo); await ap.fill('#password', ADM.password); await ap.click('#unlock');
    await ap.waitForSelector('#admin-area:not([hidden])');
    await ap.click('#acct-btn');
    ok(await ap.locator('#menu-fil').isVisible() && (await ap.locator('#menu-fil').innerText()).includes('Fil'), 'administrateur : menu 👤 → ✨ Fil');
    await ap.click('#menu-fil');
    await ap.waitForFunction(() => !document.getElementById('fil-switch').disabled);
    const sw = ap.getByRole('switch', { name: 'Activer le fil' });
    ok(await sw.getAttribute('aria-checked') === 'true' && await ap.locator('.fil-kid-box[value="' + leo + '"]').isChecked(), 'état actuel affiché (activé, Léo coché)');
    await sw.click();
    await ap.waitForFunction(() => /coupé/.test(document.getElementById('fil-status').textContent));
    ok(JSON.parse(w.props.discover_access).on === false, 'interrupteur : coupé côté serveur');
    await ap.locator('.fil-kid-box[value="' + emma + '"]').check();
    await ap.waitForFunction(() => /Enregistr/.test(document.getElementById('fil-status').textContent) === false);
    await sw.click();
    await ap.waitForFunction(() => /activé pour 2/.test(document.getElementById('fil-status').textContent));
    ok(JSON.parse(w.props.discover_access).on === true && JSON.parse(w.props.discover_access).eleves.includes(emma), 'cocher Emma puis activer : enregistré côté serveur');
    if (process.env.QUIZY_FIL_ADMIN_SCREENSHOT) await ap.screenshot({ path: process.env.QUIZY_FIL_ADMIN_SCREENSHOT });
    ok(!(await ap.locator('#fil-panel').innerText()).match(/Découvrir|Scroll/), 'panneau : nom visible « Fil » seulement');
    ok(aerr.length === 0, 'espace parents sans erreur JavaScript : ' + aerr.join(' | '));
    await a.close();

    const b = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await install(b, w);
    const bp = await b.newPage();
    await bp.goto(page('admin.html'));
    await bp.fill('#admin-pseudo', autre.pseudo); await bp.fill('#password', autre.password); await bp.click('#unlock');
    await bp.waitForSelector('#admin-area:not([hidden])');
    await bp.click('#acct-btn');
    ok(await bp.locator('#menu-fil').isHidden(), 'parent invité : pas d’entrée Fil');
    await b.close();
  } finally { await browser.close(); }
  process.exit(summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
