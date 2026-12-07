// Captures réelles de l'application pour la page de présentation (public/captures/*.webp).
// Démarre un Worker local sur une base neuve, crée l'équipe de démonstration, photographie les écrans. Usage : node scripts/captures.mjs
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), state = join(root, 'tests/e2e/.state-captures'), out = join(root, 'public/captures');
const PORT = 8798, BASE = `http://localhost:${PORT}`, SETUP = 'cap-' + Math.random().toString(36).slice(2), PW = 'captures-' + Math.random().toString(36).slice(2);
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false' }, sh = (c) => execSync(c, { cwd: root, env, stdio: 'pipe' }).toString();
rmSync(state, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
sh('npx vite build'); sh(`npx wrangler d1 migrations apply managy --local --persist-to ${state}`);
const server = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--persist-to', state, '--var', `SETUP_CODE:${SETUP}`], { cwd: root, env, stdio: 'pipe', detached: true });
const stop = () => { try { process.kill(-server.pid); } catch { /* arrêté */ } };
process.on('exit', stop);
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/api/setup/status')).ok) break; } catch { /* pas prêt */ } await new Promise((r) => setTimeout(r, 500)); }

const browser = await pw.chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, baseURL: BASE });
const post = async (path, data) => (await ctx.request.post(BASE + path, { data: data ?? {}, headers: { 'content-type': 'application/json' } })).json();
const snap = async (page, name) => {
  const png = join(out, name + '.png');
  await page.waitForTimeout(700); await page.screenshot({ path: png });
  sh(`convert ${png} -resize 780x -quality 80 ${join(out, name + '.webp')}`); unlinkSync(png);
};
try {
  await post('/api/setup', { code: SETUP, name: 'Admin', email: 'admin@captures.test', password: PW });
  const demo = await post('/api/admin/demo'); await post('/api/logout');
  await post('/api/login', { email: demo.accounts[0].email, password: demo.accounts[0].password });
  const page = await ctx.newPage();
  await page.goto('/'); await page.getByText('Priorité d’entraînement').waitFor(); await snap(page, 'managy-dashboard');
  const matches = (await (await ctx.request.get(`${BASE}/api/teams/${demo.teamId}/matches`)).json()).matches;
  const last = matches.find((m) => m.status === 'finished' && m.kind === 'official'), next = matches.find((m) => m.status === 'planned');
  await page.goto('/matchs/' + last.id); await page.getByTestId('match-score').waitFor();
  if (await page.getByRole('button', { name: 'Passer' }).count()) await page.getByRole('button', { name: 'Passer' }).click();
  await page.getByTestId('xp-report').waitFor();
  await page.getByTestId('xp-report').evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 150)); await snap(page, 'managy-xp-analysis');
  await page.getByText('Si ce match était rejoué 100 fois').evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 90)); await snap(page, 'managy-simulation');
  await page.goto('/analyse'); await page.locator('.recharts-line').first().waitFor();
  await page.getByText('Évolution de l’équipe').evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 420)); await snap(page, 'managy-progression');
  await page.getByText('Carte des occasions').evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 110)); await snap(page, 'managy-shotmap');
  // Saisie en direct : quelques tirs sur le match à venir, depuis un lien d'observation
  const link = await post(`/api/matches/${next.id}/observers`, { mission: 'both' });
  await page.goto(link.path); await page.getByRole('button', { name: 'Démarrer le match' }).click();
  const tap = async (x, y, label) => {
    const pt = await page.evaluate(([px, py]) => { const s = document.querySelector('[data-testid=pitch]'), p = new DOMPoint(px * 340, py * 525).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, [x, y]);
    await page.touchscreen.tap(pt[0], pt[1]); await page.getByRole('button', { name: label, exact: true }).click();
  };
  const half = async (y) => { const pt = await page.evaluate((py) => { const s = document.querySelector('[data-testid=pitch]'), p = new DOMPoint(170, py * 525).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, y); await page.touchscreen.tap(pt[0], pt[1]); await page.waitForTimeout(650); };
  await half(0.75); await tap(0.4, 0.82, 'Contré par un joueur'); await half(0.3); await tap(0.46, 0.06, 'Arrêté par le gardien'); await tap(0.6, 0.13, 'À côté ou au-dessus'); await tap(0.52, 0.045, 'But !');
  await snap(page, 'managy-match-input');
  console.log(sh(`ls -la ${out}`));
} finally { await browser.close(); stop(); rmSync(state, { recursive: true, force: true }); }
