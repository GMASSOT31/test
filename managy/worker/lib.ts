import { DEFAULT_COEFFICIENTS, MODULES, categoryOf } from '../shared/catalog';
import { DEFAULT_THRESHOLDS, type MatchInput, type Thresholds } from '../shared/diagnostic';
import { matchStats } from '../shared/stats';
import type { MatchEvents, Shot, XgModel } from '../shared/types';

export interface Env { DB: D1Database; ASSETS: Fetcher; SETUP_CODE?: string; MEMBER_CODE?: string }
export interface User { id: string; email: string; name: string; role: string; status: string; invite_quota: number; founder: number; is_demo: number }

export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const fail = (status: number, message: string): never => { throw new HttpError(status, message); };
export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });

export const now = () => Date.now();
export const uid = () => crypto.randomUUID();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const randomToken = (bytes = 20) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100_000 }, key, 256));
}
export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export const all = async <T = any>(db: D1Database, sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<T>()).results;
export const one = <T = any>(db: D1Database, sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).first<T>();
export const run = (db: D1Database, sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).run();

export const str = (v: unknown, max = 200, min = 0): string => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length < min || s.length > max) fail(400, 'Champ manquant ou trop long.');
  return s;
};
export const oneOf = <T extends string>(v: unknown, list: readonly T[], def?: T): T => {
  if (list.includes(v as T)) return v as T;
  if (def !== undefined) return def;
  return fail(400, 'Valeur non reconnue.');
};
export const parse = (s: string | null | undefined, def: any = null) => { try { return s ? JSON.parse(s) : def; } catch { return def; } };

/** Limitation de requêtes simple (fenêtre fixe), stockée en base. */
export async function rateLimit(db: D1Database, key: string, max: number, windowSec: number) {
  const t = now(), row = await one<{ count: number; window_start: number }>(db, 'SELECT count, window_start FROM rate_limits WHERE key=?', key);
  if (!row || t - row.window_start > windowSec * 1000) { await run(db, 'INSERT OR REPLACE INTO rate_limits (key,count,window_start) VALUES (?,1,?)', key, t); return; }
  if (row.count >= max) fail(429, 'Trop de tentatives. Réessayez dans quelques minutes.');
  await run(db, 'UPDATE rate_limits SET count=count+1 WHERE key=?', key);
}
export const audit = (db: D1Database, userId: string | null, action: string, target = '', detail = '') =>
  run(db, 'INSERT INTO audit_logs (id,user_id,action,target,detail,created_at) VALUES (?,?,?,?,?,?)', uid(), userId, action, target, detail.slice(0, 500), now());

// ---- Code adhérent : exigé à la création de tout nouveau compte par invitation ----
export const normCode = (v: unknown) => String(v ?? '').replace(/[^0-9a-z]/gi, '').toLowerCase();
/** Empreinte du code en vigueur : celui défini par l'administrateur, sinon le secret MEMBER_CODE du Worker. */
export async function memberCodeHash(env: Env): Promise<string | null> {
  const s = await one<{ value: string }>(env.DB, "SELECT value FROM settings WHERE key='member_code_hash'");
  if (s?.value) return s.value;
  return env.MEMBER_CODE && normCode(env.MEMBER_CODE) ? sha256('member|' + normCode(env.MEMBER_CODE)) : null;
}

// ---- Session ----
const COOKIE = 'managy_s';
export async function currentUser(req: Request, env: Env): Promise<User | null> {
  const m = (req.headers.get('cookie') ?? '').match(/(?:^|;\s*)managy_s=([a-f0-9]{40,})/);
  if (!m) return null;
  const u = await one<User & { expires_at: number }>(env.DB,
    'SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?', await sha256(m[1]));
  if (!u || u.expires_at < now() || u.status !== 'active') return null;
  return u;
}
export async function openSession(req: Request, env: Env, userId: string) {
  const token = randomToken(32), ttl = 30 * 86400;
  await run(env.DB, 'INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)', await sha256(token), userId, now() + ttl * 1000);
  await run(env.DB, 'DELETE FROM sessions WHERE expires_at<?', now());
  const secure = new URL(req.url).protocol === 'https:' ? ' Secure;' : '';
  return { 'set-cookie': `${COOKIE}=${token}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${ttl}` };
}
export async function closeSession(req: Request, env: Env) {
  const m = (req.headers.get('cookie') ?? '').match(/(?:^|;\s*)managy_s=([a-f0-9]{40,})/);
  if (m) await run(env.DB, 'DELETE FROM sessions WHERE token_hash=?', await sha256(m[1]));
  return { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` };
}
export function checkPassword(p: unknown): string {
  const s = typeof p === 'string' ? p : '';
  if (s.length < 8 || s.length > 200) fail(400, 'Le mot de passe doit contenir au moins 8 caractères.');
  return s;
}
export function checkEmail(e: unknown): string {
  const s = str(e, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(400, 'Adresse e-mail invalide.');
  return s;
}
export async function createUser(env: Env, o: { email: string; name: string; password: string; role?: string; demo?: boolean; membership?: 'member' | 'trial' | 'guest' }) {
  if (await one(env.DB, 'SELECT id FROM users WHERE email=?', o.email)) fail(409, 'Un compte existe déjà avec cette adresse.');
  const id = uid(), salt = randomToken(16);
  const count = (await one<{ n: number }>(env.DB, 'SELECT COUNT(*) n FROM users WHERE is_demo=0'))?.n ?? 0;
  await run(env.DB, 'INSERT INTO users (id,email,name,password_hash,salt,role,founder,is_demo,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, o.email, o.name, await hashPassword(o.password, salt), salt, o.role ?? 'coach', !o.demo && count < 100 ? 1 : 0, o.demo ? 1 : 0, now());
  const type = o.membership ?? 'member';
  await run(env.DB, 'INSERT INTO memberships (user_id,type,status,started_at,updated_at) VALUES (?,?,?,?,?)', id, type, type === 'trial' ? 'trial' : 'active', now(), now());
  return id;
}

// ---- Équipes, modules, modèles ----
export async function membership(env: Env, user: User, teamId: string) {
  const team = await one<any>(env.DB, 'SELECT * FROM teams WHERE id=?', teamId);
  if (!team) return fail(404, 'Équipe introuvable.');
  const m = await one<{ role: string }>(env.DB, 'SELECT role FROM team_memberships WHERE team_id=? AND user_id=?', teamId, user.id);
  if (!m) return fail(403, 'Vous n’avez pas accès à cette équipe.'); // y compris le super-administrateur : cloisonnement strict
  return { team, role: m.role };
}
export async function modulesOf(env: Env, teamId: string): Promise<Record<string, boolean>> {
  const rows = await all<{ scope: string; module: string; enabled: number }>(env.DB,
    "SELECT scope,module,enabled FROM feature_flags WHERE (scope='global') OR (scope='team' AND scope_id=?)", teamId);
  const out: Record<string, boolean> = {};
  for (const m of MODULES) {
    const g = rows.find((r) => r.scope === 'global' && r.module === m.id), t = rows.find((r) => r.scope === 'team' && r.module === m.id);
    out[m.id] = (g ? !!g.enabled : true) && (t ? !!t.enabled : m.def);
  }
  return out;
}
export async function activeModel(env: Env, category: string): Promise<XgModel> {
  const r = await one<any>(env.DB, 'SELECT * FROM xg_models WHERE active=1 AND (category=? OR category IS NULL) ORDER BY (category IS NULL), version DESC LIMIT 1', category);
  if (!r) return { id: 'default', version: 1, category: null, coefficients: DEFAULT_COEFFICIENTS };
  return { id: r.id, version: r.version, category: r.category, coefficients: parse(r.coefficients, DEFAULT_COEFFICIENTS) };
}
export async function thresholds(env: Env): Promise<{ t: Thresholds; disabled: string[] }> {
  const s = await one<{ value: string }>(env.DB, "SELECT value FROM settings WHERE key='thresholds'");
  const d = await all<{ id: string }>(env.DB, 'SELECT id FROM diagnostic_rules WHERE enabled=0');
  return { t: { ...DEFAULT_THRESHOLDS, ...parse(s?.value, {}) }, disabled: d.map((x) => x.id) };
}
export async function currentSeason(env: Env, teamId: string) {
  const s = await one<{ id: string; label: string }>(env.DB, 'SELECT id,label FROM seasons WHERE team_id=? AND current=1 ORDER BY created_at DESC', teamId);
  if (s) return s;
  const d = new Date(), y = d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1, id = uid(), label = `${y}/${y + 1}`;
  await run(env.DB, 'INSERT INTO seasons (id,team_id,label,current,created_at) VALUES (?,?,?,1,?)', id, teamId, label, now());
  return { id, label };
}
export async function createTeam(env: Env, userId: string, o: { name: string; club: string; category: string; demo?: boolean }) {
  const id = uid();
  await run(env.DB, 'INSERT INTO teams (id,name,club,category,is_demo,created_at) VALUES (?,?,?,?,?,?)', id, o.name, o.club, categoryOf(o.category).id, o.demo ? 1 : 0, now());
  await run(env.DB, 'INSERT INTO team_memberships (team_id,user_id,role,created_at) VALUES (?,?,?,?)', id, userId, 'coach', now());
  await currentSeason(env, id);
  return id;
}

// ---- Événements ----
export const shotRow = (r: any): Shot => ({
  id: r.id, team: r.team, x: r.x, y: r.y, zone: r.zone, outcome: r.outcome, origin: r.origin, period: r.period, minute: r.minute,
  clientTs: r.client_ts, shootout: !!r.shootout, xg: r.xg, modelVersion: r.xg_model_version, modelId: r.xg_model_id,
});
/** Événements non supprimés d'un ensemble de rencontres, regroupés par rencontre. */
export async function loadEvents(env: Env, where: string, arg: string): Promise<Map<string, MatchEvents>> {
  const sub = `match_id IN (SELECT id FROM matches WHERE ${where}) AND deleted=0`;
  const [s, g, t, c] = await env.DB.batch([
    env.DB.prepare(`SELECT * FROM shot_events WHERE ${sub} ORDER BY client_ts`).bind(arg),
    env.DB.prepare(`SELECT * FROM score_events WHERE ${sub} ORDER BY client_ts`).bind(arg),
    env.DB.prepare(`SELECT * FROM territory_events WHERE ${sub} ORDER BY client_ts`).bind(arg),
    env.DB.prepare(`SELECT * FROM clock_events WHERE ${sub} ORDER BY client_ts`).bind(arg),
  ]);
  const map = new Map<string, MatchEvents>();
  const get = (id: string) => { let e = map.get(id); if (!e) map.set(id, e = { shots: [], ownGoals: [], territory: [], clock: [] }); return e; };
  for (const r of s.results as any[]) get(r.match_id).shots.push(shotRow(r));
  for (const r of g.results as any[]) get(r.match_id).ownGoals.push({ id: r.id, team: r.team, period: r.period, minute: r.minute, clientTs: r.client_ts });
  for (const r of t.results as any[]) get(r.match_id).territory.push({ id: r.id, state: r.state, period: r.period, clientTs: r.client_ts });
  for (const r of c.results as any[]) get(r.match_id).clock.push({ id: r.id, kind: r.kind, period: r.period, clientTs: r.client_ts });
  return map;
}
export const EMPTY: MatchEvents = { shots: [], ownGoals: [], territory: [], clock: [] };
export function toInput(m: any, ev: MatchEvents, category: string): MatchInput {
  const c = categoryOf(category);
  return {
    id: m.id, date: m.date, kind: m.kind, opponent: m.opponent, refMinutes: c.periods * c.minutes,
    playedMinutes: m.periods * m.period_minutes, stats: matchStats(ev, m.periods),
  };
}
