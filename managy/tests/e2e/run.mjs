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
const phone = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, baseURL: BASE };
const call = async (ctx, method, path, data) => {
  const r = await ctx.request.fetch(BASE + path, { method, data: data ?? (method === 'GET' ? undefined : {}), headers: method === 'GET' ? {} : { 'content-type': 'application/json' } });
  return { status: r.status(), body: await r.json().catch(() => ({})) };
};
/** Touche le terrain de l'observateur en coordonnées normalisées (0..1). */
const tapPitch = async (page, px, py) => {
  const pt = await page.evaluate(([x, y]) => { const s = document.querySelector('[data-testid=pitch]'), p = new DOMPoint(x * 340, y * 480).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, [px, py]);
  await page.touchscreen.tap(pt[0], pt[1]);
};
const shoot = async (page, px, py, outcome) => { await tapPitch(page, px, py); await page.getByRole('button', { name: outcome, exact: true }).click(); };
const synced = (page) => page.getByTestId('sync').filter({ hasText: 'Enregistré' }).waitFor({ timeout: 15000 });
const endPeriod = async (page, label) => { await page.getByRole('button', { name: label }).click(); await page.getByRole('button', { name: 'Touchez encore pour confirmer' }).click(); };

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

  // ---------- 2. Cooptation : quiz, landing, activation ----------
  section('Cooptation : quiz, présentation, activation');
  const inv = await call(admin, 'POST', '/api/invitations', { kind: 'coach' });
  ok(inv.status === 200 && inv.body.path.startsWith('/i/'), 'invitation créée');
  const coach = await browser.newContext(phone), cp = await coach.newPage();
  await cp.goto(inv.body.path); await cp.getByText('Question 1 sur 7').waitFor();
  for (const a of ['Jeunes', 'Souvent', 'Oui', 'Ressenti', 'Difficilement', 'Oui', 'Probablement']) await cp.getByRole('button', { name: a, exact: true }).click();
  await cp.getByText('C’est précisément pour cela que MANAGy a été créé.').waitFor();
  ok(await cp.getByText('Vous avez déjà vécu ce match dominé').isVisible(), 'transition personnalisée selon les réponses');
  await cp.getByRole('button', { name: 'Découvrir MANAGy' }).click();
  await cp.getByRole('heading', { name: 'Le score ne raconte pas toujours le match.' }).waitFor();
  await cp.screenshot({ path: join(shots, 'landing.png') });
  ok(/998 €/.test(await cp.getByTestId('price').innerText()) && /non-adhérents/i.test(await cp.getByTestId('price').innerText()), 'tarif non-adhérent affiché sur la landing page');
  await cp.getByRole('button', { name: 'Activer mon invitation' }).scrollIntoViewIfNeeded(); await cp.getByRole('button', { name: 'Activer mon invitation' }).click();
  await cp.getByLabel('Votre prénom et nom').fill('Coach Un'); await cp.getByLabel('Adresse e-mail').fill('coach1@test.fr'); await cp.getByLabel(/Mot de passe/).fill(PW);
  await cp.getByLabel('Nom de votre équipe').fill('ASPTT U14');
  const actPath = inv.body.path.replace('/i/', '/api/invite/') + '/activate', acc = { name: 'X', email: 'x@test.fr', password: PW, teamName: 'X' };
  ok((await call(anon, 'POST', actPath, acc)).status === 403 && (await call(anon, 'POST', actPath, { ...acc, memberCode: '0600000000' })).status === 403, 'inscription refusée sans code adhérent ou avec un code faux');
  await cp.getByLabel('Code adhérent').fill('0000000000'); await cp.getByRole('button', { name: 'Créer mon compte' }).click();
  await cp.getByText('Code adhérent incorrect.').waitFor(); ok(true, 'code adhérent faux : message clair');
  await cp.getByLabel('Code adhérent').fill(CODE.replace(/(..)/g, '$1 ').trim()); // saisi avec des espaces, comme un numéro
  await cp.getByRole('button', { name: 'Créer mon compte' }).click();
  await cp.getByText('Prochaine rencontre').waitFor();
  ok(await cp.getByText('ASPTT U14').first().isVisible(), 'équipe créée et accueil affiché');
  ok((await call(anon, 'GET', inv.body.path.replace('/i/', '/api/invite/'))).status === 410, 'invitation déjà utilisée refusée');
  const me1 = (await call(coach, 'GET', '/api/me')).body, team1 = me1.teams[0].id;
  ok(me1.user.founder === true, 'statut membre fondateur');
  eq(me1.teams[0].modules.territory, false, 'module territoire désactivé par défaut');

  // ---------- 3. Créer un match et inviter un observateur en quelques gestes ----------
  section('Création d’un match et lien d’observation');
  await cp.getByRole('button', { name: 'Enregistrer un match' }).click();            // geste 1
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
  await pp.getByRole('button', { name: /But/ }).first().click();
  eq(await pp.getByTestId('score').innerText(), '1 — 0', 'score après le premier but');
  ok(await pp.getByTestId('origin-bar').isVisible(), 'origine proposée, sans blocage');
  await pp.getByRole('button', { name: 'Corner' }).click();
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
  await shoot(pp, 0.52, 0.12, 'Arrêté');   // nous, surface angle favorable
  await shoot(pp, 0.5, 0.75, 'Non cadré'); // adversaire, hors surface
  await shoot(pp, 0.25, 0.9, 'Contré');    // adversaire, surface angle fermé (x miroir 0,75 ; profondeur 0,1)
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
  await endPeriod(pp, 'Fin de la 1re période');
  await pp.getByRole('button', { name: 'Démarrer la 2e période' }).click();
  await shoot(pp, 0.5, 0.05, 'Arrêté'); // même endroit de l'écran qu'au premier tir : c'est maintenant l'adversaire
  await synced(pp);
  det = (await call(coach, 'GET', '/api/matches/' + matchId)).body;
  const second = det.events.shots.find((s) => s.period === 2);
  eq([second?.team, second?.zone], ['them', 'close'], 'en 2e période, le même but est attaqué par l’adversaire');
  await pp.getByRole('button', { name: 'Annuler le dernier tir' }).click(); await synced(pp);
  eq((await call(coach, 'GET', '/api/matches/' + matchId)).body.events.shots.length, 4, 'annulation immédiate du dernier tir');
  await pp.getByRole('button', { name: 'Mode plein soleil' }).click();
  const sun = await pp.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).color]);
  eq(sun, ['rgb(255, 255, 255)', 'rgb(0, 0, 0)'], 'mode extérieur : noir sur blanc (contraste 21:1)');
  await pp.screenshot({ path: join(shots, 'observateur-soleil.png') });
  await pp.getByRole('button', { name: 'Mode plein soleil' }).click();
  await endPeriod(pp, 'Terminer le match');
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
  await cop.getByLabel('Code adhérent').fill(CODE); await cop.getByLabel('Votre prénom et nom').fill('Coach Deux'); await cop.getByLabel('Adresse e-mail').fill('coach2@test.fr'); await cop.getByLabel(/Mot de passe/).fill(PW);
  await cop.getByRole('button', { name: 'Rejoindre l’équipe' }).click(); await cop.getByText('Dernière rencontre').waitFor();
  eq((await call(co, 'GET', '/api/matches/' + matchId)).body.stats, (await call(coach, 'GET', '/api/matches/' + matchId)).body.stats, 'les deux coachs retrouvent les mêmes données');
  ok((await call(co, 'POST', '/api/invitations', { kind: 'cocoach', teamId: team1 })).status === 403, 'un co-coach ne peut pas inviter dans l’équipe');
  const inv4 = await call(coach, 'POST', '/api/invitations', { kind: 'coach' });
  const other = await browser.newContext(phone);
  eq((await call(other, 'POST', inv4.body.path.replace('/i/', '/api/invite/') + '/activate', { memberCode: CODE, name: 'Coach Trois', email: 'coach3@test.fr', password: PW, teamName: 'Autre club U13', category: 'U13' })).status, 200, 'second entraîneur activé');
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
  await cp.goto('/'); await cp.getByText('Performances').waitFor();
  ok(!(await cp.getByText('Territoire', { exact: true }).count()), 'pas d’indicateur de territoire à l’accueil');
  await cp.goto('/analyse'); await cp.getByText('Analyse de l’équipe').waitFor();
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
  await tpage.getByRole('button', { name: 'Dans le camp adverse' }).click();
  ok(await tpage.getByRole('button', { name: 'Dans le camp adverse', pressed: true }).isVisible() && !(await tpage.getByTestId('pitch').count()), 'écran « territoire seul » : deux grandes zones, pas de terrain');
  await tpage.screenshot({ path: join(shots, 'observateur-territoire.png') }); await tpage.close();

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
  await cp.goto('/analyse'); await cp.getByText('Analyse de l’équipe').waitFor();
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

  // ---------- 15. Démonstration, analyse, administration ----------
  section('Environnement de démonstration et administration');
  eq([demo.status, demo.body.accounts.length], [200, 2], 'équipe de démonstration avec deux coachs');
  const dc = await browser.newContext(phone), dp = await dc.newPage();
  eq((await call(dc, 'POST', '/api/login', { email: demo.body.accounts[0].email, password: demo.body.accounts[0].password })).status, 200, 'connexion du coach de démonstration');
  await dp.goto('/'); await dp.getByText('Priorité d’entraînement').waitFor();
  const dh = (await call(dc, 'GET', `/api/teams/${demo.body.teamId}/home`)).body;
  eq([dh.last.score, dh.last.xg, dh.diagnosis.primary.axis], [[1, 2], [2.65, 0.85], 'finition'], 'accueil de démonstration : 1 — 2, score attendu 2,65 — 0,85, priorité finition');
  await dp.screenshot({ path: join(shots, 'coach-accueil.png'), fullPage: true });
  const da = (await call(dc, 'GET', `/api/teams/${demo.body.teamId}/analysis`)).body;
  ok(da.matches.length === 8 && da.matches.every((m) => m.kind !== 'training'), 'oppositions d’entraînement exclues par défaut');
  eq((await call(dc, 'GET', `/api/teams/${demo.body.teamId}/analysis?scope=training`)).body.matches.length, 1, 'oppositions consultables séparément');
  ok(['emergente', 'persistante'].includes(da.diagnoses.last5.primary.solidity) && da.diagnoses.last.primary.solidity === 'ponctuelle', 'solidité proportionnée : ponctuelle sur un match, tendance sur cinq');
  const pen = da.progress.find((p) => p.axis === 'penetration');
  ok(pen && pen.trend === 'better' && /à confirmer/.test(pen.message), 'boucle de progression : évolution encourageante, sans affirmer de cause');
  await dp.goto('/analyse'); await dp.getByText('Évolution de l’équipe').waitFor(); await dp.locator('.recharts-line').first().waitFor();
  await dp.getByRole('button', { name: 'Voir plus de graphiques' }).click(); await dp.getByText('Origine des occasions').waitFor();
  await dp.screenshot({ path: join(shots, 'coach-analyse.png'), fullPage: true });
  await dp.goto('/seances'); await dp.getByText('Boucle de progression').waitFor(); await dp.screenshot({ path: join(shots, 'coach-seances.png'), fullPage: true });
  const ov = (await call(admin, 'GET', '/api/admin/overview')).body;
  ok(ov.kpis.teams === 2 && ov.aggregates.every((a) => a.category !== undefined) && ov.kpis.shots < 20, 'la démonstration n’entre pas dans les indicateurs réels');
  await ap.goto('/admin'); await ap.getByText('Coachs actifs').waitFor(); await ap.screenshot({ path: join(shots, 'admin.png'), fullPage: true });
  await ap.getByRole('tab', { name: 'Diagnostic' }).click(); await ap.getByTestId('simulation').waitFor();
  ok(/Beaucoup de tirs/.test(await ap.getByTestId('simulation').innerText()), 'simulation des règles de diagnostic');
  const u3 = ov.users.find((u) => u.email === 'coach3@test.fr');
  await call(admin, 'PATCH', '/api/admin/users/' + u3.id, { status: 'suspended' });
  ok((await call(other, 'GET', `/api/teams/${team3}/home`)).status === 401, 'compte suspendu : session fermée');
  ok((await call(other, 'POST', '/api/login', { email: 'coach3@test.fr', password: PW })).status === 403, 'compte suspendu : connexion refusée');
  ok((await call(coach, 'GET', `/api/teams/${team1}/export`)).body.shots.length >= 4, 'export des données de l’équipe');
  const inv5 = (await call(admin, 'POST', '/api/invitations', { kind: 'coach' })).body.path.replace('/i/', '/api/invite/') + '/activate', acc5 = { name: 'Q', email: 'q@test.fr', password: PW, teamName: 'Q' };
  eq((await call(admin, 'PUT', '/api/admin/member-code', { code: '99 88 77 66 55' })).status, 200, 'code adhérent modifié par l’administrateur');
  eq([(await call(anon, 'POST', inv5, { ...acc5, memberCode: CODE })).status, (await call(anon, 'POST', inv5, { ...acc5, memberCode: '9988776655' })).status], [403, 200], 'l’ancien code ne vaut plus, le nouveau ouvre l’inscription');
  ok(!JSON.stringify((await call(admin, 'GET', '/api/admin/overview')).body).includes('9988776655'), 'le code adhérent n’est jamais renvoyé');
  for (let i = 0; i < 8; i++) await call(anon, 'POST', '/api/login', { email: 'coach1@test.fr', password: 'faux-' + i });
  ok((await call(anon, 'POST', '/api/login', { email: 'coach1@test.fr', password: PW })).status === 429, 'limitation des tentatives de connexion');
} catch (err) {
  fail++; console.log('  ✗ Exception : ' + (err?.stack ?? err));
} finally {
  await browser.close(); stop();
}
console.log(`\n${pass} contrôles réussis, ${fail} échec(s).`);
process.exit(fail ? 1 : 0);
