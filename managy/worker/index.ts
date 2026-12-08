// MANAGy — API. Toutes les autorisations sont vérifiées ici, jamais seulement dans l'interface.
import { AXES, CATEGORIES, DEFAULT_COEFFICIENTS, MODULE_IDS, OBJECTIVES, ORIGINS, OUTCOMES, QUIZ, ZONES, categoryOf } from '../shared/catalog';
import { DEFAULT_THRESHOLDS, RULES, compareFeeling, diagnose, metricsOf, progress, analysable } from '../shared/diagnostic';
import { DRILLS, drillsFor } from '../shared/drills';
import { matchStats } from '../shared/stats';
import { validCoefficients, xgOf, zoneFromPoint } from '../shared/xg';
import type { SyncEvent } from '../shared/types';
import {
  EMPTY, HttpError, activeModel, all, audit, checkEmail, checkPassword, closeSession, createTeam, createUser, currentSeason, currentUser,
  fail, hashPassword, json, loadEvents, membership, memberCodeHash, modulesOf, normCode, now, one, oneOf, openSession, parse, randomToken, rateLimit, run, safeEqual,
  sha256, str, thresholds, toInput, uid, type Env, type User,
} from './lib';
import { seedDemo, seedExample } from './demo';
import { OFFER, TRACKED, cleanAnswers } from '../shared/offer';
import { cleanReview, positionWork } from '../shared/positions';

type Ctx = { req: Request; env: Env; url: URL; p: string[]; body: any; user: User | null; ip: string };
type Handler = (c: Ctx) => Promise<Response | unknown>;
const routes: { m: string; re: RegExp; h: Handler; auth: 'public' | 'user' | 'admin' }[] = [];
const route = (m: string, path: string, auth: 'public' | 'user' | 'admin', h: Handler) =>
  routes.push({ m, re: new RegExp('^' + path.replace(/:\w+/g, '([^/]+)') + '$'), h, auth });
const me = (c: Ctx) => c.user as User;
const DAY = 86400_000;

// ---------- Installation et session ----------
route('GET', '/api/setup/status', 'public', async (c) => ({ installed: !!(await one(c.env.DB, "SELECT id FROM users WHERE role='superadmin' LIMIT 1")) }));
route('POST', '/api/setup', 'public', async (c) => {
  await rateLimit(c.env.DB, 'setup|' + c.ip, 8, 600);
  if (await one(c.env.DB, "SELECT id FROM users WHERE role='superadmin' LIMIT 1")) fail(409, 'MANAGy est déjà installé.');
  if (!c.env.SETUP_CODE || !safeEqual(await sha256(String(c.body.code ?? '')), await sha256(c.env.SETUP_CODE))) fail(403, 'Code d’installation incorrect.');
  const id = await createUser(c.env, { email: checkEmail(c.body.email), name: str(c.body.name, 80, 1), password: checkPassword(c.body.password), role: 'superadmin' });
  await run(c.env.DB, 'INSERT INTO xg_models (id,category,version,coefficients,note,active,created_by,created_at) VALUES (?,NULL,1,?,?,1,?,?)',
    uid(), JSON.stringify(DEFAULT_COEFFICIENTS), 'Modèle initial simplifié', id, now());
  await audit(c.env.DB, id, 'setup');
  return json({ ok: true }, 200, await openSession(c.req, c.env, id));
});
route('POST', '/api/login', 'public', async (c) => {
  const email = checkEmail(c.body.email);
  await rateLimit(c.env.DB, 'login|' + email, 8, 300);
  await rateLimit(c.env.DB, 'login-ip|' + c.ip, 30, 300);
  const u = await one<any>(c.env.DB, 'SELECT * FROM users WHERE email=?', email);
  const hash = await hashPassword(String(c.body.password ?? ''), u?.salt ?? 'x');
  if (!u || !safeEqual(hash, u.password_hash)) fail(401, 'Adresse ou mot de passe incorrect.');
  if (u.status !== 'active') fail(403, 'Ce compte est suspendu.');
  await run(c.env.DB, 'DELETE FROM rate_limits WHERE key=?', 'login|' + email);
  return json({ ok: true }, 200, await openSession(c.req, c.env, u.id));
});
route('POST', '/api/logout', 'public', async (c) => json({ ok: true }, 200, await closeSession(c.req, c.env)));
route('POST', '/api/password', 'user', async (c) => {
  const u = await one<any>(c.env.DB, 'SELECT * FROM users WHERE id=?', me(c).id);
  if (!safeEqual(await hashPassword(String(c.body.current ?? ''), u.salt), u.password_hash)) fail(403, 'Mot de passe actuel incorrect.');
  const salt = randomToken(16);
  await run(c.env.DB, 'UPDATE users SET password_hash=?, salt=? WHERE id=?', await hashPassword(checkPassword(c.body.next), salt), salt, u.id);
  return { ok: true };
});
async function profile(c: Ctx) {
  const u = me(c);
  const teams = await all<any>(c.env.DB,
    'SELECT t.id,t.name,t.club,t.category,t.is_demo,m.role FROM team_memberships m JOIN teams t ON t.id=m.team_id WHERE m.user_id=? AND t.archived=0 ORDER BY t.created_at', u.id);
  for (const t of teams) { t.modules = await modulesOf(c.env, t.id); t.season = (await currentSeason(c.env, t.id)).label; t.categoryLabel = categoryOf(t.category).label; }
  const used = (await one<{ n: number }>(c.env.DB, "SELECT COUNT(*) n FROM invitations WHERE inviter_id=? AND kind='coach' AND status!='revoked'", u.id))?.n ?? 0;
  return {
    user: { id: u.id, name: u.name, email: u.email, role: u.role, founder: !!u.founder },
    teams, invitesLeft: u.role === 'superadmin' ? 99 : Math.max(0, u.invite_quota - used), access: await accessOf(c.env, u),
  };
}
route('GET', '/api/me', 'public', async (c) => (c.user ? profile(c) : { user: null }));

// ---------- Équipes ----------
route('POST', '/api/teams', 'user', async (c) => {
  const n = (await one<{ n: number }>(c.env.DB, 'SELECT COUNT(*) n FROM team_memberships WHERE user_id=?', me(c).id))?.n ?? 0;
  if (n >= 8) fail(400, 'Nombre maximal d’équipes atteint.');
  const id = await createTeam(c.env, me(c).id, { name: str(c.body.name, 60, 1), club: str(c.body.club, 60), category: str(c.body.category, 10, 1) });
  await audit(c.env.DB, me(c).id, 'team.create', id);
  return { id };
});
route('PATCH', '/api/teams/:id', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  if (c.body.name != null) await run(c.env.DB, 'UPDATE teams SET name=?, club=?, category=? WHERE id=?',
    str(c.body.name, 60, 1), str(c.body.club ?? team.club, 60), categoryOf(c.body.category ?? team.category).id, team.id);
  if (c.body.modules && typeof c.body.modules === 'object') {
    for (const k of MODULE_IDS) if (typeof c.body.modules[k] === 'boolean')
      await run(c.env.DB, "INSERT OR REPLACE INTO feature_flags (scope,scope_id,module,enabled) VALUES ('team',?,?,?)", team.id, k, c.body.modules[k] ? 1 : 0);
  }
  return { ok: true, modules: await modulesOf(c.env, team.id) };
});
route('GET', '/api/teams/:id/members', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  return { members: await all(c.env.DB, 'SELECT u.id,u.name,m.role FROM team_memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=? ORDER BY m.created_at', team.id) };
});
route('GET', '/api/teams/:id/export', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  const sub = 'match_id IN (SELECT id FROM matches WHERE team_id=?)', q = (sql: string) => all(c.env.DB, sql, team.id);
  return {
    exportedAt: new Date().toISOString(), team, seasons: await q('SELECT * FROM seasons WHERE team_id=?'), matches: await q('SELECT * FROM matches WHERE team_id=?'),
    shots: await q(`SELECT * FROM shot_events WHERE ${sub}`), scores: await q(`SELECT * FROM score_events WHERE ${sub}`),
    territory: await q(`SELECT * FROM territory_events WHERE ${sub}`), clock: await q(`SELECT * FROM clock_events WHERE ${sub}`),
    trainings: await q('SELECT * FROM training_sessions WHERE team_id=?'), objectives: await q('SELECT * FROM training_objectives WHERE team_id=?'),
    notes: await q('SELECT * FROM coach_notes WHERE team_id=?'),
  };
});
async function wipeTeam(env: Env, id: string) {
  const sub = 'match_id IN (SELECT id FROM matches WHERE team_id=?)';
  await env.DB.batch([
    ...['shot_events', 'score_events', 'territory_events', 'clock_events', 'observer_sessions', 'match_analyses'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE ${sub}`).bind(id)),
    ...['matches', 'seasons', 'team_memberships', 'training_sessions', 'training_objectives', 'coach_notes', 'invitations'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE team_id=?`).bind(id)),
    env.DB.prepare("DELETE FROM feature_flags WHERE scope='team' AND scope_id=?").bind(id), env.DB.prepare('DELETE FROM teams WHERE id=?').bind(id),
  ]);
}
route('DELETE', '/api/teams/:id', 'user', async (c) => {
  const { team, role } = await membership(c.env, me(c), c.p[0]);
  if (role !== 'coach') fail(403, 'Seul le coach principal peut supprimer l’équipe.');
  if (c.body.confirm !== team.name) fail(400, 'Saisissez le nom exact de l’équipe pour confirmer.');
  await wipeTeam(c.env, team.id); await audit(c.env.DB, me(c).id, 'team.delete', team.id, team.name);
  return { ok: true };
});

async function teamInputs(c: Ctx, team: any, scope = 'competitive') {
  const season = await currentSeason(c.env, team.id);
  const kinds = scope === 'training' ? ['training'] : scope === 'all' ? ['official', 'friendly', 'training'] : ['official', 'friendly'];
  const matches = (await all<any>(c.env.DB, "SELECT * FROM matches WHERE team_id=? AND season_id=? AND status='finished' AND demo=0 ORDER BY date, created_at", team.id, season.id)).filter((m) => kinds.includes(m.kind));
  const ev = await loadEvents(c.env, 'team_id=?', team.id);
  return { season, matches, ev, inputs: matches.map((m) => toInput(m, ev.get(m.id) ?? EMPTY, team.category)) };
}
const reviewOf = (m: any) => cleanReview(parse(m.review, {}));
const brief = (m: any) => ({ demo: !!m.demo, reviewed: m.review ? Object.keys(reviewOf(m)).length : null, id: m.id, opponent: m.opponent, kind: m.kind, venue: m.venue, date: m.date, status: m.status, periods: m.periods, periodMinutes: m.period_minutes, opponentLevel: m.opponent_level });

route('GET', '/api/teams/:id/home', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  const { inputs, matches } = await teamInputs(c, team), { t, disabled } = await thresholds(c.env);
  const ok = inputs.filter((m) => analysable(m, t)), last5 = ok.slice(-5).map(metricsOf);
  const avg = (k: 'xg' | 'xgAg') => last5.length ? last5.reduce((a, m) => a + m[k], 0) / last5.length : null;
  const terr = last5.map((m) => m.territory).filter((v): v is number => v != null);
  const d5 = diagnose(inputs, 'last5', t, disabled);
  const lastM = matches[matches.length - 1], lastI = inputs[inputs.length - 1];
  const next = await one<any>(c.env.DB, "SELECT * FROM matches WHERE team_id=? AND status!='finished' AND demo=0 ORDER BY date DESC, created_at DESC LIMIT 1", team.id);
  const axis = await one<any>(c.env.DB, "SELECT * FROM training_objectives WHERE team_id=? AND kind='axis' AND status='active' ORDER BY created_at DESC LIMIT 1", team.id);
  return {
    form: { matches: last5.length, xg: avg('xg'), xgAg: avg('xgAg'), territory: terr.length ? terr.reduce((a, b) => a + b, 0) / terr.length : null },
    diagnosis: d5.matches >= 2 ? d5 : diagnose(inputs, 'last', t, disabled),
    last: lastM ? { ...brief(lastM), score: [lastI.stats.us.goals, lastI.stats.them.goals], xg: [lastI.stats.us.xg, lastI.stats.them.xg], xp: lastI.stats.xp, shots: lastI.stats.shotsTotal } : null,
    next: next ? brief(next) : null, axis: axis ? { id: axis.id, ref: axis.ref, label: axis.label } : null,
  };
});

// ---------- Rencontres ----------
route('GET', '/api/teams/:id/matches', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  const matches = await all<any>(c.env.DB, 'SELECT * FROM matches WHERE team_id=? ORDER BY date DESC, created_at DESC', team.id);
  const ev = await loadEvents(c.env, 'team_id=?', team.id);
  return { matches: matches.map((m) => { const s = matchStats(ev.get(m.id) ?? EMPTY, m.periods); return { ...brief(m), score: [s.us.goals, s.them.goals], xg: [s.us.xg, s.them.xg], shots: s.shotsTotal }; }) };
});
route('POST', '/api/teams/:id/matches', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  await requireOpen(c.env, team.id);
  const cat = categoryOf(team.category), season = await currentSeason(c.env, team.id), id = uid();
  const periods = Math.min(6, Math.max(1, Number(c.body.periods) || cat.periods)), minutes = Math.min(60, Math.max(3, Number(c.body.periodMinutes) || cat.minutes));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(c.body.date ?? '') ? c.body.date : new Date().toISOString().slice(0, 10);
  await run(c.env.DB, 'INSERT INTO matches (id,team_id,season_id,opponent,kind,venue,date,periods,period_minutes,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    id, team.id, season.id, str(c.body.opponent, 60, 1), oneOf(c.body.kind, ['official', 'friendly', 'training'], 'official'),
    c.body.venue ? oneOf(c.body.venue, ['home', 'away']) : null, date, periods, minutes, me(c).id, now());
  return { id };
});
async function matchAccess(c: Ctx, id: string) {
  const m = await one<any>(c.env.DB, 'SELECT * FROM matches WHERE id=?', id);
  if (!m) return fail(404, 'Rencontre introuvable.');
  const { team } = await membership(c.env, me(c), m.team_id);
  return { m, team };
}
route('GET', '/api/matches/:id', 'user', async (c) => {
  const { m, team } = await matchAccess(c, c.p[0]);
  const ev = (await loadEvents(c.env, 'id=?', m.id)).get(m.id) ?? EMPTY, input = toInput(m, ev, team.category);
  const { t, disabled } = await thresholds(c.env), feeling = parse(m.feeling), mods = await modulesOf(c.env, team.id);
  const observers = await all<any>(c.env.DB, 'SELECT id,mission,revoked,expires_at,last_seen FROM observer_sessions WHERE match_id=? ORDER BY created_at', m.id);
  return {
    match: { ...brief(m), feeling, review: m.review ? reviewOf(m) : null }, events: ev, stats: input.stats,
    diagnosis: m.status === 'finished' ? diagnose([input], 'last', t, disabled) : null,
    feelingLines: feeling && mods.feeling ? compareFeeling(feeling, input.stats, t) : null,
    observers: observers.map((o) => ({ id: o.id, mission: o.mission, revoked: !!o.revoked, expiresAt: o.expires_at, lastSeen: o.last_seen, active: !o.revoked && o.expires_at > now() })),
    models: [...new Set(ev.shots.map((s) => s.modelVersion).filter((v) => v != null))],
  };
});
route('PATCH', '/api/matches/:id', 'user', async (c) => {
  const { m } = await matchAccess(c, c.p[0]), b = c.body;
  if (b.status) await run(c.env.DB, 'UPDATE matches SET status=? WHERE id=?', oneOf(b.status, ['planned', 'live', 'finished']), m.id);
  if (b.opponent) await run(c.env.DB, 'UPDATE matches SET opponent=? WHERE id=?', str(b.opponent, 60, 1), m.id);
  if (b.kind) await run(c.env.DB, 'UPDATE matches SET kind=? WHERE id=?', oneOf(b.kind, ['official', 'friendly', 'training']), m.id);
  if ('opponentLevel' in b) await run(c.env.DB, 'UPDATE matches SET opponent_level=? WHERE id=?', b.opponentLevel ? oneOf(b.opponentLevel, ['weaker', 'equal', 'stronger']) : null, m.id);
  if (b.review) { // appréciation du coach par poste : questions fermées uniquement
    await run(c.env.DB, 'UPDATE matches SET review=? WHERE id=?', JSON.stringify(cleanReview(b.review)), m.id);
  }
  if (b.feeling) {
    const f = { dominated: oneOf(b.feeling.dominated, ['yes', 'no']), chances: oneOf(b.feeling.chances, ['yes', 'no']), deserved: oneOf(b.feeling.deserved, ['yes', 'no']) };
    await run(c.env.DB, 'UPDATE matches SET feeling=? WHERE id=?', JSON.stringify(f), m.id);
  }
  return { ok: true };
});
route('DELETE', '/api/matches/:id', 'user', async (c) => {
  const { m } = await matchAccess(c, c.p[0]);
  await c.env.DB.batch([
    ...['shot_events', 'score_events', 'territory_events', 'clock_events', 'observer_sessions', 'match_analyses'].map((t) => c.env.DB.prepare(`DELETE FROM ${t} WHERE match_id=?`).bind(m.id)),
    c.env.DB.prepare('DELETE FROM matches WHERE id=?').bind(m.id),
  ]);
  await audit(c.env.DB, me(c).id, 'match.delete', m.id, m.opponent);
  return { ok: true };
});
/** Correction par le coach : mêmes règles et même idempotence que la saisie de l'observateur. */
route('POST', '/api/matches/:id/events', 'user', async (c) => {
  const { m, team } = await matchAccess(c, c.p[0]);
  return ingest(c.env, m, team, c.body.events, 'coach:' + me(c).id, 'both');
});
route('POST', '/api/matches/:id/observers', 'user', async (c) => {
  const { m, team } = await matchAccess(c, c.p[0]);
  const mods = await modulesOf(c.env, team.id);
  const mission = oneOf(c.body.mission, ['shots', 'territory', 'both'], 'shots');
  if (mission !== 'shots' && !mods.territory) fail(400, 'Le module « Occupation territoriale » n’est pas activé.');
  const token = randomToken(20), id = uid(), exp = now() + 2 * DAY;
  await run(c.env.DB, 'INSERT INTO observer_sessions (id,match_id,token_hash,mission,expires_at,created_by,created_at) VALUES (?,?,?,?,?,?,?)', id, m.id, await sha256(token), mission, exp, me(c).id, now());
  return { id, token, path: '/o/' + token, expiresAt: exp, mission };
});
route('DELETE', '/api/observers/:id', 'user', async (c) => {
  const o = await one<any>(c.env.DB, 'SELECT * FROM observer_sessions WHERE id=?', c.p[0]);
  if (!o) fail(404, 'Lien introuvable.');
  await matchAccess(c, o.match_id);
  await run(c.env.DB, 'UPDATE observer_sessions SET revoked=1 WHERE id=?', o.id);
  return { ok: true };
});

// ---------- Synchronisation des événements (idempotente) ----------
const int = (v: unknown, min: number, max: number, def?: number) => {
  const n = Number(v);
  if (Number.isInteger(n) && n >= min && n <= max) return n;
  if (def !== undefined) return def;
  return fail(400, 'Nombre invalide.');
};
const coord = (v: unknown) => (typeof v === 'number' && v >= 0 && v <= 1 ? Math.round(v * 10000) / 10000 : null);
const TABLE = { shot: 'shot_events', own_goal: 'score_events', territory: 'territory_events', clock: 'clock_events' } as const;
async function ingest(env: Env, m: any, team: any, events: unknown, source: string, mission: string) {
  if (!Array.isArray(events) || events.length > 400) return fail(400, 'Lot d’événements invalide.');
  const model = await activeModel(env, team.category), acked: string[] = [], rejected: string[] = [];
  let started = false, finished = false;
  for (const e of events as SyncEvent[]) {
    try {
      const id = str(e.id, 64, 8), type = oneOf(e.type, ['shot', 'own_goal', 'territory', 'clock'] as const);
      if (!/^[\w-]+$/.test(id)) fail(400, 'Identifiant invalide.');
      if ((mission === 'shots' && type === 'territory') || (mission === 'territory' && (type === 'shot' || type === 'own_goal'))) fail(403, 'Hors mission.');
      const table = TABLE[type], upd = int(e.updatedAt, 1, 4e12), d = (e.data ?? {}) as any, del = e.deleted ? 1 : 0;
      const old = await one<any>(env.DB, `SELECT * FROM ${table} WHERE id=?`, id);
      if (old && old.match_id !== m.id) fail(403, 'Identifiant déjà utilisé.');
      if (old && old.updated_at >= upd) { acked.push(id); continue; } // déjà reçu, ou version plus récente déjà connue
      const period = int(d.period, 1, 12), ts = int(d.clientTs, 1, 4e12);
      if (type === 'shot') {
        const origin = d.origin ? oneOf(d.origin, ORIGINS) : null, x = coord(d.x), y = coord(d.y);
        const located = x != null && y != null;
        const zone = located || origin === 'penalty' ? zoneFromPoint(x, y, origin) : oneOf(d.zone, ZONES, 'unknown');
        // La version du modèle ne change que si la situation du tir change : pas de modification silencieuse des anciens résultats.
        const keep = old && old.zone === zone && old.xg_model_id;
        const xg = keep ? old.xg : xgOf(zone, model.coefficients);
        await run(env.DB, `INSERT OR REPLACE INTO shot_events (id,match_id,team,x,y,zone,outcome,origin,period,minute,client_ts,shootout,xg,xg_model_id,xg_model_version,deleted,source,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, m.id, oneOf(d.team, ['us', 'them']), located ? x : null, located ? y : null, zone, oneOf(d.outcome, OUTCOMES, 'unknown'),
          origin, period, d.minute == null ? null : int(d.minute, 0, 400), ts, d.shootout ? 1 : 0, xg, keep ? old.xg_model_id : model.id, keep ? old.xg_model_version : model.version, del, source, upd);
      } else if (type === 'own_goal') {
        await run(env.DB, 'INSERT OR REPLACE INTO score_events (id,match_id,team,kind,period,minute,client_ts,deleted,source,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
          id, m.id, oneOf(d.team, ['us', 'them']), 'own_goal', period, d.minute == null ? null : int(d.minute, 0, 400), ts, del, source, upd);
      } else if (type === 'territory') {
        await run(env.DB, 'INSERT OR REPLACE INTO territory_events (id,match_id,state,period,client_ts,deleted,source,updated_at) VALUES (?,?,?,?,?,?,?,?)',
          id, m.id, oneOf(d.state, ['own', 'opp', 'pause']), period, ts, del, source, upd);
      } else {
        const kind = oneOf(d.kind, ['period_start', 'period_end']);
        await run(env.DB, 'INSERT OR REPLACE INTO clock_events (id,match_id,kind,period,client_ts,deleted,source,updated_at) VALUES (?,?,?,?,?,?,?,?)', id, m.id, kind, period, ts, del, source, upd);
        if (!del && kind === 'period_start') started = true;
        if (!del && kind === 'period_end' && d.final) finished = true;
      }
      acked.push(id);
    } catch (err) {
      if (!(err instanceof HttpError)) throw err;
      rejected.push(String((e as any)?.id ?? '')); // événement invalide : refusé une fois pour toutes, sans bloquer les autres
    }
  }
  if (finished) await run(env.DB, "UPDATE matches SET status='finished' WHERE id=?", m.id);
  else if (started && m.status === 'planned') await run(env.DB, "UPDATE matches SET status='live' WHERE id=?", m.id);
  return { acked, rejected, serverTime: now() };
}
async function observer(c: Ctx) {
  await rateLimit(c.env.DB, 'obs|' + c.ip, 240, 60);
  const o = await one<any>(c.env.DB, 'SELECT * FROM observer_sessions WHERE token_hash=?', await sha256(c.p[0]));
  if (!o) return fail(404, 'Ce lien n’existe pas.');
  if (o.revoked) return fail(410, 'Ce lien a été désactivé par le coach.');
  if (o.expires_at < now()) return fail(410, 'Ce lien a expiré.');
  const m = await one<any>(c.env.DB, 'SELECT * FROM matches WHERE id=?', o.match_id);
  const team = m && await one<any>(c.env.DB, 'SELECT * FROM teams WHERE id=?', m.team_id);
  if (!m || !team) return fail(404, 'Cette rencontre n’existe plus.');
  await run(c.env.DB, 'UPDATE observer_sessions SET last_seen=? WHERE id=?', now(), o.id);
  return { o, m, team };
}
// L'observateur ne reçoit que la rencontre : aucune autre information de l'équipe.
route('GET', '/api/observe/:token', 'public', async (c) => {
  const { o, m, team } = await observer(c);
  const ev = (await loadEvents(c.env, 'id=?', m.id)).get(m.id) ?? EMPTY, model = await activeModel(c.env, team.category);
  return {
    match: { id: m.id, team: team.name, opponent: m.opponent, periods: m.periods, periodMinutes: m.period_minutes, status: m.status, date: m.date },
    mission: o.mission, coefficients: model.coefficients, expiresAt: o.expires_at, serverTime: now(),
    events: {
      shots: mission(o, 'shots') ? ev.shots.map(({ modelId, modelVersion, ...s }) => s) : [], ownGoals: mission(o, 'shots') ? ev.ownGoals : [],
      territory: mission(o, 'territory') ? ev.territory : [], clock: ev.clock,
    },
  };
});
const mission = (o: any, what: 'shots' | 'territory') => o.mission === 'both' || o.mission === what;
route('POST', '/api/observe/:token/events', 'public', async (c) => {
  const { o, m, team } = await observer(c);
  return ingest(c.env, m, team, c.body.events, 'obs:' + o.id, o.mission);
});

// ---------- Analyse ----------
route('GET', '/api/teams/:id/analysis', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  const scope = oneOf(c.url.searchParams.get('scope'), ['competitive', 'training', 'all'], 'competitive');
  const { inputs, matches, ev, season } = await teamInputs(c, team, scope), { t, disabled } = await thresholds(c.env);
  const trainings = (await all<any>(c.env.DB, 'SELECT date,axes FROM training_sessions WHERE team_id=?', team.id)).map((s) => ({ date: s.date, axes: parse(s.axes, []) }));
  const objectives = await all<any>(c.env.DB, "SELECT * FROM training_objectives WHERE team_id=? AND status!='ignored' ORDER BY created_at DESC", team.id);
  return {
    season: season.label, thresholds: { minShots: t.minShots },
    matches: inputs.map((i, k) => ({ ...brief(matches[k]), stats: i.stats, metrics: metricsOf(i), analysable: analysable(i, t) })),
    shots: matches.flatMap((m) => (ev.get(m.id)?.shots ?? []).filter((s) => !s.shootout).map((s) => ({ matchId: m.id, team: s.team, x: s.x, y: s.y, zone: s.zone, outcome: s.outcome, origin: s.origin, period: s.period, xg: s.xg }))),
    diagnoses: { last: diagnose(inputs, 'last', t, disabled), last5: diagnose(inputs, 'last5', t, disabled), season: diagnose(inputs, 'season', t, disabled) },
    progress: progress(inputs, trainings, t),
    objectives: objectives.map((o) => ({ id: o.id, kind: o.kind, ref: o.ref, label: o.label, status: o.status, createdAt: o.created_at })),
  };
});

// ---------- Séances, axes et objectifs, cahier, ateliers ----------
const axisIds = AXES.map((a) => a.id);
route('GET', '/api/teams/:id/trainings', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  const rows = await all<any>(c.env.DB, 'SELECT s.*, u.name author FROM training_sessions s LEFT JOIN users u ON u.id=s.created_by WHERE s.team_id=? ORDER BY s.date DESC, s.created_at DESC', team.id);
  const axes = await all<any>(c.env.DB, "SELECT * FROM training_objectives WHERE team_id=? AND status='active' ORDER BY created_at DESC", team.id);
  const reviewed = await all<any>(c.env.DB, "SELECT review FROM matches WHERE team_id=? AND demo=0 AND status='finished' AND review IS NOT NULL ORDER BY date DESC, created_at DESC LIMIT 5", team.id);
  return {
    trainings: rows.map((r) => ({ id: r.id, date: r.date, duration: r.duration, axes: parse(r.axes, []), drills: parse(r.drills, []), note: r.note, author: r.author })),
    plan: axes.map((o) => ({ id: o.id, kind: o.kind, ref: o.ref, label: o.label })),
    // Ateliers par poste : d'après les cinq dernières rencontres que le coach a appréciées.
    positions: positionWork(reviewed.map(reviewOf)), reviewedMatches: reviewed.length,
  };
});
route('POST', '/api/teams/:id/trainings', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  const axes = (Array.isArray(c.body.axes) ? c.body.axes : []).filter((a: string) => axisIds.includes(a));
  if (!axes.length) fail(400, 'Choisissez au moins un axe travaillé.');
  const drills = (Array.isArray(c.body.drills) ? c.body.drills : []).filter((d: string) => DRILLS.some((x) => x.id === d)).slice(0, 12);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(c.body.date ?? '') ? c.body.date : new Date().toISOString().slice(0, 10), id = uid();
  await run(c.env.DB, 'INSERT INTO training_sessions (id,team_id,date,duration,axes,drills,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, team.id, date, c.body.duration ? int(c.body.duration, 5, 300) : null, JSON.stringify(axes), JSON.stringify(drills), str(c.body.note ?? '', 2000), me(c).id, now());
  return { id };
});
route('DELETE', '/api/trainings/:id', 'user', async (c) => {
  const s = await one<any>(c.env.DB, 'SELECT * FROM training_sessions WHERE id=?', c.p[0]);
  if (!s) fail(404, 'Séance introuvable.');
  await membership(c.env, me(c), s.team_id); await run(c.env.DB, 'DELETE FROM training_sessions WHERE id=?', s.id);
  return { ok: true };
});
route('POST', '/api/teams/:id/objectives', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  const kind = oneOf(c.body.kind, ['axis', 'objective']), ref = str(c.body.ref, 40, 1);
  const label = kind === 'axis' ? AXES.find((a) => a.id === ref)?.label : OBJECTIVES.find((o) => o.id === ref)?.label;
  if (!label) fail(400, 'Référence inconnue.');
  const status = oneOf(c.body.status, ['active', 'ignored'], 'active');
  await run(c.env.DB, "UPDATE training_objectives SET status='done' WHERE team_id=? AND kind=? AND ref=? AND status='active'", team.id, kind, ref);
  const id = uid();
  await run(c.env.DB, 'INSERT INTO training_objectives (id,team_id,kind,ref,label,status,source,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, team.id, kind, ref, str(c.body.label ?? label, 120, 1), status, str(c.body.source ?? '', 40), me(c).id, now());
  return { id };
});
route('PATCH', '/api/objectives/:id', 'user', async (c) => {
  const o = await one<any>(c.env.DB, 'SELECT * FROM training_objectives WHERE id=?', c.p[0]);
  if (!o) fail(404, 'Introuvable.');
  await membership(c.env, me(c), o.team_id);
  await run(c.env.DB, 'UPDATE training_objectives SET status=? WHERE id=?', oneOf(c.body.status, ['active', 'done', 'ignored']), o.id);
  return { ok: true };
});
route('GET', '/api/teams/:id/notes', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  if (!(await modulesOf(c.env, team.id)).notebook) fail(403, 'Module non activé.');
  const rows = await all<any>(c.env.DB, 'SELECT n.*, u.name author FROM coach_notes n LEFT JOIN users u ON u.id=n.author_id WHERE n.team_id=? ORDER BY n.created_at DESC LIMIT 200', team.id);
  return { notes: rows.map((n) => ({ id: n.id, title: n.title, body: n.body, axis: n.axis, matchId: n.match_id, author: n.author, mine: n.author_id === me(c).id, createdAt: n.created_at })) };
});
route('POST', '/api/teams/:id/notes', 'user', async (c) => {
  const { team } = await membership(c.env, me(c), c.p[0]);
  if (!(await modulesOf(c.env, team.id)).notebook) fail(403, 'Module non activé.');
  const id = uid();
  await run(c.env.DB, 'INSERT INTO coach_notes (id,team_id,author_id,title,body,axis,match_id,created_at) VALUES (?,?,?,?,?,?,?,?)',
    id, team.id, me(c).id, str(c.body.title ?? '', 120), str(c.body.body, 4000, 1), c.body.axis ? oneOf(c.body.axis, axisIds) : null, c.body.matchId ? str(c.body.matchId, 64) : null, now());
  return { id };
});
route('DELETE', '/api/notes/:id', 'user', async (c) => {
  const n = await one<any>(c.env.DB, 'SELECT * FROM coach_notes WHERE id=?', c.p[0]);
  if (!n) fail(404, 'Note introuvable.');
  await membership(c.env, me(c), n.team_id);
  if (n.author_id !== me(c).id) fail(403, 'Seul l’auteur peut supprimer sa note.');
  await run(c.env.DB, 'DELETE FROM coach_notes WHERE id=?', n.id);
  return { ok: true };
});
route('GET', '/api/drills', 'user', async (c) => ({ drills: c.url.searchParams.get('axis') ? drillsFor(c.url.searchParams.get('axis')!) : DRILLS }));

// ---------- Invitations et cooptation ----------
route('GET', '/api/invitations', 'user', async (c) => {
  const rows = await all<any>(c.env.DB, 'SELECT i.*, t.name team FROM invitations i LEFT JOIN teams t ON t.id=i.team_id WHERE i.inviter_id=? ORDER BY i.created_at DESC LIMIT 100', me(c).id);
  return { invitations: rows.map(invView) };
});
const invView = (i: any) => ({
  id: i.id, kind: i.kind, team: i.team ?? null, createdAt: i.created_at, expiresAt: i.expires_at, opened: !!i.opened_at,
  status: i.status === 'pending' && i.expires_at < now() ? 'expired' : i.status,
});
route('POST', '/api/invitations', 'user', async (c) => {
  const kind = oneOf(c.body.kind, ['cocoach']); // un autre entraîneur s'invite par le lien personnel de parrainage
  const { team, role } = await membership(c.env, me(c), str(c.body.teamId, 64, 1));
  if (role !== 'coach') fail(403, 'Seul un coach principal peut inviter dans l’équipe.');
  const teamId: string | null = team.id;
  const token = randomToken(20), id = uid();
  await run(c.env.DB, 'INSERT INTO invitations (id,token_hash,kind,team_id,inviter_id,expires_at,created_at) VALUES (?,?,?,?,?,?,?)', id, await sha256(token), kind, teamId, me(c).id, now() + 14 * DAY, now());
  await audit(c.env.DB, me(c).id, 'invite.create', id, kind);
  return { id, path: '/i/' + token, expiresAt: now() + 14 * DAY };
});
route('DELETE', '/api/invitations/:id', 'user', async (c) => {
  const i = await one<any>(c.env.DB, 'SELECT * FROM invitations WHERE id=?', c.p[0]);
  if (!i || (i.inviter_id !== me(c).id && me(c).role !== 'superadmin')) fail(404, 'Invitation introuvable.');
  if (i.status === 'pending') await run(c.env.DB, "UPDATE invitations SET status='revoked' WHERE id=?", i.id);
  return { ok: true };
});
async function invitation(c: Ctx) {
  await rateLimit(c.env.DB, 'inv|' + c.ip, 60, 60);
  const i = await one<any>(c.env.DB, 'SELECT i.*, u.name inviter, t.name team FROM invitations i JOIN users u ON u.id=i.inviter_id LEFT JOIN teams t ON t.id=i.team_id WHERE i.token_hash=?', await sha256(c.p[0]));
  if (!i) return fail(404, 'Cette invitation n’existe pas.');
  if (i.status === 'revoked') return fail(410, 'Cette invitation a été annulée.');
  if (i.status === 'used') return fail(410, 'Cette invitation a déjà été utilisée.');
  if (i.kind !== 'cocoach') return fail(410, 'Cette invitation n’est plus valable. Demandez un nouveau lien à la personne qui vous a invité.');
  if (i.expires_at < now()) return fail(410, 'Cette invitation a expiré.');
  return i;
}
route('GET', '/api/invite/:token', 'public', async (c) => {
  const i = await invitation(c);
  if (!i.opened_at) await run(c.env.DB, 'UPDATE invitations SET opened_at=? WHERE id=?', now(), i.id);
  return { kind: i.kind, inviter: i.inviter, team: i.team, quizDone: !!i.quiz, needCode: !c.user };
});
route('POST', '/api/invite/:token/activate', 'public', async (c) => {
  const i = await invitation(c);
  let userId = c.user?.id, headers = {};
  if (!userId) {
    await rateLimit(c.env.DB, 'signup|' + c.ip, 8, 3600);
    userId = await createUser(c.env, { email: checkEmail(c.body.email), name: str(c.body.name, 80, 1), password: checkPassword(c.body.password), membership: 'guest' });
    headers = await openSession(c.req, c.env, userId);
  }
  await run(c.env.DB, 'INSERT OR IGNORE INTO team_memberships (team_id,user_id,role,created_at) VALUES (?,?,?,?)', i.team_id, userId, 'cocoach', now());
  await run(c.env.DB, "UPDATE invitations SET status='used', used_by=?, used_at=? WHERE id=?", userId, now(), i.id);
  await audit(c.env.DB, userId, 'invite.activate', i.id, i.kind);
  return json({ ok: true, teamId: i.team_id }, 200, headers);
});

// ---------- Adhésion, expérimentation et parrainage ----------
const YEAR = OFFER.membershipDays * DAY;
const track = (env: Env, name: string, variant = '', detail = '') =>
  run(env.DB, 'INSERT INTO events (id,name,variant,detail,created_at) VALUES (?,?,?,?,?)', uid(), name, variant, detail.slice(0, 60), now());
const firstName = (n: string) => n.trim().split(/\s+/)[0].slice(0, 30);
const setting = async (env: Env, key: string) => (await one<{ value: string }>(env.DB, 'SELECT value FROM settings WHERE key=?', key))?.value ?? null;

/** Compte les matchs d'essai : terminés, analysables, hors exemples et hors démonstration. Un match compté le reste. */
async function syncTrial(env: Env, userId: string) {
  const rows = await all<any>(env.DB, `SELECT m.*, t.category FROM matches m JOIN teams t ON t.id=m.team_id JOIN team_memberships tm ON tm.team_id=m.team_id
    WHERE tm.user_id=? AND tm.role='coach' AND t.is_demo=0 AND m.demo=0 AND m.status='finished' AND m.id NOT IN (SELECT match_id FROM trial_matches WHERE user_id=?) ORDER BY m.created_at`, userId, userId);
  let count = (await one<{ n: number }>(env.DB, 'SELECT COUNT(*) n FROM trial_matches WHERE user_id=?', userId))?.n ?? 0;
  if (!rows.length) return count;
  const { t } = await thresholds(env);
  for (const m of rows) {
    const ev = (await loadEvents(env, 'id=?', m.id)).get(m.id) ?? EMPTY;
    if (!analysable(toInput(m, ev, m.category), t)) continue;
    await run(env.DB, 'INSERT OR IGNORE INTO trial_matches (user_id,match_id,counted_at) VALUES (?,?,?)', userId, m.id, now());
    count++;
    if (count === 1) await track(env, 'first_match_completed');
    if (count === OFFER.trialMatches) await track(env, 'fifth_match_completed');
  }
  return count;
}
/** Situation d'un compte : ce qu'il peut faire, et ce qu'il faut lui dire. */
async function accessOf(env: Env, u: User) {
  const m = await one<any>(env.DB, 'SELECT * FROM memberships WHERE user_id=?', u.id);
  const sp = await one<any>(env.DB, "SELECT s.*, p.name sponsor, p.share_name share FROM sponsorships s JOIN users p ON p.id=s.sponsor_id WHERE s.sponsee_id=? AND s.status!='ended'", u.id);
  const base = { type: m?.type ?? 'member', trialCount: 0, trialMax: OFFER.trialMatches, endsAt: (m?.ends_at ?? null) as number | null, sponsored: !!sp,
    sponsor: sp ? (sp.share ? firstName(sp.sponsor) : 'votre parrain') : null, requested: !!m?.requested_at, renewed: !!sp && !sp.renewal_seen, expiresSoon: false };
  if (u.role === 'superadmin' || !m) return { ...base, state: 'active' as const, canCreate: true, canSponsor: true };
  if (m.status === 'stopped') return { ...base, state: 'stopped' as const, canCreate: false, canSponsor: false };
  if (m.status === 'trial') {
    const n = await syncTrial(env, u.id), done = n >= OFFER.trialMatches;
    return { ...base, trialCount: n, state: done ? 'trial_done' as const : 'trial' as const, canCreate: !done, canSponsor: false };
  }
  const expired = m.ends_at != null && m.ends_at < now();
  return { ...base, state: expired ? 'expired' as const : 'active' as const, canCreate: !expired, canSponsor: !expired && m.type !== 'guest' && !u.is_demo,
    expiresSoon: !expired && m.ends_at != null && m.ends_at - now() < OFFER.renewWindowDays * DAY };
}
/** Une équipe reste ouverte tant qu'un de ses coachs principaux a une adhésion ou une expérimentation en cours. */
async function requireOpen(env: Env, teamId: string) {
  const coaches = await all<User>(env.DB, "SELECT u.* FROM team_memberships tm JOIN users u ON u.id=tm.user_id WHERE tm.team_id=? AND tm.role='coach'", teamId);
  for (const u of coaches) if ((await accessOf(env, u)).canCreate) return;
  fail(402, 'Votre expérimentation est terminée. Confirmez votre adhésion pour enregistrer de nouveaux matchs.');
}
async function sponsorByToken(env: Env, token: string) {
  if (!/^[a-f0-9]{40}$/.test(token)) return null;
  const u = await one<User & { share_name: number }>(env.DB, "SELECT * FROM users WHERE ref_token=? AND status='active'", token);
  if (!u || !(await accessOf(env, u)).canSponsor) return null;
  const limit = Number(await setting(env, 'referral_limit'));
  if (limit > 0 && ((await one<{ n: number }>(env.DB, "SELECT COUNT(*) n FROM sponsorships WHERE sponsor_id=? AND status!='ended'", u.id))?.n ?? 0) >= limit) return null;
  return u;
}
// Lien personnel : ne révèle que le prénom du parrain, et seulement s'il l'a accepté.
route('GET', '/api/ref/:token', 'public', async (c) => {
  await rateLimit(c.env.DB, 'inv|' + c.ip, 60, 60);
  const s = await sponsorByToken(c.env, c.p[0]);
  if (!s) return fail(404, 'Cette invitation n’est pas reconnue.');
  await track(c.env, 'invitation_opened', 'sponsored');
  return { valid: true, sponsor: s.share_name ? firstName(s.name) : null, needCode: (await setting(c.env, 'require_member_code')) === '1' };
});
route('POST', '/api/track', 'public', async (c) => {
  await rateLimit(c.env.DB, 'track|' + c.ip, 200, 60);
  await track(c.env, oneOf(c.body.name, TRACKED), c.body.variant === 'sponsored' ? 'sponsored' : 'public', typeof c.body.detail === 'string' ? c.body.detail : '');
  return { ok: true };
});
route('POST', '/api/signup', 'public', async (c) => {
  await rateLimit(c.env.DB, 'signup|' + c.ip, 8, 3600); // frein aux comptes multiples
  if (c.user) fail(400, 'Vous êtes déjà connecté.');
  // Le parrainage est établi ici, côté serveur, à partir du lien : un paramètre modifié ne donne droit à rien.
  const sponsor = c.body.ref ? await sponsorByToken(c.env, String(c.body.ref)) : null;
  if (c.body.ref && !sponsor) fail(400, 'Cette invitation n’est plus valable. Vous pouvez essayer MANAGy sans parrainage.');
  if (sponsor && (await setting(c.env, 'require_member_code')) === '1') {
    await rateLimit(c.env.DB, 'code|' + c.ip, 10, 600);
    const expected = await memberCodeHash(c.env);
    if (!expected || !safeEqual(await sha256('member|' + normCode(c.body.memberCode)), expected)) fail(403, 'Code adhérent incorrect.');
  }
  const email = checkEmail(c.body.email), name = str(c.body.name, 80, 1), password = checkPassword(c.body.password);
  const teamName = str(c.body.teamName, 60, 1), category = str(c.body.category ?? 'U14', 10);
  const userId = await createUser(c.env, { email, name, password, membership: 'trial' });
  const teamId = await createTeam(c.env, userId, { name: teamName, club: '', category });
  if (sponsor) await run(c.env.DB, "INSERT INTO sponsorships (id,sponsor_id,sponsee_id,status,created_at) VALUES (?,?,?,'pending',?)", uid(), sponsor.id, userId, now());
  const exampleId = await seedExample(c.env, teamId, userId);
  const quiz = cleanAnswers(c.body.answers), variant = sponsor ? 'sponsored' : 'public';
  await track(c.env, 'signup_completed', variant, quiz.priority ?? ''); await track(c.env, 'trial_started', variant);
  await audit(c.env.DB, userId, 'signup', teamId, variant);
  return json({ ok: true, teamId, exampleId }, 200, await openSession(c.req, c.env, userId));
});
route('PATCH', '/api/me', 'user', async (c) => {
  if (typeof c.body.shareName === 'boolean') await run(c.env.DB, 'UPDATE users SET share_name=? WHERE id=?', c.body.shareName ? 1 : 0, me(c).id);
  return { ok: true };
});
/** Bilan de l'expérimentation, à partir des seules données réellement relevées. */
route('GET', '/api/membership/review', 'user', async (c) => {
  const u = me(c), ids = (await all<{ match_id: string }>(c.env.DB, 'SELECT match_id FROM trial_matches WHERE user_id=?', u.id)).map((r) => r.match_id);
  const teams = await all<any>(c.env.DB, "SELECT t.* FROM teams t JOIN team_memberships tm ON tm.team_id=t.id WHERE tm.user_id=? AND tm.role='coach' AND t.is_demo=0", u.id);
  const { t, disabled } = await thresholds(c.env);
  let shots = 0, trainings = 0; const trends: string[] = [], axes: string[] = [];
  for (const team of teams) {
    const { inputs } = await teamInputs(c, team, 'all');
    shots += inputs.reduce((a, i) => a + i.stats.shotsTotal, 0);
    trainings += (await one<{ n: number }>(c.env.DB, 'SELECT COUNT(*) n FROM training_sessions WHERE team_id=?', team.id))?.n ?? 0;
    const d = diagnose(inputs, 'season', t, disabled);
    for (const f of [d.primary, ...d.secondary]) if (f) { trends.push(f.title); axes.push(f.axisLabel); }
  }
  return { matches: ids.length, shots, trainings, trends: [...new Set(trends)].slice(0, 3), axes: [...new Set(axes)].slice(0, 3), access: await accessOf(c.env, u) };
});
route('POST', '/api/membership/confirm', 'user', async (c) => {
  const u = me(c), a = await accessOf(c.env, u);
  if (a.state !== 'trial_done' && a.state !== 'stopped' && a.state !== 'expired') fail(400, 'Votre expérimentation est encore en cours.');
  const sp = await one<any>(c.env.DB, "SELECT s.*, p.id pid FROM sponsorships s JOIN users p ON p.id=s.sponsor_id WHERE s.sponsee_id=? AND s.status='pending'", u.id);
  const sponsor = sp && await one<User>(c.env.DB, 'SELECT * FROM users WHERE id=?', sp.sponsor_id);
  if (!sp || !sponsor || !(await accessOf(c.env, sponsor)).canSponsor) return fail(402, 'Aucun parrainage valide n’est rattaché à votre compte.');
  const end = now() + YEAR;
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE memberships SET type='sponsored', status='active', started_at=?, ends_at=?, requested_at=NULL, updated_at=? WHERE user_id=?").bind(now(), end, now(), u.id),
    c.env.DB.prepare("UPDATE sponsorships SET status='active', started_at=?, ends_at=? WHERE id=?").bind(now(), end, sp.id),
  ]);
  await track(c.env, 'membership_confirmed', 'sponsored'); await audit(c.env.DB, u.id, 'membership.confirm', sp.id);
  return { ok: true, endsAt: end };
});
// Sans parrainage : aucune souscription en ligne. La demande est transmise à l'administrateur ; rien n'est prélevé.
route('POST', '/api/membership/request', 'user', async (c) => {
  await run(c.env.DB, 'UPDATE memberships SET requested_at=?, updated_at=? WHERE user_id=?', now(), now(), me(c).id);
  await audit(c.env.DB, me(c).id, 'membership.request');
  return { ok: true };
});
route('POST', '/api/membership/stop', 'user', async (c) => {
  if (me(c).role === 'superadmin') fail(400, 'Compte administrateur.');
  await run(c.env.DB, "UPDATE memberships SET status='stopped', updated_at=? WHERE user_id=?", now(), me(c).id);
  await audit(c.env.DB, me(c).id, 'membership.stop');
  return { ok: true };
});
/** Rattacher un parrainage après coup (visiteur venu sans invitation). */
route('POST', '/api/membership/referral', 'user', async (c) => {
  const u = me(c), token = (String(c.body.link ?? '').match(/[a-f0-9]{40}/) ?? [''])[0];
  await rateLimit(c.env.DB, 'refcode|' + u.id, 10, 600);
  const m = await one<any>(c.env.DB, 'SELECT * FROM memberships WHERE user_id=?', u.id);
  if (!m || !['trial', 'stopped'].includes(m.status) && !(m.ends_at && m.ends_at < now())) fail(400, 'Votre compte n’a pas besoin de parrainage.');
  const sponsor = await sponsorByToken(c.env, token);
  if (!sponsor || sponsor.id === u.id) return fail(404, 'Cette invitation n’est pas reconnue.');
  if (await one(c.env.DB, "SELECT id FROM sponsorships WHERE sponsor_id=? AND sponsee_id=?", u.id, sponsor.id)) fail(400, 'Deux entraîneurs ne peuvent pas se parrainer l’un l’autre.');
  await run(c.env.DB, "UPDATE sponsorships SET status='ended' WHERE sponsee_id=? AND status!='active'", u.id);
  if (await one(c.env.DB, 'SELECT id FROM sponsorships WHERE sponsee_id=?', u.id)) await run(c.env.DB, 'DELETE FROM sponsorships WHERE sponsee_id=?', u.id);
  await run(c.env.DB, "INSERT INTO sponsorships (id,sponsor_id,sponsee_id,status,created_at) VALUES (?,?,?,'pending',?)", uid(), sponsor.id, u.id, now());
  if (m.status === 'stopped' || m.type !== 'trial') await run(c.env.DB, "UPDATE memberships SET type='trial', status='trial', updated_at=? WHERE user_id=?", now(), u.id);
  return { ok: true, sponsor: sponsor.share_name ? firstName(sponsor.name) : null };
});
route('POST', '/api/membership/seen', 'user', async (c) => { await run(c.env.DB, 'UPDATE sponsorships SET renewal_seen=1 WHERE sponsee_id=?', me(c).id); return { ok: true }; });
// Le parrain ne voit de ses filleuls que le prénom, les dates et le statut : jamais leurs données sportives.
route('GET', '/api/referrals', 'user', async (c) => {
  const u = me(c), a = await accessOf(c.env, u);
  let token = (await one<{ ref_token: string | null }>(c.env.DB, 'SELECT ref_token FROM users WHERE id=?', u.id))?.ref_token ?? null;
  if (a.canSponsor && !token) { token = randomToken(20); await run(c.env.DB, 'UPDATE users SET ref_token=? WHERE id=?', token, u.id); }
  const rows = await all<any>(c.env.DB, `SELECT s.*, p.name, (SELECT status FROM memberships WHERE user_id=s.sponsee_id) mstatus FROM sponsorships s JOIN users p ON p.id=s.sponsee_id WHERE s.sponsor_id=? AND s.status!='ended' ORDER BY s.created_at DESC`, u.id);
  const shareName = !!(await one<{ share_name: number }>(c.env.DB, 'SELECT share_name FROM users WHERE id=?', u.id))?.share_name;
  return {
    canSponsor: a.canSponsor, path: a.canSponsor && token ? '/invitation/' + token : null, shareName,
    filleuls: rows.map((s) => {
      const expired = s.status === 'active' && s.ends_at < now();
      return { id: s.id, firstName: firstName(s.name), joinedAt: s.created_at, endsAt: s.ends_at as number | null,
        status: s.status === 'pending' ? (s.mstatus === 'stopped' ? 'stopped' : 'trial') : expired ? 'expired' : 'active',
        renewable: s.status === 'active' && s.ends_at - now() < OFFER.renewWindowDays * DAY };
    }),
  };
});
route('POST', '/api/sponsorships/:id/renew', 'user', async (c) => {
  const s = await one<any>(c.env.DB, "SELECT * FROM sponsorships WHERE id=? AND sponsor_id=? AND status='active'", c.p[0], me(c).id);
  if (!s) return fail(404, 'Parrainage introuvable.');
  if (!(await accessOf(c.env, me(c))).canSponsor) fail(403, 'Votre adhésion doit être en cours pour reconduire un parrainage.');
  if (s.ends_at - now() >= OFFER.renewWindowDays * DAY) fail(400, `La reconduction est possible à partir de ${OFFER.renewWindowDays} jours avant l’échéance.`);
  const end = Math.max(s.ends_at, now()) + YEAR;
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE sponsorships SET ends_at=?, renewed_at=?, renewal_seen=0 WHERE id=?').bind(end, now(), s.id),
    c.env.DB.prepare("UPDATE memberships SET status='active', type='sponsored', ends_at=?, updated_at=? WHERE user_id=?").bind(end, now(), s.sponsee_id),
  ]);
  await track(c.env, 'sponsorship_renewed'); await audit(c.env.DB, me(c).id, 'sponsorship.renew', s.id);
  return { ok: true, endsAt: end };
});

// ---------- Super-administrateur ----------
route('GET', '/api/admin/overview', 'admin', async (c) => {
  const db = c.env.DB, n = async (sql: string) => (await one<{ n: number }>(db, sql))?.n ?? 0;
  const real = 'team_id IN (SELECT id FROM teams WHERE is_demo=0)', realM = `match_id IN (SELECT id FROM matches WHERE ${real})`;
  const since = now() - 30 * DAY;
  const inv = await all<any>(db, "SELECT i.*, u.name inviter, t.name team FROM invitations i JOIN users u ON u.id=i.inviter_id LEFT JOIN teams t ON t.id=i.team_id ORDER BY i.created_at DESC LIMIT 200");
  const coachInv = inv.filter((i) => i.kind === 'coach'), teamsN = await n('SELECT COUNT(*) n FROM teams WHERE is_demo=0 AND archived=0');
  const matchesN = await n(`SELECT COUNT(*) n FROM matches WHERE status='finished' AND ${real}`), shotsN = await n(`SELECT COUNT(*) n FROM shot_events WHERE deleted=0 AND ${realM}`);
  const flags = await all<any>(db, 'SELECT * FROM feature_flags');
  const zones = await all<any>(db, `SELECT t.category, s.zone, COUNT(*) shots, SUM(s.outcome='goal') goals FROM shot_events s JOIN matches m ON m.id=s.match_id JOIN teams t ON t.id=m.team_id
    WHERE s.deleted=0 AND s.shootout=0 AND t.is_demo=0 GROUP BY t.category, s.zone ORDER BY t.category, s.zone`);
  const { t, disabled } = await thresholds(c.env);
  return {
    kpis: {
      coaches: await n("SELECT COUNT(*) n FROM users WHERE is_demo=0 AND status='active' AND id IN (SELECT user_id FROM sessions)"), users: await n('SELECT COUNT(*) n FROM users WHERE is_demo=0'),
      teams: teamsN, matches: matchesN, shots: shotsN, matchesPerTeam: teamsN ? matchesN / teamsN : null,
      invitesActivated: coachInv.length ? coachInv.filter((i) => i.status === 'used').length / coachInv.length : null,
      unlocated: shotsN ? (await n(`SELECT COUNT(*) n FROM shot_events WHERE deleted=0 AND zone='unknown' AND ${realM}`)) / shotsN : null,
      unknownOutcome: shotsN ? (await n(`SELECT COUNT(*) n FROM shot_events WHERE deleted=0 AND outcome='unknown' AND ${realM}`)) / shotsN : null,
      observerLinks: await n(`SELECT COUNT(*) n FROM observer_sessions WHERE created_at>${since}`), observerUsed: await n(`SELECT COUNT(*) n FROM observer_sessions WHERE created_at>${since} AND last_seen IS NOT NULL`),
      liveMatches: await n("SELECT COUNT(*) n FROM matches WHERE status='live'"),
    },
    funnel: await all(db, `SELECT name, variant, COUNT(*) n FROM events WHERE created_at>${since} GROUP BY name, variant`),
    answers: await all(db, `SELECT detail, COUNT(*) n FROM events WHERE name='funnel_question_answered' AND created_at>${since} GROUP BY detail ORDER BY n DESC LIMIT 40`),
    settings: { referralLimit: Number(await setting(c.env, 'referral_limit')) || 0, requireCode: (await setting(c.env, 'require_member_code')) === '1' },
    users: await all(db, `SELECT u.id,u.name,u.email,u.role,u.status,u.invite_quota quota,u.founder,u.is_demo demo,u.created_at createdAt,
      (SELECT type FROM memberships WHERE user_id=u.id) mtype, (SELECT status FROM memberships WHERE user_id=u.id) mstatus, (SELECT ends_at FROM memberships WHERE user_id=u.id) mends,
      (SELECT requested_at FROM memberships WHERE user_id=u.id) requested, (SELECT COUNT(*) FROM trial_matches WHERE user_id=u.id) trial,
      (SELECT p.name FROM sponsorships s JOIN users p ON p.id=s.sponsor_id WHERE s.sponsee_id=u.id AND s.status!='ended') sponsor,
      (SELECT GROUP_CONCAT(t.name, ', ') FROM team_memberships m JOIN teams t ON t.id=m.team_id WHERE m.user_id=u.id) teams FROM users u ORDER BY u.created_at`),
    teams: await all(db, `SELECT t.id,t.name,t.club,t.category,t.archived,t.is_demo demo,
      (SELECT COUNT(*) FROM matches m WHERE m.team_id=t.id) matches,
      (SELECT GROUP_CONCAT(u.name, ', ') FROM team_memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=t.id) coaches FROM teams t ORDER BY t.created_at`),
    invitations: inv.map((i) => ({ ...invView(i), inviter: i.inviter, quiz: parse(i.quiz) })),
    modules: Object.fromEntries(MODULE_IDS.map((m) => [m, flags.find((f) => f.scope === 'global' && f.module === m)?.enabled !== 0])),
    moduleUse: Object.fromEntries(MODULE_IDS.map((m) => [m, flags.filter((f) => f.scope === 'team' && f.module === m && f.enabled).length])),
    models: (await all<any>(db, 'SELECT * FROM xg_models ORDER BY category, version DESC')).map((m) => ({ id: m.id, category: m.category, version: m.version, coefficients: parse(m.coefficients), note: m.note, active: !!m.active, createdAt: m.created_at })),
    memberCode: (await one(db, "SELECT key FROM settings WHERE key='member_code_hash'")) ? 'admin' : (await memberCodeHash(c.env)) ? 'secret' : 'none',
    thresholds: t, defaults: DEFAULT_THRESHOLDS, rules: RULES.map((r) => ({ id: r.id, title: r.title, enabled: !disabled.includes(r.id) })),
    aggregates: zones, audit: await all(db, 'SELECT a.action,a.target,a.detail,a.created_at createdAt,u.name user FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 40'),
  };
});
route('PATCH', '/api/admin/users/:id', 'admin', async (c) => {
  const u = await one<any>(c.env.DB, 'SELECT * FROM users WHERE id=?', c.p[0]);
  if (!u) fail(404, 'Compte introuvable.');
  if (c.body.status) {
    if (u.id === me(c).id) fail(400, 'Vous ne pouvez pas suspendre votre propre compte.');
    await run(c.env.DB, 'UPDATE users SET status=? WHERE id=?', oneOf(c.body.status, ['active', 'suspended']), u.id);
    if (c.body.status === 'suspended') await run(c.env.DB, 'DELETE FROM sessions WHERE user_id=?', u.id);
  }
  if (c.body.quota != null) await run(c.env.DB, 'UPDATE users SET invite_quota=? WHERE id=?', int(c.body.quota, 0, 100), u.id);
  if (c.body.name) await run(c.env.DB, 'UPDATE users SET name=? WHERE id=?', str(c.body.name, 80, 1), u.id);
  if (c.body.membership) { // adhésion accordée par l'administrateur (règlement hors ligne) ou remise en expérimentation
    const kind = oneOf(c.body.membership, ['paid', 'member', 'trial', 'stopped']);
    await run(c.env.DB, `INSERT OR REPLACE INTO memberships (user_id,type,status,started_at,ends_at,requested_at,updated_at) VALUES (?,?,?,?,?,NULL,?)`, u.id, kind === 'stopped' ? 'trial' : kind,
      kind === 'trial' ? 'trial' : kind === 'stopped' ? 'stopped' : 'active', now(), kind === 'paid' ? now() + YEAR : null, now());
  }
  let password: string | undefined;
  if (c.body.resetPassword) { // mot de passe provisoire, affiché une seule fois à l'administrateur
    password = randomToken(6); const salt = randomToken(16);
    await run(c.env.DB, 'UPDATE users SET password_hash=?, salt=? WHERE id=?', await hashPassword(password, salt), salt, u.id);
    await run(c.env.DB, 'DELETE FROM sessions WHERE user_id=?', u.id);
  }
  await audit(c.env.DB, me(c).id, 'user.update', u.id, Object.keys(c.body).join(','));
  return { ok: true, password };
});
route('DELETE', '/api/admin/users/:id', 'admin', async (c) => {
  if (c.p[0] === me(c).id) fail(400, 'Vous ne pouvez pas supprimer votre propre compte.');
  await c.env.DB.batch(['DELETE FROM sessions WHERE user_id=?', 'DELETE FROM team_memberships WHERE user_id=?', 'DELETE FROM memberships WHERE user_id=?', 'DELETE FROM trial_matches WHERE user_id=?', "UPDATE sponsorships SET status='ended' WHERE sponsor_id=?1 OR sponsee_id=?1", 'DELETE FROM users WHERE id=?'].map((s) => c.env.DB.prepare(s).bind(c.p[0])));
  await audit(c.env.DB, me(c).id, 'user.delete', c.p[0]);
  return { ok: true };
});
route('POST', '/api/admin/users', 'admin', async (c) => {
  const password = randomToken(6);
  const id = await createUser(c.env, { email: checkEmail(c.body.email), name: str(c.body.name, 80, 1), password });
  await audit(c.env.DB, me(c).id, 'user.create', id);
  return { id, password };
});
route('POST', '/api/admin/teams', 'admin', async (c) => {
  const coach = await one<any>(c.env.DB, 'SELECT id FROM users WHERE id=?', str(c.body.coachId, 64, 1));
  if (!coach) fail(404, 'Coach introuvable.');
  const id = await createTeam(c.env, coach.id, { name: str(c.body.name, 60, 1), club: str(c.body.club ?? '', 60), category: str(c.body.category, 10, 1) });
  await audit(c.env.DB, me(c).id, 'team.create', id);
  return { id };
});
route('PATCH', '/api/admin/teams/:id', 'admin', async (c) => {
  const t = await one<any>(c.env.DB, 'SELECT * FROM teams WHERE id=?', c.p[0]);
  if (!t) fail(404, 'Équipe introuvable.');
  if (typeof c.body.archived === 'boolean') await run(c.env.DB, 'UPDATE teams SET archived=? WHERE id=?', c.body.archived ? 1 : 0, t.id);
  if (c.body.addCoach) await run(c.env.DB, 'INSERT OR IGNORE INTO team_memberships (team_id,user_id,role,created_at) VALUES (?,?,?,?)', t.id, str(c.body.addCoach, 64, 1), oneOf(c.body.role, ['coach', 'cocoach'], 'cocoach'), now());
  if (c.body.removeCoach) await run(c.env.DB, 'DELETE FROM team_memberships WHERE team_id=? AND user_id=?', t.id, str(c.body.removeCoach, 64, 1));
  if (c.body.newSeason) { // changement de saison : l'historique reste rattaché à l'ancienne saison
    await run(c.env.DB, 'UPDATE seasons SET current=0 WHERE team_id=?', t.id);
    await run(c.env.DB, 'INSERT INTO seasons (id,team_id,label,current,created_at) VALUES (?,?,?,1,?)', uid(), t.id, str(c.body.newSeason, 20, 4), now());
  }
  await audit(c.env.DB, me(c).id, 'team.update', t.id, Object.keys(c.body).join(','));
  return { ok: true };
});
route('DELETE', '/api/admin/teams/:id', 'admin', async (c) => {
  const t = await one<any>(c.env.DB, 'SELECT * FROM teams WHERE id=?', c.p[0]);
  if (!t) fail(404, 'Équipe introuvable.');
  if (!t.is_demo && c.body.confirm !== t.name) fail(400, 'Saisissez le nom exact de l’équipe pour confirmer.');
  await wipeTeam(c.env, t.id);
  if (t.is_demo) await run(c.env.DB, 'DELETE FROM users WHERE is_demo=1 AND id NOT IN (SELECT user_id FROM team_memberships)');
  await audit(c.env.DB, me(c).id, 'team.delete', t.id, t.name);
  return { ok: true };
});
route('PUT', '/api/admin/modules', 'admin', async (c) => {
  for (const k of MODULE_IDS) if (typeof c.body[k] === 'boolean')
    await run(c.env.DB, "INSERT OR REPLACE INTO feature_flags (scope,scope_id,module,enabled) VALUES ('global','',?,?)", k, c.body[k] ? 1 : 0);
  await audit(c.env.DB, me(c).id, 'modules.update', '', JSON.stringify(c.body));
  return { ok: true };
});
/** Nouvelle version d'un modèle : les tirs déjà enregistrés gardent leur valeur et leur version. */
route('POST', '/api/admin/models', 'admin', async (c) => {
  if (!validCoefficients(c.body.coefficients)) fail(400, 'Chaque coefficient doit être compris entre 0 et 1.');
  const category = c.body.category ? oneOf(c.body.category, CATEGORIES.map((x) => x.id)) : null;
  const prev = await one<{ v: number }>(c.env.DB, 'SELECT MAX(version) v FROM xg_models WHERE category IS ?', category);
  const version = (prev?.v ?? 0) + 1, id = uid();
  await run(c.env.DB, 'UPDATE xg_models SET active=0 WHERE category IS ?', category);
  const k = c.body.coefficients;
  await run(c.env.DB, 'INSERT INTO xg_models (id,category,version,coefficients,note,active,created_by,created_at) VALUES (?,?,?,?,?,1,?,?)', id, category, version,
    JSON.stringify({ penalty: k.penalty, close: k.close, box_good: k.box_good, box_tight: k.box_tight, outside: k.outside }), str(c.body.note ?? '', 200), me(c).id, now());
  await audit(c.env.DB, me(c).id, 'model.create', id, `${category ?? 'général'} v${version}`);
  return { id, version };
});
route('PUT', '/api/admin/rules', 'admin', async (c) => {
  if (c.body.thresholds && typeof c.body.thresholds === 'object') {
    const clean: Record<string, number> = {};
    for (const k of Object.keys(DEFAULT_THRESHOLDS)) { const v = Number(c.body.thresholds[k]); if (Number.isFinite(v) && v >= 0 && v <= 1000) clean[k] = v; }
    await run(c.env.DB, "INSERT OR REPLACE INTO settings (key,value) VALUES ('thresholds',?)", JSON.stringify(clean));
  }
  if (c.body.rules && typeof c.body.rules === 'object') {
    for (const r of RULES) if (typeof c.body.rules[r.id] === 'boolean')
      await run(c.env.DB, "INSERT OR REPLACE INTO diagnostic_rules (id,enabled,params,updated_at) VALUES (?,?,'{}',?)", r.id, c.body.rules[r.id] ? 1 : 0, now());
  }
  await audit(c.env.DB, me(c).id, 'rules.update');
  return { ok: true };
});
route('PUT', '/api/admin/settings', 'admin', async (c) => {
  if (c.body.referralLimit != null) await run(c.env.DB, "INSERT OR REPLACE INTO settings (key,value) VALUES ('referral_limit',?)", String(int(c.body.referralLimit, 0, 10000)));
  if (typeof c.body.requireCode === 'boolean') await run(c.env.DB, "INSERT OR REPLACE INTO settings (key,value) VALUES ('require_member_code',?)", c.body.requireCode ? '1' : '0');
  await audit(c.env.DB, me(c).id, 'settings.update', '', JSON.stringify(c.body));
  return { ok: true };
});
route('PUT', '/api/admin/member-code', 'admin', async (c) => {
  const code = normCode(c.body.code);
  if (code.length < 6 || code.length > 40) fail(400, 'Le code adhérent doit contenir au moins 6 chiffres ou lettres.');
  await run(c.env.DB, "INSERT OR REPLACE INTO settings (key,value) VALUES ('member_code_hash',?)", await sha256('member|' + code));
  await audit(c.env.DB, me(c).id, 'member-code.update');
  return { ok: true };
});
route('POST', '/api/admin/demo', 'admin', async (c) => seedDemo(c.env, me(c)));

// ---------- Entrée ----------
export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      const r = routes.find((x) => x.m === req.method && x.re.test(url.pathname));
      if (!r) return json({ error: 'Adresse inconnue.' }, 404);
      let body: any = {};
      if (req.method !== 'GET') {
        // Requêtes d'écriture : JSON uniquement et même origine (protection contre les appels d'un autre site).
        if (!(req.headers.get('content-type') ?? '').includes('application/json')) return json({ error: 'Format non accepté.' }, 415);
        const origin = req.headers.get('origin');
        if (origin && new URL(origin).host !== url.host) return json({ error: 'Origine refusée.' }, 403);
        const text = await req.text();
        if (text.length > 400_000) return json({ error: 'Requête trop volumineuse.' }, 413);
        body = parse(text, null);
        if (!body || typeof body !== 'object') return json({ error: 'Requête illisible.' }, 400);
      }
      const user = await currentUser(req, env);
      if (r.auth !== 'public' && !user) return json({ error: 'Connexion requise.' }, 401);
      if (r.auth === 'admin' && user?.role !== 'superadmin') return json({ error: 'Réservé à l’administrateur.' }, 403);
      const c: Ctx = { req, env, url, body, user, ip: req.headers.get('cf-connecting-ip') ?? 'local', p: url.pathname.match(r.re)!.slice(1).map(decodeURIComponent) };
      const out = await r.h(c);
      return out instanceof Response ? out : json(out);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Erreur interne. Réessayez dans un instant.' }, 500);
    }
  },
};
