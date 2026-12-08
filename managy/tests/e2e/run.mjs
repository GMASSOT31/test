// Tests de bout en bout : base D1 locale neuve, Worker local, Chromium. Aucune donnée réelle, aucun accès réseau extérieur.
// Usage : npm run e2e   (construit, migre, démarre wrangler dev sur le port 8799, exécute, arrête)
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), state = join(root, 'tests/e2e/.state'), shots = join(root, 'tests/e2e/shots');
const PORT = 8799, BASE = `http://localhost:${PORT}`, SETUP = 'code-e2e-' + Math.random().toString(36).slice(2), PW = 'motdepasse-' + Math.random().toString(36).slice(2), CODE = '06' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false' }, sh = (c) => execSync(c, { cwd: root, env, stdio: 'pipe' }).toString();

let pass = 0, fail = 0;
const ok = (cond, label) => { if (cond) pass++; else { fail++; console.log('  ✗ ' + label); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), `${label} — attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)}`);
const section = (t) => console.log('• ' + t);

rmSync(state, { recursive: true, force: true }); rmSync(shots, { recursive: true, force: true }); mkdirSync(shots, { recursive: true });
sh('npx vite build'); sh(`npx wrangler d1 migrations apply managy --local --persist-to ${state}`);
const server = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--persist-to', state, '--var', `SETUP_CODE:${SETUP}`, '--var', `MEMBER_CODE:${CODE}`], { cwd: root, env, stdio: 'pipe', detached: true });
const stop = () => { try { process.kill(-server.pid); } catch { /* déjà arrêté */ } };
process.on('exit', stop);
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/api/setup/status')).ok) break; } catch { /* pas encore prêt */ } await new Promise((r) => setTimeout(r, 500)); }

const browser = await pw.chromium.launch();
const phone = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, baseURL: BASE };
const call = async (ctx, method, path, data) => {
  const r = await ctx.request.fetch(BASE + path, { method, data: data ?? (method === 'GET' ? undefined : {}), headers: method === 'GET' ? {} : { 'content-type': 'application/json' } });
  return { status: r.status(), body: await r.json().catch(() => ({})) };
};
/** Touche le terrain de l'observateur en coordonnées normalisées (0..1). */
const tapPitch = async (page, px, py) => {
  const pt = await page.evaluate(([x, y]) => { const s = document.querySelector('[data-testid=pitch]'), p = new DOMPoint(x * 340, y * 525).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, [px, py]);
  await page.touchscreen.tap(pt[0], pt[1]);
};
const shoot = async (page, px, py, outcome) => { await tapPitch(page, px, py); await page.getByRole('button', { name: outcome, exact: true }).click(); };
const synced = (page) => page.getByTestId('sync').filter({ hasText: 'Enregistré' }).waitFor({ timeout: 15000 });
const endPeriod = async (page, label) => { await page.getByRole('button', { name: label }).click(); await page.getByRole('button', { name: 'Confirmer ?' }).click(); };

try {
  // ---------- 1. Installation ----------
  section('Installation et connexion');
  const admin = await browser.newContext(phone), ap = await admin.newPage();
  await ap.goto('/'); await ap.waitForURL('**/installer');
  ok((await call(admin, 'POST', '/api/setup', { code: 'faux', name: 'A', email: 'a@test.fr', password: PW })).status === 403, 'code d’installation faux refusé');
  await ap.getByLabel('Code d’installation').fill(SETUP); await ap.getByLabel('Votre nom').fill('Admin Test'); await ap.getByLabel('Adresse e-mail').fill('admin@test.fr'); await ap.getByLabel(/Mot de passe/).fill(PW);
  await ap.getByRole('button', { name: 'Installer MANAGy' }).click(); await ap.waitForURL('**/admin');
  await ap.getByText('Coachs actifs').waitFor();
  ok((await call(admin, 'POST', '/api/setup', { code: SETUP, name: 'B', email: 'b@test.fr', password: PW })).status === 409, 'seconde installation refusée');
  const anon = await browser.newContext(phone);
  ok((await call(anon, 'GET', '/api/admin/overview')).status === 401, 'administration fermée sans session');
  ok((await call(anon, 'POST', '/api/login', { email: 'admin@test.fr', password: 'mauvais-mot' })).status === 401, 'mauvais mot de passe refusé');
  ok((await anon.request.post(BASE + '/api/login', { headers: { 'content-type': 'text/plain' }, data: '{}' })).status() === 415, 'écriture non JSON refusée');
  ok((await anon.request.post(BASE + '/api/login', { headers: { 'content-type': 'application/json', origin: 'https://ailleurs.example' }, data: '{}' })).status() === 403, 'autre origine refusée');

  // ---------- 2. Parrainage : lien personnel, 5 questions, présentation, inscription ----------
  section('Parcours parrainé : questionnaire, présentation, activation');
  const refs = (await call(admin, 'GET', '/api/referrals')).body;
  ok(/^\/invitation\/[a-f0-9]{40}$/.test(refs.path), 'lien personnel de parrainage');
  const coach = await browser.newContext(phone), cp = await coach.newPage();
  await cp.goto(refs.path);
  eq(await cp.getByTestId('intro-sponsor').innerText(), 'ADMIN VOUS INVITE À REJOINDRE MANAGY.', 'prénom du parrain affiché dès l’introduction');
  ok(!(await cp.getByLabel('Adresse e-mail').count()), 'aucun compte demandé avant la proposition de valeur');
  await cp.getByRole('button', { name: 'C’est parti' }).click();
  await cp.getByRole('progressbar', { name: 'Question 1 sur 5' }).waitFor();
  await cp.getByRole('button', { name: 'Voir mes joueurs progresser.' }).click();           // une réponse = question suivante, sans bouton « suivant »
  await cp.getByRole('button', { name: 'Avoir dominé sans réussir à gagner.' }).click();
  await cp.getByRole('button', { name: 'Question précédente' }).click();                    // retour possible
  ok(await cp.getByRole('button', { name: 'Avoir dominé sans réussir à gagner.', pressed: true }).isVisible(), 'retour en arrière : la réponse est conservée');
  await cp.getByRole('button', { name: 'Ne pas comprendre ce qui a fait la différence.' }).click();
  await cp.getByRole('button', { name: 'Mon expérience et mon ressenti.' }).click();
  await cp.getByRole('button', { name: 'Ma solidité défensive.' }).click();
  await cp.getByRole('button', { name: 'Oui, si l’outil est vraiment simple.' }).click();
  await cp.getByRole('heading', { name: /Votre club est amateur/ }).waitFor();              // la présentation suit directement la 5e réponse
  eq(await cp.locator('main').getAttribute('data-variant'), 'sponsored', 'présentation en version parrainée');
  ok(/parrainé par Admin/.test(await cp.getByTestId('sponsor-badge').innerText()), 'invitation reconnue, parrain nommé');
  ok(/solidité défensive/.test(await cp.getByTestId('perso').innerText()), 'phrases adaptées aux réponses');
  ok(await cp.getByRole('button', { name: 'Activer mon invitation privée' }).first().isVisible() && await cp.getByText('998 € offerts cette année grâce à votre parrainage.').first().isVisible(), 'appel à l’action et avantage du filleul dès le premier écran');
  await cp.screenshot({ path: join(shots, 'landing-hero.png') });
  ok(await cp.getByRole('button', { name: 'Activer mon invitation privée' }).first().evaluate((b) => b.getBoundingClientRect().bottom <= innerHeight), 'bouton principal visible sans défiler');
  eq(await cp.getByTestId('sticky').getAttribute('aria-hidden'), 'true', 'bandeau fixe absent sur le premier écran');
  await cp.getByText('Le coup de sifflet final.', { exact: true }).scrollIntoViewIfNeeded(); await cp.mouse.wheel(0, 500); await cp.waitForTimeout(500);
  eq(await cp.getByTestId('sticky').getAttribute('aria-hidden'), 'false', 'bandeau fixe présent pendant la lecture');
  ok(/0 € cette année/.test(await cp.getByTestId('sticky').innerText()), 'bandeau : 998 € barrés, 0 € cette année');
  await cp.getByTestId('offer').scrollIntoViewIfNeeded(); await cp.getByRole('button', { name: 'Activer mon année offerte' }).scrollIntoViewIfNeeded(); await cp.waitForTimeout(500);
  eq(await cp.getByTestId('sticky').getAttribute('aria-hidden'), 'true', 'bandeau masqué quand un bouton principal est visible');
  ok(/998 €/.test(await cp.getByTestId('price').innerText()) && /0 €/.test(await cp.getByTestId('offer').innerText()), 'offre filleul : 998 € barrés, 0 €');
  eq((await cp.getByTestId('xp-report').innerText()).includes('2,43'), true, 'démonstration calculée par le vrai moteur (2,43 points attendus pour une défaite 0-1)');
  ok(await cp.getByText('Exemple de démonstration').isVisible(), 'données fictives signalées');
  ok(!(await cp.getByTestId('podcast').count()), 'lecteur de podcast invisible tant qu’aucun podcast n’est fourni');
  eq(await cp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'aucun défilement horizontal');
  await cp.getByRole('button', { name: 'Est-ce vraiment gratuit si j’ai été parrainé ?' }).click();
  ok(await cp.getByText('Aucune carte bancaire ne vous est demandée pour commencer.').isVisible(), 'FAQ : accordéon ouvert au toucher');
  eq(await cp.locator('#faq button[aria-controls]').count(), 8, 'FAQ : huit objections principales d’abord');
  await cp.getByRole('button', { name: /Voir toutes les questions/ }).click();
  eq(await cp.locator('#faq button[aria-controls]').count(), 22, 'FAQ : vingt-deux questions, par catégories');
  const img = await cp.evaluate(async () => Promise.all([...document.querySelectorAll('img[src^="/captures/"]')].map(async (i) => { const r = await fetch(i.src); return [r.status, (await r.blob()).size, i.getAttribute('width'), i.alt.length > 10]; })));
  ok(img.length === 7 && img.every(([st, size, w, alt]) => st === 200 && size > 5000 && size < 250000 && w && alt), 'captures réelles : présentes, légères, dimensionnées, décrites');
  for (let y = 0; y < await cp.evaluate(() => document.body.scrollHeight); y += 600) { await cp.evaluate((v) => scrollTo(0, v), y); await cp.waitForTimeout(60); }
  await cp.waitForTimeout(900); await cp.screenshot({ path: join(shots, 'landing-full.png'), fullPage: true });
  const photos = await cp.evaluate(async () => Promise.all([...document.querySelectorAll('img[src^="/photos/"]')].map(async (i) => { const r = await fetch(i.src); return [r.status, (await r.blob()).size, i.naturalWidth, i.alt.length > 10, i.loading]; })));
  ok(photos.length === 8 && photos.every(([st, size, w, alt]) => st === 200 && size > 8000 && size < 250000 && w === 832 && alt) && photos[0][4] === 'eager' && photos.slice(1).every((x) => x[4] === 'lazy'), 'huit visuels : légers, décrits, le premier prioritaire, les autres différés');
  await cp.getByRole('button', { name: 'Activer mon invitation MANAGy' }).click();
  ok(/Parrainé par Admin/.test(await cp.getByTestId('conditions').innerText()) && /première année offerte/.test(await cp.getByTestId('conditions').innerText()) && /Aucune carte bancaire/.test(await cp.getByTestId('conditions').innerText()), 'conditions affichées avant l’activation');
  ok(!(await cp.locator('input[autocomplete^="cc-"], input[name*=card i]').count()) && !(await cp.getByLabel('Code adhérent').count()), 'ni carte bancaire ni code demandé');
  ok((await call(anon, 'POST', '/api/signup', { ref: 'f'.repeat(40), name: 'X', email: 'x@test.fr', password: PW, teamName: 'X' })).status === 400, 'invitation inventée : inscription parrainée refusée');
  await cp.getByLabel('Votre prénom').fill('Coach Un'); await cp.getByLabel('Adresse e-mail').fill('coach1@test.fr'); await cp.getByLabel(/mot de passe/).fill(PW);
  await cp.getByLabel('Nom de votre équipe').fill('ASPTT U14'); await cp.getByRole('button', { name: 'Activer mon accès' }).click();
  await cp.getByTestId('welcome').waitFor();
  ok(await cp.getByText('Votre premier match est prêt à être analysé.').isVisible(), 'accueil : bienvenue, premier match prêt');
  const me1 = (await call(coach, 'GET', '/api/me')).body, team1 = me1.teams[0].id;
  eq([me1.access.state, me1.access.trialCount, me1.access.sponsored, me1.access.sponsor, me1.access.canSponsor], ['trial', 0, true, 'Admin', false], 'expérimentation ouverte, parrainage attribué par le serveur');
  eq(me1.teams[0].modules.territory, true, 'suivi du camp du ballon actif par défaut');
  await call(coach, 'PATCH', '/api/teams/' + team1, { modules: { territory: false } }); // d'abord le mode « tirs seulement », module coupé par le coach
  await cp.reload(); await cp.getByTestId('welcome').waitFor();
  const ex = (await call(coach, 'GET', `/api/teams/${team1}/matches`)).body.matches;
  ok(ex.length === 1 && ex[0].demo === true && ex[0].score.join('-') === '0-1', 'match d’exemple offert, marqué comme tel');

  // ---------- 3. Créer un match et inviter un observateur en quelques gestes ----------
  section('Création d’un match et lien d’observation');
  await cp.getByRole('button', { name: 'Créer mon premier match' }).click();         // geste 1
  await cp.getByLabel('Adversaire').fill('Balma');                                   // saisie
  await cp.getByRole('button', { name: 'Créer le match' }).click();                  // geste 2
  await cp.getByRole('button', { name: 'Inviter un observateur' }).click();          // geste 3
  const link = await cp.getByLabel('Lien d’observation').inputValue();               // lien prêt, « Envoyer le lien » = geste 4
  ok(/\/o\/[a-f0-9]{40}$/.test(link), 'lien d’observation généré en trois gestes');
  ok(await cp.getByRole('button', { name: 'Envoyer le lien' }).isVisible(), 'bouton de partage affiché');
  ok(!(await cp.getByText('Le territoire seulement').isVisible().catch(() => false)), 'module désactivé : aucun choix de mission affiché');
  await cp.getByRole('button', { name: 'Fermer' }).click();
  const matchId = cp.url().split('/').pop(), token = link.split('/').pop();
  ok((await call(coach, 'POST', `/api/matches/${matchId}/observers`, { mission: 'both' })).status === 400, 'mission territoire refusée quand le module est désactivé');

  // ---------- 4. Parent découvrant l'application ----------
  section('Observateur : premier tir sans aide');
  const parent = await browser.newContext(phone), pp = await parent.newPage();
  await pp.goto('/o/' + token);
  await pp.getByRole('button', { name: 'Démarrer le match' }).click();
  await pp.screenshot({ path: join(shots, 'observateur-terrain.png') });
  await tapPitch(pp, 0.5, 0.04);                                  // haut du terrain, dans l'axe : notre équipe, très près
  await pp.getByRole('heading', { name: 'Tir de ASPTT U14' }).waitFor(); await pp.screenshot({ path: join(shots, 'observateur-resultat.png') });
  ok(await pp.getByTestId('zoom').isVisible(), 'vue agrandie ouverte pour préciser l’endroit');
  await pp.getByRole('button', { name: 'Corner' }).click();   // coup de pied arrêté, facultatif
  await pp.getByRole('button', { name: 'But !' }).click();
  eq(await pp.getByTestId('score').innerText(), '1 — 0', 'score après le premier but');
  await synced(pp);
  ok(!(await pp.locator('dialog, [role=alertdialog]').count()), 'aucun dialogue de confirmation pour une saisie ordinaire');
  let det = (await call(coach, 'GET', '/api/matches/' + matchId)).body;
  eq([det.events.shots.length, det.events.shots[0].zone, det.events.shots[0].origin, det.events.shots[0].xg, det.match.status], [1, 'close', 'corner', 0.4, 'live'], 'tir reçu par le serveur');
  const obs = (await call(parent, 'GET', '/api/observe/' + token)).body;
  eq(Object.keys(obs).sort(), ['coefficients', 'events', 'expiresAt', 'match', 'mission', 'serverTime'], 'l’observateur ne reçoit que la rencontre');
  ok((await call(parent, 'GET', `/api/teams/${team1}/home`)).status === 401 && (await call(parent, 'GET', '/api/matches/' + matchId)).status === 401, 'aucun accès aux données de l’équipe');

  // ---------- 5. Mode avion, reconnexion, doublons ----------
  section('Hors connexion : aucune perte, aucun doublon');
  await pp.waitForTimeout(1500); // le service worker met la page en cache
  // Coupure réseau : mode hors ligne du navigateur, et blocage de l'API (les requêtes relayées par le service worker échappent au premier).
  await parent.setOffline(true); await parent.route('**/api/**', (r) => r.abort());
  await shoot(pp, 0.52, 0.12, 'Arrêté par le gardien');   // nous, surface angle favorable
  await shoot(pp, 0.5, 0.75, 'À côté ou au-dessus'); // adversaire, hors surface
  await shoot(pp, 0.25, 0.9, 'Contré par un joueur');    // adversaire, surface angle fermé (x miroir 0,75 ; profondeur 0,1)
  ok(/3 à envoyer/.test(await pp.getByTestId('sync').innerText()), 'trois tirs en attente d’envoi');
  await pp.reload().catch(() => {});
  await pp.getByTestId('score').waitFor({ timeout: 10000 });
  ok(/3 à envoyer/.test(await pp.getByTestId('sync').innerText()), 'saisie conservée après fermeture accidentelle, hors connexion');
  eq((await call(coach, 'GET', '/api/matches/' + matchId)).body.events.shots.length, 1, 'rien n’est parti pendant la coupure');
  await parent.unroute('**/api/**'); await parent.setOffline(false); await pp.evaluate(() => dispatchEvent(new Event('online')));
  await synced(pp);
  det = (await call(coach, 'GET', '/api/matches/' + matchId)).body;
  eq(det.events.shots.length, 4, 'les quatre tirs sont arrivés');
  eq(det.events.shots.map((s) => s.zone).sort(), ['box_good', 'box_tight', 'close', 'outside'], 'zones déduites des coordonnées');
  const replay = det.events.shots.map((s) => ({ id: s.id, type: 'shot', updatedAt: 1, data: s }));
  const again = await call(parent, 'POST', `/api/observe/${token}/events`, { events: [...replay, ...replay] });
  eq(again.body.acked.length, 8, 'renvoi accepté');
  eq((await call(coach, 'GET', '/api/matches/' + matchId)).body.events.shots.length, 4, 'un même événement n’est jamais compté deux fois');

  // ---------- 6. Mi-temps, annulation ----------
  section('Mi-temps : sens d’attaque inversé ; annulation');
  await endPeriod(pp, 'Mi-temps');
  await pp.getByRole('button', { name: 'Démarrer la 2e période' }).click();
  await shoot(pp, 0.5, 0.05, 'Arrêté par le gardien'); // même endroit de l'écran qu'au premier tir : c'est toujours notre équipe
  await synced(pp);
  det = (await call(coach, 'GET', '/api/matches/' + matchId)).body;
  const second = det.events.shots.find((s) => s.period === 2);
  eq([second?.team, second?.zone], ['us', 'close'], 'après la mi-temps, rien ne change de côté à l’écran : notre équipe attaque toujours vers le haut');
  await pp.getByRole('button', { name: 'Annuler le dernier tir' }).click(); await synced(pp);
  eq((await call(coach, 'GET', '/api/matches/' + matchId)).body.events.shots.length, 4, 'annulation immédiate du dernier tir');
  await pp.getByRole('button', { name: 'Mode plein soleil' }).click();
  const sun = await pp.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).color]);
  eq(sun, ['rgb(255, 255, 255)', 'rgb(0, 0, 0)'], 'mode extérieur : noir sur blanc (contraste 21:1)');
  await pp.screenshot({ path: join(shots, 'observateur-soleil.png') });
  await pp.getByRole('button', { name: 'Mode plein soleil' }).click();
  await endPeriod(pp, 'Fin du match');
  await pp.getByText('Merci !').waitFor(); await synced(pp);
  await pp.getByRole('button', { name: /ASPTT U14.*Arrêté/ }).click(); // compléter après le match
  await pp.getByRole('button', { name: 'Montant', exact: true }).click(); await pp.getByRole('button', { name: 'Terminé' }).click(); await synced(pp);

  // ---------- 7. Statistiques et correction ----------
  section('Calcul xG et correction d’un tir');
  det = (await call(coach, 'GET', '/api/matches/' + matchId)).body;
  eq([det.match.status, det.stats.us.goals, det.stats.them.goals], ['finished', 1, 0], 'match terminé, score 1 — 0');
  eq([det.stats.us.xg, det.stats.them.xg], [0.65, 0.15], 'xG conformes aux coefficients (0,40 + 0,25 ; 0,05 + 0,10)');
  ok(det.events.shots.some((s) => s.outcome === 'post'), 'information complétée après le match');
  await cp.goto('/matchs/' + matchId); await cp.getByTestId('match-xg').waitFor();
  eq(await cp.getByTestId('match-xg').innerText(), '0,65 — 0,15', 'score attendu affiché au coach');
  await cp.getByRole('button', { name: /Non cadré · Hors surface/ }).click();
  await cp.getByRole('button', { name: 'But', exact: true }).click(); await cp.getByRole('button', { name: 'Enregistrer' }).click();
  await cp.getByTestId('match-score').filter({ hasText: '1 — 1' }).waitFor();
  ok(true, 'correction : score recalculé');
  const far = det.events.shots.find((s) => s.zone === 'outside');
  await call(coach, 'POST', `/api/matches/${matchId}/events`, { events: [{ id: far.id, type: 'shot', updatedAt: Date.now(), data: { ...far, outcome: 'goal', x: null, y: null, zone: 'penalty', origin: 'penalty' } }] });
  det = (await call(coach, 'GET', '/api/matches/' + matchId)).body;
  eq([det.stats.them.xg, det.stats.them.xgNoPen, det.stats.them.goals], [0.9, 0.1, 1], 'correction : xG recalculés, distinction avec et sans penalty');
  await cp.screenshot({ path: join(shots, 'coach-match.png'), fullPage: true });

  // ---------- 8. Match sans tir, match incomplet ----------
  section('Match sans tir et match incomplet');
  const empty = (await call(coach, 'POST', `/api/teams/${team1}/matches`, { opponent: 'Sans tir' })).body.id;
  await call(coach, 'PATCH', '/api/matches/' + empty, { status: 'finished' });
  const e = (await call(coach, 'GET', '/api/matches/' + empty)).body;
  ok(!/NaN|Infinity/.test(JSON.stringify(e)) && e.stats.us.xgPerShot === null && e.diagnosis.enough === false, 'match sans tir : aucun calcul incohérent, pas de diagnostic');
  await cp.goto('/matchs/' + empty); await cp.getByText('Aucun tir n’a été relevé').waitFor(); ok(true, 'absence de données signalée au coach');
  const home = (await call(coach, 'GET', `/api/teams/${team1}/home`)).body;
  ok(home.diagnosis.enough === true && home.diagnosis.matches === 1, 'le match incomplet est écarté du diagnostic');

  // ---------- 9. Liens révoqués et expirés ----------
  section('Liens révoqués et expirés');
  const o2 = (await call(coach, 'POST', `/api/matches/${matchId}/observers`, { mission: 'shots' })).body;
  ok((await call(anon, 'GET', '/api/observe/' + o2.token)).status === 200, 'nouveau lien valide');
  await call(coach, 'DELETE', '/api/observers/' + o2.id);
  ok((await call(anon, 'GET', '/api/observe/' + o2.token)).status === 410, 'lien révoqué : accès refusé');
  ok((await call(anon, 'POST', `/api/observe/${o2.token}/events`, { events: [] })).status === 410, 'lien révoqué : écriture refusée');
  sh(`npx wrangler d1 execute managy --local --persist-to ${state} --command "UPDATE observer_sessions SET expires_at=1; UPDATE invitations SET expires_at=1 WHERE status='pending'"`);
  ok((await call(anon, 'GET', '/api/observe/' + token)).status === 410, 'lien d’observation expiré : accès refusé');
  const inv2 = await call(coach, 'POST', '/api/invitations', { kind: 'cocoach', teamId: team1 });
  sh(`npx wrangler d1 execute managy --local --persist-to ${state} --command "UPDATE invitations SET expires_at=1 WHERE status='pending'"`);
  ok((await call(anon, 'GET', inv2.body.path.replace('/i/', '/api/invite/'))).status === 410, 'invitation expirée : accès refusé');
  const xp = await anon.newPage(); await xp.goto(inv2.body.path); await xp.getByText('Cette invitation a expiré.').waitFor(); ok(true, 'message clair sur une invitation expirée'); await xp.close();
  ok((await call(anon, 'GET', '/api/observe/' + 'f'.repeat(40))).status === 404, 'lien inconnu refusé');

  // ---------- 10. Co-coach et cloisonnement ----------
  section('Co-coach : mêmes données ; cloisonnement entre équipes');
  const inv3 = await call(coach, 'POST', '/api/invitations', { kind: 'cocoach', teamId: team1 });
  const co = await browser.newContext(phone), cop = await co.newPage();
  await cop.goto(inv3.body.path); await cop.getByRole('heading', { name: 'Rejoindre ASPTT U14' }).waitFor();
  await cop.getByLabel('Votre prénom et nom').fill('Coach Deux'); await cop.getByLabel('Adresse e-mail').fill('coach2@test.fr'); await cop.getByLabel(/Mot de passe/).fill(PW);
  await cop.getByRole('button', { name: 'Rejoindre l’équipe' }).click(); await cop.getByTestId('home').waitFor();
  eq((await call(co, 'GET', '/api/matches/' + matchId)).body.stats, (await call(coach, 'GET', '/api/matches/' + matchId)).body.stats, 'les deux coachs retrouvent les mêmes données');
  ok((await call(co, 'POST', '/api/invitations', { kind: 'cocoach', teamId: team1 })).status === 403, 'un co-coach ne peut pas inviter dans l’équipe');
  const other = await browser.newContext(phone);
  eq((await call(other, 'POST', '/api/signup', { name: 'Coach Trois', email: 'coach3@test.fr', password: PW, teamName: 'Autre club U13', category: 'U13' })).status, 200, 'entraîneur non parrainé inscrit');
  const team3 = (await call(other, 'GET', '/api/me')).body.teams[0].id;
  for (const [m, p] of [['GET', `/api/teams/${team1}/home`], ['GET', `/api/teams/${team1}/matches`], ['GET', `/api/teams/${team1}/analysis`], ['GET', '/api/matches/' + matchId], ['GET', `/api/teams/${team1}/export`],
    ['POST', `/api/teams/${team1}/matches`], ['DELETE', '/api/matches/' + matchId], ['POST', `/api/matches/${matchId}/observers`], ['PATCH', '/api/teams/' + team1], ['GET', `/api/teams/${team1}/trainings`]])
    ok((await call(other, m, p, { opponent: 'x' })).status === 403, `autre coach : ${m} ${p} refusé`);
  ok((await call(admin, 'GET', `/api/teams/${team1}/home`)).status === 403, 'le super-administrateur ne lit pas une équipe dont il n’est pas coach');
  ok((await call(other, 'GET', '/api/admin/overview')).status === 403, 'administration réservée');
  const m3 = (await call(other, 'POST', `/api/teams/${team3}/matches`, { opponent: 'Y' })).body.id, some = det.events.shots[0];
  const steal = await call(other, 'POST', `/api/matches/${m3}/events`, { events: [{ id: some.id, type: 'shot', updatedAt: Date.now() + 1e6, data: some }] });
  eq([steal.body.rejected.length, (await call(coach, 'GET', '/api/matches/' + matchId)).body.events.shots.length], [1, 4], 'un identifiant d’événement ne peut pas être détourné vers un autre match');
  eq((await call(other, 'GET', '/api/matches/' + m3)).body.match.periodMinutes, 30, 'durée préremplie selon la catégorie (U13)');

  // ---------- 11. Modules ----------
  section('Modules désactivés : aucun encombrement');
  ok((await call(coach, 'GET', `/api/teams/${team1}/notes`)).status === 403, 'cahier fermé tant que le module est désactivé');
  await cp.goto('/'); await cp.getByTestId('home').waitFor();
  eq([await cp.locator('[data-testid=home] button').count(), await cp.locator('[data-choice]').allInnerTexts().then((t) => t.map((x) => x.split('\n')[0]))], [3, ['OBSERVER', 'ANALYSER', 'PLANIFIER']], 'accueil : trois choix, rien d’autre');
  ok(!(await cp.getByRole('navigation').count()) && !/xG|Territoire|Priorité/.test(await cp.getByTestId('home').innerText()), 'accueil sans chiffres ni barre de navigation');
  await cp.locator('[data-choice=analyse]').click(); await cp.getByTestId('analyse-hub').waitFor();
  eq(await cp.locator('[data-testid=analyse-hub] [data-choice]').allInnerTexts().then((t) => t.map((x) => x.split('\n')[0])), ['ANALYSE AUTOMATIQUE', 'AFFINÉE PAR LE COACH'], 'Analyser : deux tuiles');
  await cp.locator('[data-choice=auto]').click(); await cp.getByText('Analyse de l’équipe').waitFor();
  eq(await cp.getByRole('navigation').getByRole('button').allInnerTexts(), ['Accueil', 'Observer', 'Analyser', 'Planifier'], 'navigation alignée sur les trois choix');
  await cp.getByRole('navigation').getByRole('button', { name: 'Accueil' }).click(); await cp.locator('[data-choice=plan]').click(); await cp.getByText('Enregistrer une séance').waitFor();
  await cp.goto('/'); await cp.locator('[data-choice=observe]').click(); await cp.getByRole('heading', { name: 'Nouveau match' }).waitFor(); ok(true, 'Observer ouvre directement la création du match');
  await cp.getByRole('button', { name: 'Fermer' }).click();
  await cp.goto('/analyse/auto'); await cp.getByText('Analyse de l’équipe').waitFor();
  ok(!(await cp.getByText('Objectifs de progression').count()), 'pas d’objectifs dans l’analyse');
  await call(admin, 'PUT', '/api/admin/modules', { trainings: false });
  await cp.goto('/seances'); await cp.getByText('n’est pas activé pour cette équipe').waitFor(); ok(true, 'coupure globale par l’administrateur respectée');
  await call(admin, 'PUT', '/api/admin/modules', { trainings: true });
  await cp.goto('/reglages'); await cp.getByRole('switch', { name: /Occupation territoriale/ }).click(); await cp.getByRole('switch', { name: /Cahier du coach/ }).click();
  await cp.getByRole('switch', { name: /Cahier du coach/, checked: true }).waitFor();
  ok((await call(coach, 'GET', `/api/teams/${team1}/notes`)).status === 200, 'cahier ouvert après activation');

  // ---------- 12. Territoire ----------
  section('Occupation territoriale');
  const tm = (await call(coach, 'POST', `/api/teams/${team1}/matches`, { opponent: 'Territoire' })).body.id;
  const tl = (await call(coach, 'POST', `/api/matches/${tm}/observers`, { mission: 'territory' })).body, t0 = Date.now() - 3600_000;
  const ev = (id, type, data) => ({ id: 'evt-terr-' + id, type, updatedAt: 5, data });
  const tr = await call(anon, 'POST', `/api/observe/${tl.token}/events`, { events: [
    ev(1, 'clock', { kind: 'period_start', period: 1, clientTs: t0 }), ev(2, 'territory', { state: 'opp', period: 1, clientTs: t0 }), ev(3, 'territory', { state: 'own', period: 1, clientTs: t0 + 420_000 }),
    ev(4, 'territory', { state: 'pause', period: 1, clientTs: t0 + 600_000 }), ev(5, 'clock', { kind: 'period_end', period: 1, clientTs: t0 + 900_000 }),
    ev(6, 'shot', { team: 'us', x: 0.5, y: 0.05, outcome: 'goal', period: 1, clientTs: t0 + 5 })] });
  eq([tr.body.acked.length, tr.body.rejected], [5, ['evt-terr-6']], 'lien « territoire » : les tirs sont refusés');
  eq((await call(coach, 'GET', '/api/matches/' + tm)).body.stats.territory, { own: 180, opp: 420, pause: 300, pctOpp: 0.7 }, '70 % du temps renseigné dans le camp adverse ; l’arrêt n’est attribué à personne');
const tpage = await parent.newPage(); await tpage.goto('/o/' + tl.token); await tpage.getByRole('button', { name: 'Démarrer la 2e période' }).click();
  await tapPitch(tpage, 0.5, 0.2); await tpage.locator('[data-half=opp][data-lit="1"]').waitFor();
  await tpage.waitForTimeout(600); await tapPitch(tpage, 0.5, 0.2); await tpage.waitForTimeout(300);
  ok(!(await tpage.getByTestId('shot-sheet').count()) && !(await tpage.getByRole('button', { name: 'Annuler le dernier tir' }).count()), 'lien « camp du ballon seulement » : la moitié s’allume, aucun tir possible');
  await tpage.screenshot({ path: join(shots, 'observateur-territoire.png') }); await tpage.close();

  // ---------- 12 bis. Saisie complète : camp du ballon, vue agrandie, coups de pied arrêtés ----------
  section('Saisie du parent : camp du ballon puis tir');
  const bm = (await call(coach, 'POST', `/api/teams/${team1}/matches`, { opponent: 'Muret' })).body.id;
  await cp.goto('/matchs/' + bm); await cp.getByRole('button', { name: 'Inviter un observateur' }).click();
  const bl = (await cp.getByLabel('Lien d’observation').inputValue()).split('/').pop();
  eq((await call(anon, 'GET', '/api/observe/' + bl)).body.mission, 'both', 'un seul lien, sans choix à faire : tirs et camp du ballon');
  await cp.getByRole('button', { name: 'Fermer' }).click();
  const bp = await parent.newPage(); await bp.goto('/o/' + bl); await bp.getByRole('button', { name: 'Démarrer le match' }).click();
  eq(await bp.getByTestId('hint').innerText(), 'Où est le ballon ? Touchez son camp.', 'au coup d’envoi : une seule consigne');
  await tapPitch(bp, 0.5, 0.25); await bp.locator('[data-half=opp][data-lit="1"]').waitFor();
  ok(!(await bp.getByTestId('shot-sheet').count()) && !(await bp.getByTestId('hint').count()), 'premier toucher : le camp s’allume, sans créer de tir');
  await bp.waitForTimeout(600); await tapPitch(bp, 0.6, 0.2);                       // second toucher, dans le camp allumé : un tir
  await bp.getByRole('heading', { name: 'Tir de ASPTT U14' }).waitFor();
  await bp.waitForTimeout(400); // fin de l'ouverture de la fenêtre
  const zb = await bp.getByTestId('zoom').boundingBox();
  await bp.touchscreen.tap(zb.x + zb.width * 0.2, zb.y + zb.height * 0.5);          // précision dans la vue agrandie
  await bp.screenshot({ path: join(shots, 'observateur-zoom.png') });
  await bp.getByRole('button', { name: 'Coup franc' }).click(); await bp.getByRole('button', { name: 'But !' }).click();
  eq(await bp.getByTestId('score').innerText(), '1 — 0', 'tir en haut de l’écran : but pour notre équipe');
  await bp.screenshot({ path: join(shots, 'observateur-camp.png') });
  await tapPitch(bp, 0.5, 0.8); await bp.locator('[data-half=own][data-lit="1"]').waitFor();
  await bp.waitForTimeout(600); await tapPitch(bp, 0.3, 0.7);
  await bp.getByRole('heading', { name: 'Tir de Muret' }).waitFor();
  await bp.getByRole('button', { name: 'Penalty' }).click(); await bp.getByRole('button', { name: 'Arrêté par le gardien' }).click();
  await bp.getByRole('button', { name: 'Arrêt de jeu' }).click();
  eq(await bp.getByTestId('hint').innerText(), 'Jeu arrêté. À la reprise, touchez le camp du ballon.', 'arrêt de jeu : plus aucun camp allumé');
  ok(!(await bp.locator('[data-lit="1"]').count()), 'surbrillance éteinte pendant l’arrêt de jeu');
  await synced(bp);
  const bd = (await call(coach, 'GET', '/api/matches/' + bm)).body, bs = bd.events.shots;
  eq(bs.map((x) => [x.team, x.origin, x.zone, x.outcome]), [['us', 'fk_direct', bs[0].zone, 'goal'], ['them', 'penalty', 'penalty', 'saved']], 'tirs reçus : équipe déduite du camp, coup franc et penalty enregistrés');
  ok(Math.abs(bs[0].x - 0.6) > 0.02 && bs[0].y < 0.5, 'l’endroit précisé dans la vue agrandie est celui retenu');
  eq(bd.events.territory.map((t) => t.state), ['opp', 'own', 'pause'], 'changements de camp et arrêt de jeu enregistrés');
  await endPeriod(bp, 'Mi-temps'); await bp.getByRole('button', { name: 'Démarrer la 2e période' }).click();
  ok(await bp.getByTestId('hint').isVisible() && !(await bp.locator('[data-lit="1"]').count()), 'à la reprise, on redemande le camp du ballon');
  await endPeriod(bp, 'Fin du match'); await bp.getByText('Merci !').waitFor(); await synced(bp);
  ok(!(await bp.getByRole('button', { name: 'Voir l’analyse du match' }).count()), 'parent : aucun accès proposé vers l’espace coach');
  await bp.getByRole('button', { name: 'Fermer', exact: true }).click();
  await Promise.race([bp.waitForEvent('close'), bp.getByText('fermez simplement l’onglet', { exact: false }).waitFor()]).catch(() => {});
  ok(bp.isClosed() || await bp.getByText('fermez simplement l’onglet', { exact: false }).isVisible(), 'parent : bouton « Fermer », avec une consigne si le téléphone refuse');
  if (!bp.isClosed()) await bp.close();
  const sm = (await call(coach, 'POST', `/api/teams/${team1}/matches`, { opponent: 'Seul' })).body.id;
  await cp.goto('/matchs/' + sm); await cp.getByRole('button', { name: 'Saisir moi-même' }).click();
  await cp.getByRole('button', { name: 'Démarrer le match' }).click(); await endPeriod(cp, 'Mi-temps');
  await cp.getByRole('button', { name: 'Démarrer la 2e période' }).click(); await endPeriod(cp, 'Fin du match');
  await cp.getByRole('button', { name: 'Voir l’analyse du match' }).click(); await cp.waitForURL('**/matchs/' + sm); await cp.getByTestId('match-score').waitFor();
  ok(!(await cp.getByRole('button', { name: 'Fermer', exact: true }).count()), 'coach qui saisit seul : retour direct à la rencontre dans son espace');

  // ---------- 13. Changement de modèle xG ----------
  const demo = await call(admin, 'POST', '/api/admin/demo'); // créée avec le modèle initial
  section('Changement de modèle xG : historique préservé');
  ok((await call(admin, 'POST', '/api/admin/models', { coefficients: { penalty: 2, close: 0.4, box_good: 0.25, box_tight: 0.1, outside: 0.05 } })).status === 400, 'coefficient hors bornes refusé');
  eq((await call(admin, 'POST', '/api/admin/models', { coefficients: { penalty: 0.76, close: 0.5, box_good: 0.2, box_tight: 0.08, outside: 0.03 }, note: 'essai' })).body.version, 2, 'version 2 publiée');
  const before = (await call(coach, 'GET', '/api/matches/' + matchId)).body;
  eq([before.stats.us.xg, before.models], [0.65, [1]], 'anciens tirs inchangés et version identifiable');
  const first = before.events.shots.find((s) => s.zone === 'close');
  await call(coach, 'POST', `/api/matches/${matchId}/events`, { events: [{ id: first.id, type: 'shot', updatedAt: Date.now(), data: { ...first, outcome: 'saved' } }] });
  eq((await call(coach, 'GET', '/api/matches/' + matchId)).body.events.shots.find((s) => s.id === first.id).xg, 0.4, 'corriger le résultat ne change pas silencieusement le xG');
  await call(coach, 'POST', `/api/matches/${matchId}/events`, { events: [{ id: 'evt-nouveau-tir', type: 'shot', updatedAt: Date.now(), data: { team: 'us', x: 0.5, y: 0.04, outcome: 'goal', period: 2, clientTs: Date.now() } }] });
  const after = (await call(coach, 'GET', '/api/matches/' + matchId)).body;
  eq([after.events.shots.find((s) => s.id === 'evt-nouveau-tir').xg, after.models.sort()], [0.5, [1, 2]], 'nouveau tir calculé avec la version 2');

  // ---------- 14. Séances, axes, cahier ----------
  section('Séances, axes de travail et cahier');
  await cp.goto('/analyse/auto'); await cp.getByText('Analyse de l’équipe').waitFor();
  await cp.getByRole('button', { name: 'Pourquoi cette recommandation ?' }).click();
  ok(await cp.getByText('à ne pas surinterpréter').isVisible() || await cp.getByText(/rencontres analysées/).isVisible(), 'explication et solidité du diagnostic affichées');
  if (await cp.getByRole('button', { name: 'Retenir cet axe' }).count()) await cp.getByRole('button', { name: 'Retenir cet axe' }).click();
  await cp.goto('/seances'); await cp.getByRole('button', { name: 'Enregistrer une séance' }).click();
  await cp.getByRole('button', { name: 'Finition devant le but' }).click(); await cp.getByRole('button', { name: 'Enregistrer la séance' }).click();
  await cp.getByText('Historique des séances').waitFor(); await cp.getByText('Boucle de progression').waitFor();
  ok(true, 'séance enregistrée avec la date et un axe seulement');
  await cp.getByRole('tab', { name: 'Cahier du coach' }).click(); await cp.getByLabel('Note', { exact: true }).fill('Personne au deuxième poteau.'); await cp.getByRole('button', { name: 'Ajouter la note' }).click();
  await cp.getByText('Personne au deuxième poteau.').waitFor();
  eq((await call(co, 'GET', `/api/teams/${team1}/notes`)).body.notes.length, 1, 'note visible par le co-coach');
  ok((await call(other, 'GET', `/api/teams/${team1}/notes`)).status === 403, 'note invisible hors de l’équipe');

  // ---------- 14 ter. Appréciation du coach par poste, ateliers ciblés ----------
  section('Analyse affinée par le coach : postes, questions fermées, ateliers');
  eq((await call(coach, 'GET', `/api/teams/${team1}/trainings`)).body.reviewedMatches, 0, 'aucune appréciation au départ');
  await cp.goto('/seances'); await cp.getByText('Ajoutez votre regard sur un match').waitFor();
  await cp.goto('/analyse'); await cp.locator('[data-choice=coach]').click(); await cp.getByTestId('reviews').waitFor();
  ok(!(await cp.getByText('Adversaire (exemple)').count()) && await cp.getByText('À compléter').first().isVisible(), 'liste des rencontres terminées, sans le match d’exemple');
  await cp.getByRole('button', { name: /Balma/ }).click(); await cp.getByTestId('review-positions').waitFor();
  ok(await cp.getByRole('button', { name: 'Continuer' }).isDisabled(), 'aucun poste coché : on ne peut pas continuer');
  await cp.getByRole('button', { name: 'Gardien' }).click(); await cp.getByRole('button', { name: 'Attaquants' }).click();
  await cp.screenshot({ path: join(shots, 'coach-postes.png') });
  await cp.getByRole('button', { name: 'Continuer' }).click();
  await cp.getByRole('heading', { name: 'Gardien' }).waitFor(); ok(await cp.getByText('Poste 1 sur 2').isVisible(), 'seuls les postes cochés sont parcourus');
  await cp.getByRole('button', { name: 'Relance trop souvent dans l’axe' }).click(); await cp.getByRole('button', { name: 'Décisif sur sa ligne' }).click();
  await cp.screenshot({ path: join(shots, 'coach-questions.png') });
  await cp.getByRole('button', { name: 'Poste suivant' }).click(); await cp.getByRole('heading', { name: 'Attaquants' }).waitFor();
  await cp.getByRole('button', { name: 'Manquent les occasions franches' }).click(); await cp.getByRole('button', { name: 'Peu d’appels en profondeur' }).click();
  await cp.getByRole('button', { name: 'Valider mon appréciation' }).click(); await cp.getByTestId('review-done').waitFor();
  ok(await cp.getByText('3 ateliers ciblés vous attendent dans « Planifier ».').isVisible(), 'validation : trois ateliers annoncés');
  eq((await call(coach, 'GET', '/api/matches/' + matchId)).body.match.review, { gk: ['gk_relance_axe', 'gk_arrets'], att: ['att_finition', 'att_appels'] }, 'appréciation enregistrée par poste');
  await cp.getByRole('button', { name: 'Voir mes ateliers par poste' }).click(); await cp.getByTestId('position-plan').waitFor();
  const plan = await cp.getByTestId('position-plan').innerText();
  ok(/Relancer sur les côtés/.test(plan) && /Face-à-face et reprises/.test(plan) && /Appels dans le dos/.test(plan) && /Points d’appui : Décisif sur sa ligne/.test(plan), 'Planifier : un atelier par point à travailler, et les points d’appui');
  await cp.screenshot({ path: join(shots, 'coach-ateliers-postes.png'), fullPage: true });
  await call(coach, 'PATCH', '/api/matches/' + matchId, { review: { gk: ['gk_relance_axe', 'att_finition', 'invente'], zz: ['x'] } });
  eq((await call(coach, 'GET', '/api/matches/' + matchId)).body.match.review, { gk: ['gk_relance_axe'] }, 'réponses hors questionnaire refusées, appréciation modifiable');
  ok((await call(other, 'PATCH', '/api/matches/' + matchId, { review: { gk: [] } })).status === 403, 'appréciation réservée aux coachs de l’équipe');
  eq((await call(co, 'GET', `/api/teams/${team1}/trainings`)).body.positions.map((x) => x.pos), ['gk'], 'le co-coach retrouve les mêmes ateliers par poste');

  // ---------- 14 bis. Expérimentation de 5 matchs, adhésion, parrainage ----------
  section('Expérimentation, adhésion et parrainage');
  const sql = (q) => sh(`npx wrangler d1 execute managy --local --persist-to ${state} --command "${q}"`);
  const access = async (ctx) => (await call(ctx, 'GET', '/api/me')).body.access;
  const play = async (ctx, team, n) => { for (let i = 0; i < n; i++) {
    const id = (await call(ctx, 'POST', `/api/teams/${team}/matches`, { opponent: 'Essai ' + i })).body.id, t = Date.now();
    await call(ctx, 'POST', `/api/matches/${id}/events`, { events: [0, 1, 2, 3].map((k) => ({ id: `essai-${id.slice(0, 8)}-${k}`, type: 'shot', updatedAt: t, data: { team: k % 2 ? 'them' : 'us', x: 0.5, y: 0.1, outcome: 'saved', period: 1, clientTs: t + k } })) });
    await call(ctx, 'PATCH', '/api/matches/' + id, { status: 'finished' });
  } };
  let a1 = await access(coach);
  eq([a1.state, a1.trialCount], ['trial', 1], 'un seul match compté : ni l’exemple, ni le match sans tir, ni le match non terminé, ni les corrections');
  await cp.goto('/'); eq(await cp.getByTestId('trial-counter').innerText().then((t) => /1 match sur 5/.test(t)), true, 'compteur discret : 1 match sur 5');
  await play(coach, team1, 3); a1 = await access(coach);
  eq([a1.state, a1.trialCount, a1.canCreate], ['trial', 4, true], 'quatre matchs : l’expérimentation continue');
  await play(coach, team1, 1); a1 = await access(coach);
  eq([a1.state, a1.trialCount, a1.canCreate], ['trial_done', 5, false], 'le cinquième match clôt l’expérimentation');
  ok((await call(coach, 'POST', `/api/teams/${team1}/matches`, { opponent: 'Sixième' })).status === 402, 'sixième match refusé avant confirmation');
  ok((await call(coach, 'GET', `/api/teams/${team1}/matches`)).status === 200 && (await call(coach, 'GET', `/api/teams/${team1}/export`)).status === 200, 'les données restent consultables et exportables');
  await cp.goto('/'); await cp.getByTestId('review').waitFor();
  ok(/5/.test(await cp.getByTestId('review').innerText()) && await cp.getByText('Vous avez expérimenté la boucle XP.', { exact: false }).isVisible(), 'bilan fondé sur les données réelles');
  await cp.screenshot({ path: join(shots, 'coach-bilan.png'), fullPage: true });
  await cp.getByRole('button', { name: 'Confirmer mon adhésion gratuite' }).click(); await cp.getByTestId('home').waitFor();
  a1 = await access(coach);
  ok(a1.state === 'active' && a1.type === 'sponsored' && a1.canCreate && a1.canSponsor && Math.abs(a1.endsAt - Date.now() - 365 * 86400e3) < 60e3, 'adhésion confirmée gratuitement : un an, sans paiement');
  ok((await call(coach, 'POST', `/api/teams/${team1}/matches`, { opponent: 'Sixième' })).status === 200, 'enregistrement de matchs rétabli');
  const tok1 = (await call(coach, 'GET', '/api/referrals')).body.path.split('/').pop();
  ok((await call(anon, 'GET', '/api/ref/' + tok1)).status === 200, 'adhérent confirmé : il peut parrainer à son tour');
  // Parrain : suivi de ses filleuls, sans aucune donnée sportive
  let fl = (await call(admin, 'GET', '/api/referrals')).body.filleuls;
  eq([fl.length, Object.keys(fl[0]).sort(), fl[0].firstName, fl[0].status, fl[0].renewable], [1, ['endsAt', 'firstName', 'id', 'joinedAt', 'renewable', 'status'], 'Coach', 'active', false], 'le parrain ne voit que prénom, dates et statut');
  ok((await call(admin, 'POST', `/api/sponsorships/${fl[0].id}/renew`)).status === 400, 'reconduction impossible plus de 30 jours avant l’échéance');
  ok((await call(coach, 'POST', `/api/sponsorships/${fl[0].id}/renew`)).status === 404, 'un filleul ne peut pas reconduire son propre parrainage');
  const soon = Date.now() + 10 * 86400e3;
  sql(`UPDATE sponsorships SET ends_at=${soon} WHERE id='${fl[0].id}'; UPDATE memberships SET ends_at=${soon} WHERE type='sponsored'`);
  ok((await access(coach)).expiresSoon === true, 'filleul informé que son accès arrive à échéance');
  await cp.goto('/'); await cp.getByText('Votre accès arrive à échéance', { exact: false }).waitFor();
  await ap.goto('/reglages'); await ap.getByTestId('filleuls').waitFor(); await ap.screenshot({ path: join(shots, 'coach-filleuls.png'), fullPage: true });
  await ap.getByRole('button', { name: 'Reconduire son parrainage' }).click(); await ap.getByText('reconduit pour un an').waitFor();
  a1 = await access(coach);
  ok(a1.renewed === true && Math.abs(a1.endsAt - soon - 365 * 86400e3) < 60e3, 'reconduction gratuite enregistrée : une année de plus');
  await cp.goto('/'); await cp.getByText('Bonne nouvelle !').waitFor(); await cp.getByRole('button', { name: 'Merci' }).click();
  await cp.getByText('Bonne nouvelle !').waitFor({ state: 'detached' }); ok(true, 'le filleul est informé de la reconduction');
  sql(`UPDATE sponsorships SET ends_at=5 WHERE id='${fl[0].id}'; UPDATE memberships SET ends_at=5 WHERE type='sponsored'`);
  a1 = await access(coach);
  eq([a1.state, a1.canCreate, a1.canSponsor], ['expired', false, false], 'parrainage échu : accès suspendu, aucun paiement déclenché');
  ok((await call(coach, 'POST', `/api/teams/${team1}/matches`, { opponent: 'Après' })).status === 402 && (await call(coach, 'GET', '/api/matches/' + matchId)).status === 200, 'après l’échéance : plus de nouveaux matchs, données toujours lisibles');
  ok((await call(anon, 'GET', '/api/ref/' + tok1)).status === 404 && (await call(coach, 'GET', '/api/referrals')).body.path === null, 'un adhérent échu ne parraine plus');
  await call(admin, 'POST', `/api/sponsorships/${fl[0].id}/renew`);
  eq((await access(coach)).state, 'active', 'la reconduction par le parrain rétablit l’accès');
  // Visiteur grand public
  const pub = await browser.newContext({ ...phone, viewport: { width: 360, height: 740 } }), pg = await pub.newPage();
  await pg.goto('/decouvrir'); await pg.getByRole('button', { name: 'Voir directement la présentation' }).click();
  await pg.getByRole('heading', { name: /Votre club est amateur/ }).waitFor();
  eq([await pg.locator('main').getAttribute('data-variant'), await pg.getByTestId('sponsor-badge').count()], ['public', 0], 'sans invitation : offre grand public, aucun faux parrainage');
  ok(await pg.getByRole('button', { name: 'Tester mes 5 premiers matchs' }).first().isVisible() && /998 €/.test(await pg.getByTestId('price').innerText()), 'grand public : essai de 5 matchs et tarif de 998 € affichés');
  eq(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'écran étroit (360 px) : aucun défilement horizontal');
  await pg.goto('/invitation/' + 'e'.repeat(40)); await pg.getByText('Cette invitation n’est pas reconnue.', { exact: false }).waitFor();
  await pg.getByRole('button', { name: 'Voir directement la présentation' }).click(); await pg.getByRole('heading', { name: /Votre club est amateur/ }).waitFor();
  eq(await pg.locator('main').getAttribute('data-variant'), 'public', 'invitation invalide : aucune gratuité');
  await pg.getByRole('button', { name: 'Tester mes 5 premiers matchs' }).first().click();
  ok(/998 € par an/.test(await pg.getByTestId('conditions').innerText()), 'tarif de 998 € affiché avant toute inscription');
  const a3 = await access(other);
  eq([a3.state, a3.sponsored, a3.canSponsor], ['trial', false, false], 'non parrainé : expérimentation, sans année offerte');
  await play(other, team3, 5);
  eq((await access(other)).state, 'trial_done', 'grand public : cinq matchs puis bilan');
  ok((await call(other, 'POST', '/api/membership/confirm')).status === 402, 'pas d’adhésion gratuite sans parrainage');
  const op = await other.newPage(); await op.goto('/'); await op.getByTestId('gate').waitFor();
  ok(await op.getByText('Souhaitez-vous poursuivre votre progression avec MANAGy ?').isVisible() && /998 €/.test(await op.locator('main').innerText()), 'fin d’essai grand public : 998 € affichés, choix explicites');
  await op.screenshot({ path: join(shots, 'coach-fin-essai-public.png'), fullPage: true });
  const link1 = BASE + '/invitation/' + tok1;
  ok((await call(coach, 'POST', '/api/membership/referral', { link: link1 })).status === 400 && (await call(other, 'POST', '/api/membership/referral', { link: 'https://x/invitation/' + 'a'.repeat(40) })).status === 404, 'ni auto-parrainage ni invitation inventée');
  await op.getByRole('button', { name: 'J’ai une invitation d’un adhérent' }).click(); await op.getByLabel('Lien d’invitation').fill(link1); await op.getByRole('button', { name: 'Valider mon parrainage' }).click();
  await op.getByRole('button', { name: 'Confirmer mon adhésion gratuite' }).click(); await op.getByTestId('home').waitFor();
  eq([(await access(other)).state, (await access(other)).type], ['active', 'sponsored'], 'parrainage valide renseigné après coup : année offerte');
  ok((await call(coach, 'POST', '/api/membership/referral', { link: BASE + (await call(other, 'GET', '/api/referrals')).body.path })).status === 400, 'pas de boucle de parrainage');
  const four = await browser.newContext(phone);
  await call(four, 'POST', '/api/signup', { name: 'Coach Quatre', email: 'coach4@test.fr', password: PW, teamName: 'Quatre' });
  await call(four, 'POST', '/api/membership/stop');
  eq([(await access(four)).state, (await access(four)).canCreate], ['stopped', false], 'arrêt de l’expérimentation en un geste');
  await call(four, 'POST', '/api/membership/request');
  let ov2 = (await call(admin, 'GET', '/api/admin/overview')).body, u4 = ov2.users.find((u) => u.email === 'coach4@test.fr');
  ok(!!u4.requested, 'demande d’adhésion transmise à l’administrateur, sans paiement');
  await call(admin, 'PATCH', '/api/admin/users/' + u4.id, { membership: 'paid' });
  eq([(await access(four)).state, (await access(four)).type], ['active', 'paid'], 'adhésion annuelle activée par l’administrateur');
  // Réglages du parrainage et mesure du parcours
  await call(admin, 'PUT', '/api/admin/settings', { referralLimit: 1 });
  ok((await call(anon, 'GET', '/api/ref/' + refs.path.split('/').pop())).status === 404, 'limite de filleuls configurable');
  await call(admin, 'PUT', '/api/admin/settings', { referralLimit: 0, requireCode: true });
  const withCode = { ref: refs.path.split('/').pop(), name: 'Q', email: 'q@test.fr', password: PW, teamName: 'Q' };
  eq([(await call(anon, 'GET', '/api/ref/' + withCode.ref)).body.needCode, (await call(anon, 'POST', '/api/signup', withCode)).status], [true, 403], 'code adhérent exigible en option par l’administrateur');
  await call(admin, 'PUT', '/api/admin/settings', { requireCode: false });
  ov2 = (await call(admin, 'GET', '/api/admin/overview')).body;
  const cnt = (n, v) => ov2.funnel.filter((e) => e.name === n && (!v || e.variant === v)).reduce((x, e) => x + e.n, 0);
  ok(cnt('invitation_opened') >= 1 && cnt('funnel_started', 'sponsored') === 1 && cnt('funnel_completed', 'sponsored') === 1 && cnt('landing_viewed', 'public') >= 1 && cnt('cta_clicked') >= 2 && cnt('faq_opened') >= 1
    && cnt('signup_completed') === 3 && cnt('fifth_match_completed') === 2 && cnt('membership_confirmed') === 2 && cnt('sponsorship_renewed') === 2, 'parcours mesuré de bout en bout');
  ok(!JSON.stringify(ov2.funnel).includes('@') && ov2.answers.some((x) => x.detail === 'priority:defense'), 'mesure anonyme : réponses agrégées, aucun identifiant');
  ok((await call(anon, 'POST', '/api/track', { name: 'evenement_invente' })).status === 400, 'événement inconnu refusé');

  // ---------- 15. Démonstration, analyse, administration ----------
  section('Environnement de démonstration et administration');
  eq([demo.status, demo.body.accounts.length], [200, 2], 'équipe de démonstration avec deux coachs');
  const dc = await browser.newContext(phone), dp = await dc.newPage();
  eq((await call(dc, 'POST', '/api/login', { email: demo.body.accounts[0].email, password: demo.body.accounts[0].password })).status, 200, 'connexion du coach de démonstration');
  await dp.goto('/'); await dp.getByTestId('home').waitFor();
  const dh = (await call(dc, 'GET', `/api/teams/${demo.body.teamId}/home`)).body;
  eq([dh.last.score, dh.last.xg, dh.diagnosis.primary.axis], [[1, 2], [2.65, 0.85], 'finition'], 'accueil de démonstration : 1 — 2, score attendu 2,65 — 0,85, priorité finition');
  await dp.screenshot({ path: join(shots, 'coach-accueil.png'), fullPage: true });
  const da = (await call(dc, 'GET', `/api/teams/${demo.body.teamId}/analysis`)).body;
  ok(da.matches.length === 8 && da.matches.every((m) => m.kind !== 'training'), 'oppositions d’entraînement exclues par défaut');
  eq((await call(dc, 'GET', `/api/teams/${demo.body.teamId}/analysis?scope=training`)).body.matches.length, 1, 'oppositions consultables séparément');
  ok(['emergente', 'persistante'].includes(da.diagnoses.last5.primary.solidity) && da.diagnoses.last.primary.solidity === 'ponctuelle', 'solidité proportionnée : ponctuelle sur un match, tendance sur cinq');
  const pen = da.progress.find((p) => p.axis === 'penetration');
  ok(pen && pen.trend === 'better' && /à confirmer/.test(pen.message), 'boucle de progression : évolution encourageante, sans affirmer de cause');
  await dp.goto('/analyse/auto'); await dp.getByText('Évolution de l’équipe').waitFor(); await dp.locator('.recharts-line').first().waitFor();
  await dp.getByRole('button', { name: 'Voir plus de graphiques' }).click(); await dp.getByText('Origine des occasions').waitFor();
  await dp.screenshot({ path: join(shots, 'coach-analyse.png'), fullPage: true });
  await dp.goto('/seances'); await dp.getByText('Boucle de progression').waitFor(); await dp.screenshot({ path: join(shots, 'coach-seances.png'), fullPage: true });
  const ov = (await call(admin, 'GET', '/api/admin/overview')).body;
  ok(ov.kpis.teams >= 2 && ov.aggregates.every((a) => a.category !== undefined) && ov.kpis.shots < 100, 'la démonstration n’entre pas dans les indicateurs réels');
  await ap.goto('/admin'); await ap.getByText('Coachs actifs').waitFor(); await ap.screenshot({ path: join(shots, 'admin.png'), fullPage: true });
  await ap.getByRole('tab', { name: 'Diagnostic' }).click(); await ap.getByTestId('simulation').waitFor();
  ok(/Beaucoup de tirs/.test(await ap.getByTestId('simulation').innerText()), 'simulation des règles de diagnostic');
  const u3 = ov.users.find((u) => u.email === 'coach3@test.fr');
  await call(admin, 'PATCH', '/api/admin/users/' + u3.id, { status: 'suspended' });
  ok((await call(other, 'GET', `/api/teams/${team3}/home`)).status === 401, 'compte suspendu : session fermée');
  ok((await call(other, 'POST', '/api/login', { email: 'coach3@test.fr', password: PW })).status === 403, 'compte suspendu : connexion refusée');
  ok((await call(coach, 'GET', `/api/teams/${team1}/export`)).body.shots.length >= 4, 'export des données de l’équipe');
  for (let i = 0; i < 8; i++) await call(anon, 'POST', '/api/login', { email: 'coach1@test.fr', password: 'faux-' + i });
  ok((await call(anon, 'POST', '/api/login', { email: 'coach1@test.fr', password: PW })).status === 429, 'limitation des tentatives de connexion');
} catch (err) {
  fail++; console.log('  ✗ Exception : ' + (err?.stack ?? err));
} finally {
  await browser.close(); stop();
}
console.log(`\n${pass} contrôles réussis, ${fail} échec(s).`);
process.exit(fail ? 1 : 0);
