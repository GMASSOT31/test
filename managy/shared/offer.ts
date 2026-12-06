// Offre commerciale, parrainage et contenus du parcours d'acquisition : une seule source pour toute l'application.
export const OFFER = {
  price: 998,              // tarif annuel grand public, en euros
  trialMatches: 5,         // matchs d'expérimentation offerts
  membershipDays: 365,     // durée d'une adhésion
  renewWindowDays: 30,     // le parrain peut reconduire à partir de 30 jours avant l'échéance
};
export const priceLabel = `${OFFER.price} €`;

/** Podcast : laisser `null` tant qu'aucun fichier n'est fourni (le lecteur reste alors invisible). */
export const PODCAST: null | { url: string; title: string; description: string; cover?: string; duration: string; source?: string } = null;

/** Visuels de public/photos/<nom>.webp (832 × 1216). Images d'illustration générées par IA le 6 décembre 2026 ; `ready: false` masque un emplacement. */
export const PHOTOS: Record<string, { ready: boolean; alt: string }> = {
  'hero-coach': { ready: true, alt: 'Un entraîneur de dos face à un terrain éclairé par les projecteurs' },
  'coach-defeat': { ready: true, alt: 'Un entraîneur seul sur son banc après une défaite' },
  'pilot-navigation': { ready: true, alt: 'Un pilote concentré devant ses instruments de navigation' },
  'basketball-revolution': { ready: true, alt: 'Un tir à trois points dans une salle de basketball' },
  'coach-training': { ready: true, alt: 'Un entraîneur explique une situation à ses joueurs' },
  'team-victory': { ready: true, alt: 'Une équipe amateur célèbre une victoire avec son entraîneur' },
  'private-coaches-circle': { ready: true, alt: 'Des entraîneurs échangent autour d’une table dans un club-house' },
  'coach-future': { ready: true, alt: 'Un entraîneur avance vers un terrain illuminé' },
};

export const QUIZ: { id: string; q: string; a: { id: string; label: string }[] }[] = [
  { id: 'joy', q: 'Qu’est-ce qui vous procure le plus de satisfaction en tant qu’entraîneur ?', a: [
    { id: 'win', label: 'Remporter un match difficile.' }, { id: 'progress', label: 'Voir mes joueurs progresser.' },
    { id: 'upset', label: 'Battre une équipe supérieure sur le papier.' }, { id: 'work', label: 'Voir mon travail à l’entraînement porter ses fruits.' }] },
  { id: 'pain', q: 'Après une défaite, quelle est votre plus grande frustration ?', a: [
    { id: 'dominated', label: 'Avoir dominé sans réussir à gagner.' }, { id: 'unclear', label: 'Ne pas comprendre ce qui a fait la différence.' },
    { id: 'repeat', label: 'Revoir les mêmes erreurs chaque week-end.' }, { id: 'prep', label: 'Avoir insuffisamment préparé mon équipe.' }] },
  { id: 'method', q: 'Comment choisissez-vous actuellement vos axes de travail à l’entraînement ?', a: [
    { id: 'feel', label: 'Mon expérience et mon ressenti.' }, { id: 'last', label: 'Les erreurs du dernier match.' },
    { id: 'staff', label: 'Les échanges avec mon staff.' }, { id: 'stats', label: 'Les statistiques que je relève.' }] },
  { id: 'priority', q: 'Si vous disposiez des outils d’analyse des clubs professionnels, qu’aimeriez-vous améliorer en priorité ?', a: [
    { id: 'attack', label: 'Mon efficacité offensive.' }, { id: 'defense', label: 'Ma solidité défensive.' },
    { id: 'tactics', label: 'Mes choix tactiques.' }, { id: 'collective', label: 'La progression de mon collectif.' }] },
  { id: 'ready', q: 'Seriez-vous prêt à consacrer quelques minutes à l’analyse de vos matchs pour mieux orienter vos entraînements ?', a: [
    { id: 'yes', label: 'Oui, absolument.' }, { id: 'simple', label: 'Oui, si l’outil est vraiment simple.' }, { id: 'proof', label: 'J’aimerais d’abord voir les résultats.' }] },
];
export function cleanAnswers(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}, r = (raw ?? {}) as Record<string, unknown>;
  for (const q of QUIZ) if (q.a.some((x) => x.id === r[q.id])) out[q.id] = r[q.id] as string;
  return out;
}
/** Quelques phrases de la page adaptées aux réponses. Aucun profil, aucun score. */
export function personalize(ans: Record<string, string>) {
  const priority: Record<string, string> = {
    attack: 'Vous souhaitez améliorer votre efficacité offensive. Découvrez comment mieux identifier les occasions que votre équipe crée et exploite réellement.',
    defense: 'Vous souhaitez renforcer votre solidité défensive. Découvrez comment analyser les situations qui mettent réellement votre équipe en difficulté.',
    tactics: 'Vous souhaitez affiner vos choix tactiques. Découvrez comment confronter vos options à ce que vos matchs montrent réellement.',
    collective: 'Vous souhaitez faire progresser votre collectif. Découvrez comment suivre, match après match, ce qui s’améliore vraiment.',
  };
  const pain: Record<string, string> = {
    dominated: 'Dominer sans gagner : c’est précisément le genre de match que la boucle XP aide à relire.',
    unclear: 'Ne pas savoir ce qui a fait la différence : c’est précisément ce que la boucle XP aide à éclaircir.',
    repeat: 'Revoir les mêmes erreurs chaque week-end : la boucle XP sert à repérer ce qui se répète vraiment.',
    prep: 'Mieux préparer son équipe commence par savoir sur quoi faire porter l’effort.',
  };
  return {
    priority: priority[ans.priority] ?? null, pain: pain[ans.pain] ?? null,
    simple: ans.ready === 'simple' ? 'Vous voulez un outil vraiment simple : deux gestes par tir, aucun calcul.' : ans.ready === 'proof' ? 'Vous voulez voir avant de croire : c’est le sens des cinq matchs d’essai.' : null,
  };
}

export const SHARE_MESSAGE = 'Salut ! Je te fais découvrir MANAGy, un outil qui permet d’analyser ses matchs et de mieux orienter ses entraînements. Grâce à mon invitation, tu peux tester gratuitement tes cinq prochains matchs et bénéficier d’une année offerte si tu souhaites continuer. Regarde ici :';

/** Événements de mesure acceptés depuis le navigateur. Aucun identifiant personnel n'y est attaché. */
export const TRACKED = ['funnel_started', 'funnel_question_answered', 'funnel_completed', 'landing_viewed', 'cta_clicked', 'faq_opened', 'signup_started', 'invitation_shared'] as const;
export const EVENT_LABELS: Record<string, string> = {
  invitation_shared: 'Invitations partagées', invitation_opened: 'Invitations ouvertes', funnel_started: 'Questionnaires commencés', funnel_completed: 'Questionnaires terminés',
  landing_viewed: 'Présentations vues', cta_clicked: 'Boutons d’activation touchés', faq_opened: 'Questions ouvertes', signup_started: 'Inscriptions commencées',
  signup_completed: 'Inscriptions terminées', trial_started: 'Expérimentations lancées', first_match_completed: 'Premier match analysé', fifth_match_completed: 'Cinquième match analysé',
  membership_confirmed: 'Adhésions confirmées', sponsorship_renewed: 'Parrainages reconduits',
};

/** Match d'exemple : sert à la démonstration de la page de présentation et au match d'exemple offert à l'inscription. */
export const EXAMPLE_MATCH = {
  opponent: 'Adversaire (exemple)',
  us: [['close', 'saved'], ['close', 'off'], ['close', 'post'], ['box_good', 'saved'], ['box_good', 'blocked'], ['box_good', 'off'], ['box_tight', 'saved'], ['outside', 'off']],
  them: [['box_good', 'goal'], ['box_good', 'saved'], ['box_tight', 'off'], ['outside', 'off']],
} as const;
