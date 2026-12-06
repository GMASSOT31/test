// Environnement de démonstration : équipe fictive isolée (is_demo), exclue des indicateurs et des agrégats.
import { MODULE_IDS } from '../shared/catalog';
import { EXAMPLE_MATCH } from '../shared/offer';
import { xgOf } from '../shared/xg';
import type { Zone } from '../shared/types';
import { activeModel, audit, createTeam, createUser, currentSeason, fail, now, one, randomToken, run, uid, type Env, type User } from './lib';

type Mix = { close?: number; box_good?: number; box_tight?: number; outside?: number; goals: number; corner?: number; press?: number };
const PLAN: { ago: number; opp: string; kind?: string; us: Mix; them: Mix; terr: number }[] = [
  { ago: 63, opp: 'US Colomiers', us: { outside: 10, box_tight: 3, goals: 0 }, them: { outside: 3, box_good: 2, goals: 1 }, terr: 0.68 },
  { ago: 56, opp: 'Balma SC', us: { outside: 11, box_tight: 2, box_good: 1, goals: 1 }, them: { outside: 4, box_tight: 1, goals: 1 }, terr: 0.71 },
  { ago: 49, opp: 'JS Cugnaux', us: { outside: 9, box_tight: 3, goals: 1 }, them: { outside: 2, close: 1, box_good: 1, goals: 2 }, terr: 0.66 },
  { ago: 42, opp: 'Blagnac FC', us: { outside: 12, box_good: 1, goals: 0 }, them: { outside: 5, box_tight: 2, goals: 0, corner: 2 }, terr: 0.7 },
  { ago: 28, opp: 'Toulouse Fontaines', us: { close: 2, box_good: 4, box_tight: 2, outside: 3, goals: 1, press: 2 }, them: { outside: 4, box_good: 1, goals: 1 }, terr: 0.62 },
  { ago: 21, opp: 'AS Muret', us: { close: 3, box_good: 4, box_tight: 1, outside: 2, goals: 1, press: 3 }, them: { outside: 5, box_tight: 2, goals: 0 }, terr: 0.6 },
  { ago: 14, opp: 'Saint-Orens FC', us: { close: 3, box_good: 3, box_tight: 2, outside: 3, goals: 2, press: 1 }, them: { outside: 3, box_good: 2, box_tight: 1, goals: 2, corner: 3 }, terr: 0.58 },
  { ago: 7, opp: 'TFC Académie', us: { close: 4, box_good: 3, box_tight: 2, outside: 2, goals: 1, press: 2 }, them: { box_good: 2, box_tight: 1, outside: 5, goals: 2 }, terr: 0.64 },
  { ago: 10, opp: 'Opposition interne', kind: 'training', us: { close: 2, box_good: 2, outside: 1, goals: 2 }, them: { outside: 2, box_tight: 1, goals: 0 }, terr: 0.55 },
];
const day = (ago: number) => new Date(Date.now() - ago * 86400_000).toISOString().slice(0, 10);

/** Match d'exemple offert à l'inscription : le même que celui de la page de présentation. Hors analyses et hors décompte. */
export async function seedExample(env: Env, teamId: string, userId: string) {
  const season = await currentSeason(env, teamId), team = await one<any>(env.DB, 'SELECT category FROM teams WHERE id=?', teamId), model = await activeModel(env, team.category);
  const id = uid(), base = Date.now() - 86400_000, per = 40 * 60000, stmts: D1PreparedStatement[] = [];
  stmts.push(env.DB.prepare("INSERT INTO matches (id,team_id,season_id,opponent,kind,date,periods,period_minutes,status,demo,created_by,created_at) VALUES (?,?,?,?,'friendly',?,2,40,'finished',1,?,?)")
    .bind(id, teamId, season.id, EXAMPLE_MATCH.opponent, new Date(base).toISOString().slice(0, 10), userId, base));
  const spot: Record<string, [number, number][]> = { close: [[0.5, 0.04], [0.45, 0.06], [0.56, 0.05]], box_good: [[0.52, 0.11], [0.42, 0.13], [0.6, 0.12]], box_tight: [[0.74, 0.08], [0.25, 0.1]], outside: [[0.4, 0.26], [0.62, 0.3]] };
  for (const team of ['us', 'them'] as const) EXAMPLE_MATCH[team].forEach(([z, o], k) => {
    const [x, y] = spot[z][k % spot[z].length], period = k % 2 ? 2 : 1, minute = 5 + k * 4, ts = base + (period - 1) * (per + 900000) + minute * 60000;
    stmts.push(env.DB.prepare(`INSERT INTO shot_events (id,match_id,team,x,y,zone,outcome,origin,period,minute,client_ts,xg,xg_model_id,xg_model_version,source,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'demo',?)`)
      .bind(uid(), id, team, x, y, z, o, k % 3 ? 'placed' : 'counter', period, (period - 1) * 40 + minute, ts, xgOf(z as Zone, model.coefficients), model.id, model.version, ts));
  });
  await env.DB.batch(stmts);
  return id;
}

export async function seedDemo(env: Env, admin: User) {
  if (await one(env.DB, 'SELECT id FROM teams WHERE is_demo=1')) fail(409, 'L’équipe de démonstration existe déjà. Supprimez-la pour la recréer.');
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647; // tirage reproductible
  const tag = randomToken(3), pw = [randomToken(6), randomToken(6)];
  const c1 = await createUser(env, { email: `coach.${tag}@demo.managy`, name: 'Camille (coach démo)', password: pw[0], demo: true });
  const c2 = await createUser(env, { email: `cocoach.${tag}@demo.managy`, name: 'Sacha (co-coach démo)', password: pw[1], demo: true });
  const teamId = await createTeam(env, c1, { name: 'FC Démo U14', club: 'FC Démo', category: 'U14', demo: true });
  await run(env.DB, 'INSERT INTO team_memberships (team_id,user_id,role,created_at) VALUES (?,?,?,?)', teamId, c2, 'cocoach', now());
  await run(env.DB, 'INSERT INTO team_memberships (team_id,user_id,role,created_at) VALUES (?,?,?,?)', teamId, admin.id, 'coach', now());
  for (const m of MODULE_IDS) await run(env.DB, "INSERT OR REPLACE INTO feature_flags (scope,scope_id,module,enabled) VALUES ('team',?,?,1)", teamId, m);
  const season = await currentSeason(env, teamId), model = await activeModel(env, 'U14'), stmts: D1PreparedStatement[] = [];
  const point = (z: Zone): [number, number] => {
    const side = rnd() < 0.5 ? -1 : 1;
    if (z === 'close') return [0.5 + side * rnd() * 0.08, 0.02 + rnd() * 0.05];
    if (z === 'box_good') return [0.5 + side * rnd() * 0.12, 0.09 + rnd() * 0.06];
    if (z === 'box_tight') return [0.5 + side * (0.17 + rnd() * 0.11), 0.03 + rnd() * 0.11];
    return [0.2 + rnd() * 0.6, 0.18 + rnd() * 0.17];
  };
  for (const p of PLAN) {
    const id = uid(), base = Date.parse(day(p.ago) + 'T14:00:00Z'), per = 40 * 60000;
    stmts.push(env.DB.prepare("INSERT INTO matches (id,team_id,season_id,opponent,kind,venue,date,periods,period_minutes,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,2,40,'finished',?,?)")
      .bind(id, teamId, season.id, p.opp, p.kind ?? 'official', p.ago % 14 ? 'home' : 'away', day(p.ago), c1, base));
    const starts = [base, base + per + 15 * 60000];
    starts.forEach((s, i) => {
      stmts.push(env.DB.prepare("INSERT INTO clock_events (id,match_id,kind,period,client_ts,source,updated_at) VALUES (?,?,'period_start',?,?,'demo',?)").bind(uid(), id, i + 1, s, s));
      stmts.push(env.DB.prepare("INSERT INTO clock_events (id,match_id,kind,period,client_ts,source,updated_at) VALUES (?,?,'period_end',?,?,'demo',?)").bind(uid(), id, i + 1, s + per, s + per));
      for (let k = 0; k < 4; k++) { // quatre séquences par période : camp adverse puis notre camp
        const t0 = s + (k * per) / 4, share = Math.min(0.95, Math.max(0.05, p.terr + (rnd() - 0.5) * 0.1));
        stmts.push(env.DB.prepare("INSERT INTO territory_events (id,match_id,state,period,client_ts,source,updated_at) VALUES (?,?,'opp',?,?,'demo',?)").bind(uid(), id, i + 1, t0, t0));
        stmts.push(env.DB.prepare("INSERT INTO territory_events (id,match_id,state,period,client_ts,source,updated_at) VALUES (?,?,'own',?,?,'demo',?)").bind(uid(), id, i + 1, t0 + (share * per) / 4, t0));
      }
    });
    for (const team of ['us', 'them'] as const) {
      const mix = p[team], zones: Zone[] = [];
      for (const z of ['close', 'box_good', 'box_tight', 'outside'] as Zone[]) for (let k = 0; k < ((mix as any)[z] ?? 0); k++) zones.push(z);
      const order = zones.map((z, i) => ({ z, i, r: rnd() })).sort((a, b) => a.r - b.r);
      const other = ['saved', 'off', 'blocked', 'off', 'saved', 'post'];
      order.forEach((o, k) => {
        const period = k % 2 ? 2 : 1, minute = Math.floor(((k + 0.5) / order.length) * 38) + 1, ts = starts[period - 1] + minute * 60000, [x, y] = point(o.z);
        const goal = o.i < mix.goals, origin = k < (mix.corner ?? 0) ? 'corner' : k < (mix.corner ?? 0) + (mix.press ?? 0) ? 'high_recovery' : ['placed', 'placed', 'counter', null][k % 4];
        stmts.push(env.DB.prepare(`INSERT INTO shot_events (id,match_id,team,x,y,zone,outcome,origin,period,minute,client_ts,xg,xg_model_id,xg_model_version,source,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'demo',?)`).bind(uid(), id, team, x, y, o.z, goal ? 'goal' : other[k % other.length], origin, period,
          (period - 1) * 40 + minute, ts, xgOf(o.z, model.coefficients), model.id, model.version, ts));
      });
    }
  }
  const nextId = uid();
  stmts.push(env.DB.prepare("INSERT INTO matches (id,team_id,season_id,opponent,kind,venue,date,periods,period_minutes,status,created_by,created_at) VALUES (?,?,?,?,'official','home',?,2,40,'planned',?,?)")
    .bind(nextId, teamId, season.id, 'Tournefeuille FC', day(0), c1, now()));
  for (const [ago, axes, note, who] of [[38, ['penetration'], 'Jeu à thème : seuls les buts dans la surface comptent.', c1], [35, ['penetration'], 'Dédoublements et centres en retrait.', c2],
    [31, ['penetration', 'pressing'], 'Entrées dans la surface à trois, puis pressing à la perte.', c1], [5, ['finition'], 'Face-à-face et reprises devant le but.', c1]] as const) {
    stmts.push(env.DB.prepare('INSERT INTO training_sessions (id,team_id,date,duration,axes,drills,note,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(uid(), teamId, day(ago), 90, JSON.stringify(axes), JSON.stringify(axes[0] === 'finition' ? ['fin-1', 'fin-2'] : ['pen-1', 'pen-3']), note, who, now() - ago * 86400_000));
  }
  stmts.push(env.DB.prepare("INSERT INTO training_objectives (id,team_id,kind,ref,label,status,source,created_by,created_at) VALUES (?,?,'axis','finition','Finition devant le but','active','diagnostic',?,?)").bind(uid(), teamId, c1, now()));
  stmts.push(env.DB.prepare("INSERT INTO training_objectives (id,team_id,kind,ref,label,status,source,created_by,created_at) VALUES (?,?,'objective','box_shots','Tirer plus souvent depuis la surface','active','',?,?)").bind(uid(), teamId, c1, now() - 40 * 86400_000));
  stmts.push(env.DB.prepare("INSERT INTO coach_notes (id,team_id,author_id,title,body,axis,created_at) VALUES (?,?,?,?,?,'finition',?)")
    .bind(uid(), teamId, c1, 'Manque de présence dans la surface', 'Les ailiers débordent bien, mais personne n’arrive au deuxième poteau.', now() - 6 * 86400_000));
  stmts.push(env.DB.prepare("INSERT INTO coach_notes (id,team_id,author_id,title,body,axis,created_at) VALUES (?,?,?,?,?,'finition',?)")
    .bind(uid(), teamId, c2, 'À travailler mercredi', 'Insister sur les courses croisées et les centres en retrait.', now() - 5 * 86400_000));
  for (let i = 0; i < stmts.length; i += 80) await env.DB.batch(stmts.slice(i, i + 80));
  await audit(env.DB, admin.id, 'demo.create', teamId);
  // Mots de passe provisoires tirés au hasard, affichés une seule fois.
  return { teamId, accounts: [{ name: 'Coach principal', email: `coach.${tag}@demo.managy`, password: pw[0] }, { name: 'Co-coach', email: `cocoach.${tag}@demo.managy`, password: pw[1] }] };
}
