import { describe, expect, it } from 'vitest';
import { DEFAULT_COEFFICIENTS as C } from '../../shared/catalog';
import { xgOf, zoneFromPoint } from '../../shared/xg';
import { matchStats, minuteAt, territoryStats } from '../../shared/stats';
import { compareFeeling, diagnose, progress, type MatchInput } from '../../shared/diagnostic';
import { drillsFor } from '../../shared/drills';
import type { MatchEvents, Shot, Zone, Outcome, Origin, Side } from '../../shared/types';

let n = 0;
const shot = (team: Side, zone: Zone, outcome: Outcome = 'off', o: Partial<Shot> = {}): Shot => ({
  id: 's' + n++, team, x: 0.5, y: 0.1, zone, outcome, origin: null, period: 1, minute: 1, clientTs: n, shootout: false, xg: xgOf(zone, C), ...o,
});
const ev = (shots: Shot[], extra: Partial<MatchEvents> = {}): MatchEvents => ({ shots, ownGoals: [], territory: [], clock: [], ...extra });
const many = (k: number, f: () => Shot) => Array.from({ length: k }, f);
const input = (shots: Shot[], extra: Partial<MatchEvents> = {}, date = '2026-10-01'): MatchInput =>
  ({ id: 'm' + n++, date, kind: 'official', opponent: 'X', refMinutes: 80, playedMinutes: 80, stats: matchStats(ev(shots, extra)) });
const terr = (pctOpp: number): Partial<MatchEvents> => ({
  clock: [{ id: 'a', kind: 'period_start', period: 1, clientTs: 0 }, { id: 'b', kind: 'period_end', period: 1, clientTs: 1000_000 }],
  territory: [{ id: 't1', state: 'opp', period: 1, clientTs: 0 }, { id: 't2', state: 'own', period: 1, clientTs: pctOpp * 1000_000 }],
});

describe('modèle xG', () => {
  it('applique les coefficients du cahier des charges', () => {
    expect(xgOf('penalty', C)).toBe(0.8); expect(xgOf('close', C)).toBe(0.4); expect(xgOf('box_good', C)).toBe(0.25);
    expect(xgOf('box_tight', C)).toBe(0.1); expect(xgOf('outside', C)).toBe(0.05);
  });
  it('ne remplace pas une position inconnue par une estimation', () => {
    expect(xgOf('unknown', C)).toBeNull(); expect(zoneFromPoint(null, null)).toBe('unknown');
  });
  it('classe les zones d’après les coordonnées', () => {
    expect(zoneFromPoint(0.5, 0.03)).toBe('close');
    expect(zoneFromPoint(0.55, 0.12)).toBe('box_good');
    expect(zoneFromPoint(0.75, 0.1)).toBe('box_tight');
    expect(zoneFromPoint(0.5, 0.3)).toBe('outside');
    expect(zoneFromPoint(0.95, 0.05)).toBe('outside');
    expect(zoneFromPoint(0.5, 0.3, 'penalty')).toBe('penalty');
  });
});

describe('statistiques de match', () => {
  it('additionne les xG et calcule les indicateurs', () => {
    const s = matchStats(ev([shot('us', 'close', 'goal'), shot('us', 'box_good', 'saved'), shot('us', 'outside', 'off'), shot('us', 'penalty', 'goal'), shot('them', 'box_tight', 'blocked')]));
    expect(s.us.xg).toBeCloseTo(1.5); expect(s.us.xgNoPen).toBeCloseTo(0.7); expect(s.us.goals).toBe(2);
    expect(s.us.xgPerShot).toBeCloseTo(0.375); expect(s.us.conversion).toBe(0.5); expect(s.us.onTargetRate).toBe(0.75);
    expect(s.xgDiff).toBeCloseTo(1.4); expect(s.finishing).toBeCloseTo(0.5); expect(s.defense).toBeCloseTo(0.1); expect(s.result).toBe('W');
  });
  it('match sans tir : aucun calcul incohérent', () => {
    const s = matchStats(ev([]));
    expect(s.us.xg).toBe(0); expect(s.us.xgPerShot).toBeNull(); expect(s.us.conversion).toBeNull(); expect(s.us.onTargetRate).toBeNull();
    expect(s.territory.pctOpp).toBeNull(); expect(s.result).toBe('D');
    expect(JSON.stringify(s)).not.toMatch(/NaN|Infinity/);
  });
  it('but contre son camp : compte au score sans créer de tir', () => {
    const s = matchStats(ev([shot('them', 'outside')], { ownGoals: [{ id: 'o', team: 'us', period: 1, minute: 3, clientTs: 1 }] }));
    expect(s.us.goals).toBe(1); expect(s.us.shots).toBe(0); expect(s.us.xg).toBe(0); expect(s.finishing).toBe(0);
  });
  it('exclut la séance de tirs au but', () => {
    const s = matchStats(ev([shot('us', 'penalty', 'goal', { shootout: true }), shot('us', 'close', 'off')]));
    expect(s.us.shots).toBe(1); expect(s.us.goals).toBe(0); expect(s.us.xg).toBe(0.4); expect(s.shootout).toEqual({ us: 1, them: 0 });
  });
  it('tir sans position : compté comme tir, hors xG et signalé', () => {
    const s = matchStats(ev([shot('us', 'unknown', 'goal', { x: null, y: null }), shot('us', 'close')]));
    expect(s.us.shots).toBe(2); expect(s.us.unlocated).toBe(1); expect(s.us.xg).toBe(0.4); expect(s.us.xgPerShot).toBe(0.4);
  });
  it('taux de tirs cadrés sur les seuls résultats connus', () => {
    const s = matchStats(ev([shot('us', 'close', 'saved'), shot('us', 'close', 'unknown'), shot('us', 'close', 'off')]));
    expect(s.us.onTargetRate).toBe(0.5);
  });
  it('est reproductible', () => {
    const shots = [shot('us', 'close', 'goal'), shot('them', 'outside')];
    expect(matchStats(ev(shots))).toEqual(matchStats(ev([...shots].reverse())));
  });
  it('minute de jeu', () => {
    expect(minuteAt(0, 1, 0, 40)).toBe(1); expect(minuteAt(125_000, 1, 0, 40)).toBe(3); expect(minuteAt(60_000, 2, 0, 40)).toBe(42);
  });
});

describe('territoire', () => {
  const clock = [{ id: 'a', kind: 'period_start' as const, period: 1, clientTs: 0 }, { id: 'b', kind: 'period_end' as const, period: 1, clientTs: 600_000 }];
  it('cumule les durées et ignore le temps non renseigné', () => {
    const t = territoryStats([
      { id: '1', state: 'opp', period: 1, clientTs: 100_000 }, { id: '2', state: 'own', period: 1, clientTs: 380_000 },
      { id: '3', state: 'pause', period: 1, clientTs: 500_000 },
    ], clock);
    expect(t).toEqual({ opp: 280, own: 120, pause: 100, pctOpp: 0.7 });
  });
  it('période non terminée : le dernier intervalle n’est pas inventé', () => {
    const t = territoryStats([{ id: '1', state: 'opp', period: 1, clientTs: 0 }, { id: '2', state: 'own', period: 1, clientTs: 90_000 }], [clock[0]]);
    expect(t.opp).toBe(90); expect(t.own).toBe(0);
  });
  it('trop peu de temps renseigné : pas de pourcentage', () => {
    expect(territoryStats([{ id: '1', state: 'opp', period: 1, clientTs: 0 }, { id: '2', state: 'pause', period: 1, clientTs: 30_000 }], clock).pctOpp).toBeNull();
  });
});

describe('diagnostic', () => {
  const finishing = (date?: string) => input([...many(6, () => shot('us', 'close', 'off')), shot('them', 'outside')], {}, date);
  it('aucune rencontre ou trop peu de tirs : pas de diagnostic', () => {
    expect(diagnose([], 'last').enough).toBe(false);
    const d = diagnose([input([shot('us', 'close')])], 'last');
    expect(d.enough).toBe(false); expect(d.primary).toBeNull(); expect(d.reason).toMatch(/Pas assez/);
  });
  it('xG élevés et peu de buts → finition', () => {
    const d = diagnose([finishing()], 'last');
    expect(d.primary?.rule).toBe('finishing'); expect(d.primary?.axis).toBe('finition'); expect(d.primary?.solidity).toBe('ponctuelle');
  });
  it('beaucoup de tirs lointains → sélection des tirs', () => {
    expect(diagnose([input(many(12, () => shot('us', 'outside')))], 'last').primary?.rule).toBe('shot_selection');
  });
  it('territoire élevé, xG faibles → domination stérile', () => {
    expect(diagnose([input(many(5, () => shot('us', 'outside')), terr(0.7))], 'last').primary?.rule).toBe('sterile_domination');
  });
  it('territoire élevé, xG adverses élevés → hypothèse, pas certitude', () => {
    const d = diagnose([input([...many(4, () => shot('them', 'box_tight')), ...many(3, () => shot('them', 'close', 'saved')), ...many(5, () => shot('us', 'box_good', 'goal'))], terr(0.7))], 'last');
    const f = [d.primary, ...d.secondary].find((x) => x?.rule === 'transition_risk');
    expect(f?.hypothesis).toMatch(/hypothèse/);
  });
  it('corners adverses → défense sur corners', () => {
    const d = diagnose([input([...many(3, () => shot('them', 'box_tight', 'off', { origin: 'corner' as Origin })), shot('us', 'outside')])], 'last');
    expect([d.primary, ...d.secondary].some((x) => x?.rule === 'corners_against')).toBe(true);
  });
  it('solidité proportionnée au volume observé', () => {
    const two = diagnose([finishing(), finishing()], 'last5');
    expect(two.primary?.solidity).toBe('emergente');
    const five = diagnose(Array.from({ length: 5 }, () => input([...many(9, () => shot('us', 'close', 'off')), ...many(4, () => shot('them', 'outside'))])), 'season');
    expect(five.primary?.rule).toBe('finishing'); expect(five.primary?.solidity).toBe('persistante');
    expect(diagnose([finishing(), finishing(), finishing(), finishing()], 'season').primary?.solidity).toBe('emergente'); // 28 tirs : volume insuffisant
  });
  it('une priorité et deux secondaires au plus ; règle désactivable', () => {
    const m = input([...many(12, () => shot('us', 'outside')), ...many(5, () => shot('them', 'close', 'goal', { origin: 'corner' as Origin }))], terr(0.7));
    const d = diagnose([m], 'last');
    expect(d.primary).not.toBeNull(); expect(d.secondary.length).toBeLessThanOrEqual(2);
    expect(diagnose([m], 'last', undefined, [d.primary!.rule]).primary?.rule).not.toBe(d.primary!.rule);
  });
  it('tient compte de la durée des rencontres', () => {
    const m = input(many(5, () => shot('us', 'outside')));
    m.playedMinutes = 40; // opposition deux fois plus courte : 5 tirs valent 10 tirs par match
    expect(diagnose([m], 'last').primary?.rule).toBe('shot_selection');
  });
  it('résultats et écart de buts attendus', () => {
    const unlucky = () => input([...many(8, () => shot('us', 'box_good', 'off')), shot('them', 'outside', 'goal')]);
    const d = diagnose([unlucky(), unlucky(), unlucky()], 'season');
    expect([d.primary, ...d.secondary].some((x) => x?.rule === 'unlucky_results')).toBe(true);
  });
});

describe('boucle de progression et ressenti', () => {
  it('compare avant / après sans affirmer de cause', () => {
    const before = input(many(10, () => shot('us', 'outside')), {}, '2026-09-01');
    const after = [input(many(8, () => shot('us', 'box_good')), {}, '2026-10-01'), input(many(8, () => shot('us', 'box_good')), {}, '2026-10-08')];
    const p = progress([before, ...after], [{ date: '2026-09-10', axes: ['penetration'] }]);
    expect(p).toHaveLength(1); expect(p[0].trend).toBe('better'); expect(p[0].message).toMatch(/à confirmer/);
    expect(progress([before], [{ date: '2026-09-10', axes: ['penetration'] }])[0].trend).toBe('unknown');
  });
  it('confronte le ressenti aux données', () => {
    const s = matchStats(ev([...many(6, () => shot('us', 'close', 'off')), shot('them', 'outside', 'goal')]));
    const l = compareFeeling({ dominated: 'no', chances: 'yes', deserved: 'yes' }, s);
    expect(l[0].agree).toBe(false); expect(l[1].agree).toBe(true); expect(l[2].agree).toBe(false);
  });
  it('chaque axe dispose d’ateliers complets', () => {
    for (const a of ['finition', 'penetration', 'production', 'bloc', 'transitions_off', 'repli', 'defense_surface', 'corners_def', 'pressing', 'equilibre', 'consolidation']) {
      const l = drillsFor(a); expect(l.length).toBeGreaterThan(0);
      for (const x of l) for (const k of ['objective', 'organisation', 'instruction', 'success', 'variant'] as const) expect(x[k].length).toBeGreaterThan(5);
    }
  });
});

import { expectedPoints } from '../../shared/stats';
import { EXAMPLE_MATCH, OFFER, QUIZ, cleanAnswers, personalize } from '../../shared/offer';
describe('points attendus (XP)', () => {
  it('aucun tir situé : rien à estimer', () => { expect(expectedPoints([])).toBeNull(); expect(matchStats(ev([shot('us', 'unknown', 'goal', { x: null, y: null })])).xp).toBeNull(); });
  it('un seul tir à 0,40 : 40 % de victoires, 60 % de nuls', () => {
    const x = expectedPoints([shot('us', 'close')])!;
    expect([x.win, x.draw, x.loss]).toEqual([0.4, 0.6, 0]); expect(x.us).toBeCloseTo(1.8); expect(x.them).toBeCloseTo(0.6);
  });
  it('probabilités cohérentes et symétriques', () => {
    const shots = [...many(5, () => shot('us', 'box_good')), ...many(3, () => shot('them', 'close'))], x = expectedPoints(shots)!;
    expect(x.win + x.draw + x.loss).toBeCloseTo(1, 2);
    const y = expectedPoints(shots.map((s) => ({ ...s, team: s.team === 'us' ? 'them' : 'us' } as Shot)))!;
    expect([y.win, y.loss, y.us]).toEqual([x.loss, x.win, x.them]);
  });
  it('les tirs au but et les tirs sans position sont exclus', () => {
    expect(expectedPoints([shot('us', 'close'), shot('them', 'penalty', 'goal', { shootout: true }), shot('them', 'unknown', 'goal', { x: null, y: null, xg: null })])!.loss).toBe(0);
  });
  it('match d’exemple de la présentation : perdu 0-1, mais davantage de points attendus', () => {
    const mk = (team: Side, l: readonly (readonly [string, string])[]) => l.map(([z, o]) => shot(team, z as Zone, o as Outcome));
    const s = matchStats(ev([...mk('us', EXAMPLE_MATCH.us), ...mk('them', EXAMPLE_MATCH.them)]));
    expect([s.us.goals, s.them.goals, s.us.xg, s.them.xg]).toEqual([0, 1, 2.1, 0.65]);
    expect(s.xp!.us).toBeGreaterThan(2); expect(s.xp!.us).toBeGreaterThan(s.xp!.them);
  });
});
describe('offre et questionnaire', () => {
  it('cinq questions, réponses filtrées, phrases adaptées sans score', () => {
    expect(QUIZ).toHaveLength(5); expect(OFFER.price).toBe(998); expect(OFFER.trialMatches).toBe(5);
    expect(cleanAnswers({ priority: 'attack', pain: 'inconnu', autre: 'x' })).toEqual({ priority: 'attack' });
    expect(personalize({ priority: 'defense' }).priority).toMatch(/solidité défensive/); expect(personalize({}).priority).toBeNull();
  });
});

import { OBSERVATIONS, POSITIONS, cleanReview, positionDrill, positionWork } from '../../shared/positions';
describe('appréciation du coach par poste', () => {
  it('chaque point à travailler a son atelier complet, chaque poste a des questions dans les deux sens', () => {
    for (const o of OBSERVATIONS.filter((x) => x.tone === 'minus')) { const dr = positionDrill(o.id); expect(dr, o.id).toBeTruthy(); for (const k of ['objective', 'organisation', 'instruction', 'success', 'variant'] as const) expect(dr![k].length).toBeGreaterThan(5); }
    for (const p of POSITIONS) { expect(OBSERVATIONS.filter((o) => o.pos === p.id && o.tone === 'minus').length).toBeGreaterThanOrEqual(4); expect(OBSERVATIONS.filter((o) => o.pos === p.id && o.tone === 'plus').length).toBeGreaterThanOrEqual(2); }
  });
  it('n’accepte que des observations connues, rangées au bon poste', () => {
    expect(cleanReview({ gk: ['gk_relance_axe', 'att_finition', 'inconnu', 'gk_relance_axe'], zz: ['x'], dc: 'non' })).toEqual({ gk: ['gk_relance_axe'] });
  });
  it('classe les points à travailler par fréquence et sépare les points d’appui', () => {
    const w = positionWork([{ gk: ['gk_relance_axe', 'gk_arrets'] }, { gk: ['gk_relance_axe', 'gk_pied'], att: [] }, { att: ['att_finition_ok'] }]);
    expect(w.map((x) => x.pos)).toEqual(['gk', 'att']);
    expect(w[0].work.map((x) => [x.obs, x.count])).toEqual([['gk_relance_axe', 2], ['gk_pied', 1]]); expect(w[0].strengths).toEqual([{ label: 'Décisif sur sa ligne', count: 1 }]);
    expect(w[1].work).toEqual([]);
  });
});
