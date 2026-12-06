// Moteur de diagnostic pédagogique — déterministe, sans IA. Il formule des hypothèses, jamais des certitudes.
import type { MatchStats } from './stats';
import { AXES, axisOf } from './catalog';
import type { MatchKind } from './types';

export interface MatchInput {
  id: string; date: string; kind: MatchKind; opponent: string;
  refMinutes: number;     // durée de référence de la catégorie
  playedMinutes: number;  // durée prévue de cette rencontre
  stats: MatchStats;
}
export interface Metrics {
  shots: number; xg: number; xgPerShot: number | null; goals: number; finishing: number;
  shotsAg: number; xgAg: number; goalsAg: number; territory: number | null;
  oppDanger: number; oppCornerShots: number; oppCornerXg: number; pressShots: number; boxShots: number;
  points: number; xgDiff: number;
  rawXg: number; rawLocated: number; rawShots: number;
}
export const DEFAULT_THRESHOLDS = {
  minShots: 4,            // tirs relevés (deux équipes) pour qu'un match soit analysable
  territoryHigh: 0.6, territoryLow: 0.4,
  xgLow: 1.0, xgHigh: 1.5, xgAgHigh: 1.5,
  shotsMany: 10, shotsFew: 6, qualityLow: 0.1, qualityHigh: 0.18,
  finishingGap: 0.8, oppDangerShots: 4, oppCornerShots: 3, pressShots: 3,
  pointsGood: 2, pointsBad: 1, xgDiffGap: 0.3,
  emergeMatches: 2, persistMatches: 4, persistShots: 60,
};
export type Thresholds = typeof DEFAULT_THRESHOLDS;
export const THRESHOLD_LABELS: Record<keyof Thresholds, string> = {
  minShots: 'Tirs minimum pour analyser un match', territoryHigh: 'Territoire élevé (part)', territoryLow: 'Territoire faible (part)',
  xgLow: 'Buts attendus faibles (par match)', xgHigh: 'Buts attendus élevés (par match)', xgAgHigh: 'Buts attendus concédés élevés',
  shotsMany: 'Beaucoup de tirs (par match)', shotsFew: 'Peu de tirs (par match)', qualityLow: 'Qualité d’occasion faible (par tir)',
  qualityHigh: 'Qualité d’occasion élevée (par tir)', finishingGap: 'Écart buts attendus − buts marqués', oppDangerShots: 'Tirs adverses proches du but',
  oppCornerShots: 'Tirs adverses sur corner', pressShots: 'Tirs après récupération haute', pointsGood: 'Bons résultats (points par match)',
  pointsBad: 'Mauvais résultats (points par match)', xgDiffGap: 'Écart de buts attendus significatif',
  emergeMatches: 'Matchs pour une tendance émergente', persistMatches: 'Matchs pour une tendance persistante', persistShots: 'Tirs relevés pour une tendance persistante',
};

export function metricsOf(m: MatchInput): Metrics {
  const s = m.stats, f = m.playedMinutes > 0 ? m.refMinutes / m.playedMinutes : 1;
  const corner = s.them.byOrigin.corner;
  return {
    shots: s.us.shots * f, xg: s.us.xg * f, xgPerShot: s.us.xgPerShot, goals: s.us.shotGoals * f,
    finishing: s.finishing * f, shotsAg: s.them.shots * f, xgAg: s.them.xg * f, goalsAg: s.them.shotGoals * f,
    territory: s.territory.pctOpp,
    oppDanger: (s.them.byZone.close + s.them.byZone.box_good) * f,
    oppCornerShots: (corner?.shots ?? 0) * f, oppCornerXg: (corner?.xg ?? 0) * f,
    pressShots: (s.us.byOrigin.high_recovery?.shots ?? 0) * f,
    boxShots: (s.us.byZone.close + s.us.byZone.box_good + s.us.byZone.box_tight) * f,
    points: s.result === 'W' ? 3 : s.result === 'D' ? 1 : 0, xgDiff: s.xgDiff * f,
    rawXg: s.us.xg, rawLocated: s.us.located, rawShots: s.shotsTotal,
  };
}

export function average(list: Metrics[]): Metrics {
  const n = list.length || 1;
  const mean = (k: keyof Metrics) => list.reduce((a, m) => a + ((m[k] as number) ?? 0), 0) / n;
  const terr = list.map((m) => m.territory).filter((v): v is number => v != null);
  const rawXg = list.reduce((a, m) => a + m.rawXg, 0), rawLocated = list.reduce((a, m) => a + m.rawLocated, 0);
  return {
    shots: mean('shots'), xg: mean('xg'), xgPerShot: rawLocated ? rawXg / rawLocated : null, goals: mean('goals'),
    finishing: mean('finishing'), shotsAg: mean('shotsAg'), xgAg: mean('xgAg'), goalsAg: mean('goalsAg'),
    territory: terr.length ? terr.reduce((a, b) => a + b, 0) / terr.length : null,
    oppDanger: mean('oppDanger'), oppCornerShots: mean('oppCornerShots'), oppCornerXg: mean('oppCornerXg'),
    pressShots: mean('pressShots'), boxShots: mean('boxShots'), points: mean('points'), xgDiff: mean('xgDiff'),
    rawXg, rawLocated, rawShots: list.reduce((a, m) => a + m.rawShots, 0),
  };
}

export const fr = (n: number | null | undefined, d = 1) => n == null || !Number.isFinite(n) ? '—' : n.toFixed(d).replace('.', ',');
export const pct = (n: number | null | undefined) => n == null ? '—' : Math.round(n * 100) + ' %';

type Tone = 'work' | 'strength' | 'context';
interface Rule {
  id: string; axis: string; tone: Tone; weight: number; windowOnly?: boolean;
  test: (m: Metrics, t: Thresholds) => boolean;
  title: string; text: string; why: (m: Metrics) => string; hypothesis?: string;
  show: (m: Metrics) => { label: string; value: string }[];
}
const T = (m: Metrics) => ({ label: 'Territoire', value: pct(m.territory) });
const SH = (m: Metrics) => ({ label: 'Tirs / match', value: fr(m.shots, 0) });
const XG = (m: Metrics) => ({ label: 'Attendus', value: fr(m.xg, 2) });
const Q = (m: Metrics) => ({ label: 'Qualité / tir', value: fr(m.xgPerShot, 2) });
const XGA = (m: Metrics) => ({ label: 'Subis', value: fr(m.xgAg, 2) });

export const RULES: Rule[] = [
  {
    id: 'sterile_domination', axis: 'bloc', tone: 'work', weight: 8,
    test: (m, t) => m.territory != null && m.territory >= t.territoryHigh && m.xg < t.xgLow,
    title: 'Vous dominez, mais vous manquez de danger.',
    text: 'Votre équipe passe beaucoup de temps dans le camp adverse, sans se créer d’occasions franches.',
    why: (m) => `${pct(m.territory)} du temps renseigné dans le camp adverse pour ${fr(m.xg, 2)} but attendu par match.`,
    show: (m) => [T(m), SH(m), XG(m)],
  },
  {
    id: 'shot_selection', axis: 'penetration', tone: 'work', weight: 7,
    test: (m, t) => m.shots >= t.shotsMany && m.xgPerShot != null && m.xgPerShot < t.qualityLow,
    title: 'Beaucoup de tirs, peu d’occasions franches.',
    text: 'Votre équipe tire souvent, mais depuis des positions peu favorables.',
    why: (m) => `${fr(m.shots, 0)} tirs par match pour une qualité moyenne de ${fr(m.xgPerShot, 2)} but attendu par tir.`,
    show: (m) => [SH(m), Q(m), XG(m)],
  },
  {
    id: 'finishing', axis: 'finition', tone: 'work', weight: 9,
    test: (m, t) => m.xg >= t.xgHigh && m.finishing <= -t.finishingGap,
    title: 'Les occasions sont là, les buts moins.',
    text: 'Votre équipe crée régulièrement des occasions mais les transforme insuffisamment.',
    why: (m) => `${fr(m.xg, 2)} buts attendus par match pour ${fr(m.goals, 1)} but marqué sur tir.`,
    show: (m) => [XG(m), { label: 'Buts / match', value: fr(m.goals, 1) }, Q(m)],
  },
  {
    id: 'rare_chances', axis: 'production', tone: 'work', weight: 6,
    test: (m, t) => m.shots < t.shotsFew && m.xgPerShot != null && m.xgPerShot >= t.qualityHigh,
    title: 'Des occasions dangereuses, mais trop rares.',
    text: 'Quand votre équipe tire, c’est souvent depuis une bonne position. Elle y parvient encore peu.',
    why: (m) => `${fr(m.shots, 0)} tirs par match seulement, pour ${fr(m.xgPerShot, 2)} but attendu par tir.`,
    show: (m) => [SH(m), Q(m), XG(m)],
  },
  {
    id: 'direct_play', axis: 'transitions_off', tone: 'strength', weight: 4,
    test: (m, t) => m.territory != null && m.territory <= t.territoryLow && m.xg >= t.xgHigh,
    title: 'Peu de territoire, beaucoup de danger.',
    text: 'Votre équipe joue peu dans le camp adverse mais s’y montre dangereuse.',
    why: (m) => `${pct(m.territory)} du temps dans le camp adverse et pourtant ${fr(m.xg, 2)} buts attendus par match.`,
    hypothesis: 'Un jeu direct semble lui convenir : c’est une piste à confirmer sur le terrain.',
    show: (m) => [T(m), XG(m), Q(m)],
  },
  {
    id: 'transition_risk', axis: 'repli', tone: 'work', weight: 7,
    test: (m, t) => m.territory != null && m.territory >= t.territoryHigh && m.xgAg >= t.xgAgHigh,
    title: 'Vous dominez, mais vous concédez du danger.',
    text: 'Malgré un jeu installé chez l’adversaire, celui-ci obtient des occasions importantes.',
    why: (m) => `${pct(m.territory)} du temps dans le camp adverse, mais ${fr(m.xgAg, 2)} buts attendus concédés par match.`,
    hypothesis: 'Cela peut venir des transitions défensives. C’est une hypothèse : à vérifier en observant les pertes de balle.',
    show: (m) => [T(m), XGA(m), { label: 'Tirs subis', value: fr(m.shotsAg, 0) }],
  },
  {
    id: 'box_protection', axis: 'defense_surface', tone: 'work', weight: 8,
    test: (m, t) => m.oppDanger >= t.oppDangerShots,
    title: 'L’adversaire tire trop près de votre but.',
    text: 'Beaucoup de tirs adverses partent de l’axe de la surface.',
    why: (m) => `${fr(m.oppDanger, 0)} tirs adverses proches du but par match.`,
    show: (m) => [{ label: 'Tirs proches', value: fr(m.oppDanger, 0) }, XGA(m), { label: 'Tirs subis', value: fr(m.shotsAg, 0) }],
  },
  {
    id: 'corners_against', axis: 'corners_def', tone: 'work', weight: 6,
    test: (m, t) => m.oppCornerShots >= t.oppCornerShots,
    title: 'Les corners adverses créent du danger.',
    text: 'L’adversaire obtient régulièrement des occasions sur corner.',
    why: (m) => `${fr(m.oppCornerShots, 0)} tirs adverses sur corner par match (${fr(m.oppCornerXg, 2)} but attendu).`,
    show: (m) => [{ label: 'Tirs sur corner', value: fr(m.oppCornerShots, 0) }, { label: 'Danger corner', value: fr(m.oppCornerXg, 2) }, XGA(m)],
  },
  {
    id: 'high_press', axis: 'pressing', tone: 'strength', weight: 3,
    test: (m, t) => m.pressShots >= t.pressShots,
    title: 'Vos récupérations hautes créent des occasions.',
    text: 'Plusieurs tirs suivent une récupération dans le camp adverse.',
    why: (m) => `${fr(m.pressShots, 0)} tirs par match après une récupération haute.`,
    hypothesis: 'Votre pressing semble porter ses fruits : un point fort à consolider.',
    show: (m) => [{ label: 'Après pressing', value: fr(m.pressShots, 0) }, XG(m), SH(m)],
  },
  {
    id: 'fragile_results', axis: 'equilibre', tone: 'context', weight: 5, windowOnly: true,
    test: (m, t) => m.points >= t.pointsGood && m.xgDiff <= -t.xgDiffGap,
    title: 'De bons résultats, à consolider.',
    text: 'Vos résultats sont meilleurs que le rapport des occasions ne le laisserait attendre.',
    why: (m) => `${fr(m.points, 1)} point par match, alors que l’adversaire se crée davantage de danger (${fr(m.xgDiff, 2)} but attendu d’écart).`,
    hypothesis: 'Ces résultats sont peut-être fragiles. Rien ne dit qu’ils le sont : c’est un point de vigilance.',
    show: (m) => [{ label: 'Points / match', value: fr(m.points, 1) }, XG(m), XGA(m)],
  },
  {
    id: 'unlucky_results', axis: 'consolidation', tone: 'context', weight: 5, windowOnly: true,
    test: (m, t) => m.points <= t.pointsBad && m.xgDiff >= t.xgDiffGap,
    title: 'Les résultats ne reflètent pas vos occasions.',
    text: 'Votre équipe crée plus de danger que ses adversaires, sans que le score suive.',
    why: (m) => `${fr(m.points, 1)} point par match malgré +${fr(m.xgDiff, 2)} but attendu d’écart en votre faveur.`,
    hypothesis: 'Mieux vaut sans doute consolider que modifier profondément le jeu.',
    show: (m) => [{ label: 'Points / match', value: fr(m.points, 1) }, XG(m), XGA(m)],
  },
];

export type Solidity = 'ponctuelle' | 'emergente' | 'persistante';
export const SOLIDITY_LABELS: Record<Solidity, string> = {
  ponctuelle: 'Observation ponctuelle', emergente: 'Tendance émergente', persistante: 'Tendance persistante',
};
export interface Finding {
  rule: string; axis: string; axisLabel: string; axisHint: string; tone: Tone;
  title: string; text: string; why: string; hypothesis: string | null;
  solidity: Solidity; fired: number; matches: number; metrics: { label: string; value: string }[];
}
export type WindowId = 'last' | 'last5' | 'season';
export interface Diagnosis {
  window: WindowId; matches: number; enough: boolean; reason: string | null;
  primary: Finding | null; secondary: Finding[]; averages: Metrics | null;
}

export const analysable = (m: MatchInput, t: Thresholds) => m.stats.shotsTotal >= t.minShots;

/** Diagnostic d'une liste de rencontres (ordre chronologique). `disabled` : règles coupées par l'administrateur. */
export function diagnose(all: MatchInput[], window: WindowId, t: Thresholds = DEFAULT_THRESHOLDS, disabled: string[] = []): Diagnosis {
  const ok = all.filter((m) => analysable(m, t));
  const list = window === 'last' ? ok.slice(-1) : window === 'last5' ? ok.slice(-5) : ok;
  if (!list.length) {
    return {
      window, matches: 0, enough: false, primary: null, secondary: [], averages: null,
      reason: all.length ? `Pas assez de tirs relevés pour analyser (${t.minShots} minimum par match).` : 'Aucune rencontre enregistrée pour le moment.',
    };
  }
  const per = list.map(metricsOf), avg = average(per);
  const scored: { f: Finding; score: number }[] = [];
  for (const r of RULES) {
    if (disabled.includes(r.id)) continue;
    if (r.windowOnly && list.length < 3) continue;
    if (!r.test(avg, t)) continue;
    const fired = r.windowOnly ? list.length : per.filter((m) => r.test(m, t)).length;
    if (!fired) continue;
    let solidity: Solidity = 'ponctuelle';
    if (window !== 'last' && list.length > 1) {
      if (fired >= t.persistMatches && avg.rawShots >= t.persistShots) solidity = 'persistante';
      else if (fired >= t.emergeMatches) solidity = 'emergente';
    }
    const ax = axisOf(r.axis) ?? AXES[0];
    const factor = solidity === 'persistante' ? 2 : solidity === 'emergente' ? 1.5 : 1;
    scored.push({
      score: r.weight * factor * (r.tone === 'strength' ? 0.5 : 1),
      f: {
        rule: r.id, axis: r.axis, axisLabel: ax.label, axisHint: ax.hint, tone: r.tone, title: r.title, text: r.text,
        why: r.why(avg), hypothesis: r.hypothesis ?? null, solidity, fired, matches: list.length, metrics: r.show(avg),
      },
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return { window, matches: list.length, enough: true, reason: null, primary: scored[0]?.f ?? null, secondary: scored.slice(1, 3).map((s) => s.f), averages: avg };
}

/** Boucle de progression : compare un indicateur avant et depuis le travail d'un axe. Jamais de lien de cause affirmé. */
export interface Progress {
  axis: string; axisLabel: string; indicatorLabel: string; sessions: number; since: string;
  before: number | null; after: number | null; matchesBefore: number; matchesAfter: number;
  trend: 'better' | 'worse' | 'stable' | 'unknown'; message: string;
}
export function progress(all: MatchInput[], trainings: { date: string; axes: string[] }[], t: Thresholds = DEFAULT_THRESHOLDS): Progress[] {
  const ok = all.filter((m) => analysable(m, t));
  const out: Progress[] = [];
  for (const ax of AXES) {
    const ses = trainings.filter((s) => s.axes.includes(ax.id)).sort((a, b) => a.date.localeCompare(b.date));
    if (!ses.length) continue;
    const since = ses[0].date;
    const b = ok.filter((m) => m.date < since).slice(-5).map(metricsOf), a = ok.filter((m) => m.date > since).map(metricsOf);
    const val = (l: Metrics[]) => l.length ? (average(l)[ax.indicator as keyof Metrics] as number | null) : null;
    const before = val(b), after = val(a);
    let trend: Progress['trend'] = 'unknown', message: string;
    const lower = ax.label.charAt(0).toLowerCase() + ax.label.slice(1);
    if (before == null || after == null) {
      message = a.length ? 'Aucune rencontre analysée avant ce travail : la comparaison n’est pas possible.' : 'Les prochaines rencontres permettront d’observer une éventuelle évolution.';
    } else {
      const delta = (after - before) * (ax.better === 'up' ? 1 : -1), scale = Math.max(Math.abs(before), 0.2);
      trend = delta > 0.1 * scale ? 'better' : delta < -0.1 * scale ? 'worse' : 'stable';
      const confirm = a.length < 2 ? ' Un seul match depuis : c’est trop tôt pour conclure.' : '';
      message = trend === 'better'
        ? `Depuis que vous travaillez « ${lower} », l’indicateur associé évolue favorablement. C’est encourageant et à confirmer lors des prochaines rencontres : le niveau des adversaires peut aussi l’expliquer.${confirm}`
        : trend === 'worse'
          ? `Depuis que vous travaillez « ${lower} », l’indicateur associé n’a pas encore progressé. Le contexte des matchs peut l’expliquer : à suivre sur les prochaines rencontres.${confirm}`
          : `Depuis que vous travaillez « ${lower} », l’indicateur associé reste stable.${confirm}`;
    }
    out.push({ axis: ax.id, axisLabel: ax.label, indicatorLabel: ax.indicatorLabel, sessions: ses.length, since, before, after, matchesBefore: b.length, matchesAfter: a.length, trend, message });
  }
  return out;
}

/** Ressenti du coach confronté aux données, sans jugement. */
export interface Feeling { dominated: 'yes' | 'no'; chances: 'yes' | 'no'; deserved: 'yes' | 'no' }
export function compareFeeling(f: Feeling, s: MatchStats, t: Thresholds = DEFAULT_THRESHOLDS) {
  const lines: { question: string; feeling: string; data: string; agree: boolean | null }[] = [];
  const yn = (v: string) => (v === 'yes' ? 'Oui' : 'Non');
  const terr = s.territory.pctOpp;
  const dom = terr != null ? terr >= 0.55 : s.shotsTotal ? s.us.xg > s.them.xg : null;
  lines.push({
    question: 'Avez-vous dominé ?', feeling: yn(f.dominated),
    data: terr != null ? `${pct(terr)} du temps renseigné dans le camp adverse.` : s.shotsTotal ? `Buts attendus : ${fr(s.us.xg, 2)} contre ${fr(s.them.xg, 2)}.` : 'Aucune donnée relevée.',
    agree: dom == null ? null : dom === (f.dominated === 'yes'),
  });
  const ch = s.us.located ? s.us.xg >= t.xgLow : null;
  lines.push({
    question: 'Avez-vous créé suffisamment d’occasions ?', feeling: yn(f.chances),
    data: s.us.shots ? `${s.us.shots} tir(s) pour ${fr(s.us.xg, 2)} but(s) attendu(s).` : 'Aucun tir relevé pour votre équipe.',
    agree: ch == null ? null : ch === (f.chances === 'yes'),
  });
  const exp = s.xgDiff > t.xgDiffGap ? 'W' : s.xgDiff < -t.xgDiffGap ? 'L' : 'D';
  lines.push({
    question: 'Votre équipe a-t-elle mérité ce résultat ?', feeling: yn(f.deserved),
    data: `Score ${s.us.goals} — ${s.them.goals}, buts attendus ${fr(s.us.xg, 2)} — ${fr(s.them.xg, 2)}.`,
    agree: s.shotsTotal ? (exp === s.result) === (f.deserved === 'yes') : null,
  });
  return lines;
}
