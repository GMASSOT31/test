import type { Origin, Outcome, Zone, XgCoefficients } from './types';

export const CATEGORIES: { id: string; label: string; periods: number; minutes: number }[] = [
  { id: 'U11', label: 'U11', periods: 2, minutes: 25 },
  { id: 'U13', label: 'U13', periods: 2, minutes: 30 },
  { id: 'U14', label: 'U14 / U15', periods: 2, minutes: 40 },
  { id: 'U17', label: 'U17 / U18', periods: 2, minutes: 45 },
  { id: 'SEN_D', label: 'Seniors district', periods: 2, minutes: 45 },
  { id: 'SEN_R', label: 'Seniors régional', periods: 2, minutes: 45 },
];
export const categoryOf = (id: string) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[2];

export const DEFAULT_COEFFICIENTS: XgCoefficients = { penalty: 0.8, close: 0.4, box_good: 0.25, box_tight: 0.1, outside: 0.05 };

export const ZONE_LABELS: Record<Zone, string> = {
  close: 'Très près, dans l’axe', box_good: 'Surface, angle favorable', box_tight: 'Surface, angle fermé',
  outside: 'Hors surface', penalty: 'Penalty', unknown: 'Position inconnue',
};
export const OUTCOME_LABELS: Record<Outcome, string> = {
  goal: 'But', saved: 'Arrêté', off: 'Non cadré', blocked: 'Contré', post: 'Montant', unknown: 'Je ne sais pas',
};
export const ORIGIN_LABELS: Record<Origin, string> = {
  placed: 'Attaque placée', counter: 'Contre-attaque', corner: 'Corner', fk_direct: 'Coup franc direct',
  fk_indirect: 'Coup franc indirect', penalty: 'Penalty', throw: 'Touche haute', high_recovery: 'Récupération haute',
};
export const ZONES = Object.keys(ZONE_LABELS) as Zone[];
export const OUTCOMES = Object.keys(OUTCOME_LABELS) as Outcome[];
export const ORIGINS = Object.keys(ORIGIN_LABELS) as Origin[];

/** Modules activables. `core` = toujours actifs ; les autres sont réglables par équipe et par l'administrateur. */
export const MODULES: { id: string; label: string; hint: string; def: boolean }[] = [
  { id: 'territory', label: 'Occupation territoriale', hint: 'Le parent indique aussi dans quel camp se trouve le ballon.', def: true },
  { id: 'trainings', label: 'Suivi des entraînements', hint: 'Noter les séances et suivre leurs effets.', def: true },
  { id: 'drills', label: 'Idées d’ateliers', hint: 'Des situations concrètes pour chaque axe de travail.', def: true },
  { id: 'notebook', label: 'Cahier du coach', hint: 'Notes partagées entre les coachs de l’équipe.', def: false },
  { id: 'shotmap', label: 'Carte avancée des tirs', hint: 'Filtrer les tirs par match, période et origine.', def: false },
  { id: 'objectives', label: 'Objectifs de progression', hint: 'Suivre un objectif simple de match en match.', def: false },
  { id: 'report', label: 'Bilan de match partageable', hint: 'Un résumé à envoyer aux autres éducateurs.', def: false },
  { id: 'feeling', label: 'Ressenti avant analyse', hint: 'Confronter votre impression aux données.', def: false },
];
export const MODULE_IDS = MODULES.map((m) => m.id);

export interface Axis { id: string; label: string; hint: string; indicator: string; better: 'up' | 'down'; indicatorLabel: string }
export const AXES: Axis[] = [
  { id: 'finition', label: 'Finition devant le but', hint: 'Transformer les occasions créées.', indicator: 'finishing', better: 'up', indicatorLabel: 'écart entre buts marqués et buts attendus' },
  { id: 'penetration', label: 'Pénétration dans la surface', hint: 'Créer de meilleures situations de frappe.', indicator: 'xgPerShot', better: 'up', indicatorLabel: 'qualité moyenne des occasions' },
  { id: 'production', label: 'Production offensive', hint: 'Se créer davantage d’occasions.', indicator: 'xg', better: 'up', indicatorLabel: 'buts attendus créés par match' },
  { id: 'bloc', label: 'Déséquilibrer un bloc défensif', hint: 'Transformer la domination en danger.', indicator: 'xg', better: 'up', indicatorLabel: 'buts attendus créés par match' },
  { id: 'transitions_off', label: 'Transitions offensives', hint: 'Exploiter les récupérations.', indicator: 'xg', better: 'up', indicatorLabel: 'buts attendus créés par match' },
  { id: 'repli', label: 'Repli et équilibre défensif', hint: 'Rester équilibré à la perte du ballon.', indicator: 'xgAg', better: 'down', indicatorLabel: 'buts attendus concédés par match' },
  { id: 'defense_surface', label: 'Organisation défensive', hint: 'Protéger la surface de réparation.', indicator: 'oppDanger', better: 'down', indicatorLabel: 'tirs adverses proches du but par match' },
  { id: 'corners_def', label: 'Défense sur corners', hint: 'Mieux défendre les phases arrêtées.', indicator: 'oppCornerXg', better: 'down', indicatorLabel: 'danger concédé sur corner par match' },
  { id: 'pressing', label: 'Pressing collectif', hint: 'Récupérer haut et enchaîner vite.', indicator: 'pressShots', better: 'up', indicatorLabel: 'occasions après récupération haute par match' },
  { id: 'equilibre', label: 'Rééquilibrage collectif', hint: 'Réduire l’écart entre occasions créées et concédées.', indicator: 'xgDiff', better: 'up', indicatorLabel: 'différence de buts attendus par match' },
  { id: 'consolidation', label: 'Consolider le jeu actuel', hint: 'Poursuivre sans tout modifier.', indicator: 'xgDiff', better: 'up', indicatorLabel: 'différence de buts attendus par match' },
];
export const axisOf = (id: string) => AXES.find((a) => a.id === id);

export const OBJECTIVES: { id: string; label: string; metric: string; better: 'up' | 'down'; unit: string }[] = [
  { id: 'box_shots', label: 'Tirer plus souvent depuis la surface', metric: 'boxShots', better: 'up', unit: 'tirs dans la surface' },
  { id: 'shot_quality', label: 'Améliorer la qualité des occasions', metric: 'xgPerShot', better: 'up', unit: 'buts attendus par tir' },
  { id: 'corners_against', label: 'Réduire les occasions concédées sur corner', metric: 'oppCornerShots', better: 'down', unit: 'tirs adverses sur corner' },
  { id: 'xg_against', label: 'Concéder moins d’occasions', metric: 'xgAg', better: 'down', unit: 'buts attendus concédés' },
  { id: 'territory', label: 'Jouer davantage dans le camp adverse', metric: 'territory', better: 'up', unit: '% du temps dans le camp adverse' },
];

/** Ancien questionnaire en sept questions (remplacé par celui de shared/offer.ts). Conservé pour relire les anciennes réponses. */
export const QUIZ: { id: string; q: string; a: string[] }[] = [
  { id: 'level', q: 'Quel niveau entraînez-vous ?', a: ['École de foot', 'Jeunes', 'Seniors'] },
  { id: 'after_loss', q: 'Après une défaite, savez-vous toujours ce qui doit être travaillé ?', a: ['Toujours', 'Souvent', 'Pas vraiment'] },
  { id: 'dominated', q: 'Avez-vous déjà perdu un match que vous pensiez avoir dominé ?', a: ['Oui', 'Non'] },
  { id: 'method', q: 'Comment analysez-vous vos rencontres ?', a: ['Ressenti', 'Notes', 'Vidéo', 'Statistiques'] },
  { id: 'measure', q: 'Pouvez-vous mesurer les effets de vos entraînements ?', a: ['Oui', 'Partiellement', 'Difficilement'] },
  { id: 'stats', q: 'Aimeriez-vous disposer de statistiques sans matériel coûteux ?', a: ['Oui', 'Pourquoi pas'] },
  { id: 'parent', q: 'Un parent accepterait-il de relever quelques événements pendant le match ?', a: ['Probablement', 'Je ne sais pas'] },
];

/** Message de transition entre le quiz et la page de présentation. Aucun score, aucun jugement. */
export function quizTransition(ans: Record<string, string>): string {
  const p: string[] = [];
  if (ans.dominated === 'Oui') p.push('Vous avez déjà vécu ce match dominé et pourtant perdu.');
  else p.push('Vous connaissez votre équipe.');
  if (ans.method === 'Ressenti' || ans.method === 'Notes') p.push('Vous l’analysez surtout avec votre regard d’entraîneur.');
  else if (ans.method === 'Vidéo') p.push('Vous prenez déjà le temps de revoir vos rencontres.');
  else p.push('Vous vous appuyez déjà sur des chiffres.');
  if (ans.measure === 'Oui') p.push('Il vous manque peut-être un moyen plus simple de suivre ce que vous travaillez.');
  else p.push('Mais il vous manque peut-être un moyen simple de mesurer objectivement ce que vous travaillez.');
  return p.join(' ');
}
