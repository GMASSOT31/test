// Statistiques d'une rencontre, recalculables à tout moment depuis les données brutes.
import type { ClockEvt, MatchEvents, Origin, Outcome, Shot, Side, TerritoryEvt, Zone } from './types';

export interface Bucket { shots: number; xg: number; goals: number }
export interface SideStats {
  shots: number; located: number; unlocated: number;
  goals: number;        // score réel (buts sur tir + buts contre son camp adverses)
  shotGoals: number;    // buts marqués sur tir
  xg: number; xgNoPen: number; xgPerShot: number | null;
  onTarget: number; knownOutcome: number; onTargetRate: number | null; conversion: number | null;
  byZone: Record<Zone, number>; byOutcome: Record<Outcome, number>;
  byOrigin: Partial<Record<Origin | 'none', Bucket>>; byPeriod: Bucket[];
}
export interface TerritoryStats { own: number; opp: number; pause: number; pctOpp: number | null }
/** Points attendus : issue probable de la rencontre d'après les occasions relevées (chaque tir est un tirage indépendant). */
export interface XpStats { us: number; them: number; win: number; draw: number; loss: number }
export interface MatchStats {
  us: SideStats; them: SideStats; xp: XpStats | null;
  xgDiff: number; finishing: number; defense: number;
  territory: TerritoryStats; shotsTotal: number; result: 'W' | 'D' | 'L';
  shootout: { us: number; them: number } | null;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

function side(shots: Shot[], team: Side, ownGoalsFor: number, periods: number): SideStats {
  const s: SideStats = {
    shots: 0, located: 0, unlocated: 0, goals: ownGoalsFor, shotGoals: 0, xg: 0, xgNoPen: 0, xgPerShot: null,
    onTarget: 0, knownOutcome: 0, onTargetRate: null, conversion: null,
    byZone: { close: 0, box_good: 0, box_tight: 0, outside: 0, penalty: 0, unknown: 0 },
    byOutcome: { goal: 0, saved: 0, off: 0, blocked: 0, post: 0, unknown: 0 },
    byOrigin: {}, byPeriod: Array.from({ length: Math.max(1, periods) }, () => ({ shots: 0, xg: 0, goals: 0 })),
  };
  for (const sh of shots) {
    if (sh.team !== team || sh.shootout) continue;
    s.shots++;
    s.byZone[sh.zone]++; s.byOutcome[sh.outcome]++;
    const xg = sh.xg ?? 0;
    if (sh.xg == null) s.unlocated++; else { s.located++; s.xg += xg; if (sh.zone !== 'penalty') s.xgNoPen += xg; }
    if (sh.outcome !== 'unknown') s.knownOutcome++;
    if (sh.outcome === 'goal' || sh.outcome === 'saved') s.onTarget++;
    const goal = sh.outcome === 'goal' ? 1 : 0;
    s.shotGoals += goal; s.goals += goal;
    const o = (sh.origin ?? 'none') as Origin | 'none';
    const b = (s.byOrigin[o] ??= { shots: 0, xg: 0, goals: 0 });
    b.shots++; b.xg = round(b.xg + xg); b.goals += goal;
    const p = s.byPeriod[Math.min(Math.max(sh.period, 1), s.byPeriod.length) - 1];
    p.shots++; p.xg = round(p.xg + xg); p.goals += goal;
  }
  s.xg = round(s.xg); s.xgNoPen = round(s.xgNoPen);
  s.xgPerShot = s.located ? round(s.xg / s.located) : null;
  s.onTargetRate = s.knownOutcome ? round(s.onTarget / s.knownOutcome) : null;
  s.conversion = s.shots ? round(s.shotGoals / s.shots) : null;
  return s;
}

/** Durées (secondes) passées dans chaque état. Le temps non renseigné n'est attribué à aucun camp. */
export function territoryStats(territory: TerritoryEvt[], clock: ClockEvt[]): TerritoryStats {
  const t: TerritoryStats = { own: 0, opp: 0, pause: 0, pctOpp: null };
  const periods = new Set(territory.map((e) => e.period));
  for (const p of periods) {
    const evts = territory.filter((e) => e.period === p).sort((a, b) => a.clientTs - b.clientTs);
    const end = clock.filter((c) => c.period === p && c.kind === 'period_end').map((c) => c.clientTs).sort((a, b) => b - a)[0];
    evts.forEach((e, i) => {
      const next = evts[i + 1]?.clientTs ?? end;
      if (next == null || next <= e.clientTs) return; // intervalle resté ouvert : ignoré
      if (end != null && e.clientTs >= end) return;
      t[e.state] += (Math.min(next, end ?? next) - e.clientTs) / 1000;
    });
  }
  t.own = Math.round(t.own); t.opp = Math.round(t.opp); t.pause = Math.round(t.pause);
  // Moins d'une minute renseignée : pas d'indicateur plutôt qu'un pourcentage trompeur.
  t.pctOpp = t.own + t.opp >= 60 ? round(t.opp / (t.own + t.opp)) : null;
  return t;
}

/** Loi du nombre de buts d'une équipe : chaque tir marque avec sa probabilité estimée (xG). */
function goalsLaw(xgs: number[]): number[] {
  let law = [1];
  for (const p of xgs) {
    const next = new Array(law.length + 1).fill(0);
    law.forEach((v, k) => { next[k] += v * (1 - p); next[k + 1] += v * p; });
    law = next;
  }
  return law;
}
/** Points attendus (Expected Points). `null` sans aucun tir situé : rien à estimer. */
export function expectedPoints(shots: Shot[]): XpStats | null {
  const of = (t: Side) => shots.filter((s) => s.team === t && !s.shootout && s.xg != null).map((s) => s.xg as number);
  const a = of('us'), b = of('them');
  if (!a.length && !b.length) return null;
  const la = goalsLaw(a), lb = goalsLaw(b);
  let win = 0, draw = 0, loss = 0;
  la.forEach((pa, i) => lb.forEach((pb, j) => { const p = pa * pb; if (i > j) win += p; else if (i < j) loss += p; else draw += p; }));
  return { us: round(3 * win + draw), them: round(3 * loss + draw), win: round(win), draw: round(draw), loss: round(loss) };
}

export function matchStats(ev: MatchEvents, periods = 2): MatchStats {
  const og = (team: Side) => ev.ownGoals.filter((g) => g.team === team).length;
  const us = side(ev.shots, 'us', og('us'), periods);
  const them = side(ev.shots, 'them', og('them'), periods);
  const so = ev.shots.filter((s) => s.shootout);
  return {
    us, them, xp: expectedPoints(ev.shots),
    xgDiff: round(us.xg - them.xg),
    finishing: round(us.shotGoals - us.xg),
    defense: round(them.xg - them.shotGoals),
    territory: territoryStats(ev.territory, ev.clock),
    shotsTotal: us.shots + them.shots,
    result: us.goals > them.goals ? 'W' : us.goals < them.goals ? 'L' : 'D',
    shootout: so.length ? { us: so.filter((s) => s.team === 'us' && s.outcome === 'goal').length, them: so.filter((s) => s.team === 'them' && s.outcome === 'goal').length } : null,
  };
}

/** Minute de jeu (1, 2, 3…) d'un instant donné, d'après le coup d'envoi de la période. */
export function minuteAt(ts: number, period: number, periodStart: number, periodMinutes: number): number {
  const elapsed = Math.max(0, Math.floor((ts - periodStart) / 60000));
  return (period - 1) * periodMinutes + elapsed + 1;
}
