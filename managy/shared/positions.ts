// Appréciation du coach, poste par poste : questions fermées, puis ateliers ciblés. On parle du poste, jamais d'un enfant nommé.
import type { Drill } from './drills';

export const POSITIONS = [
  { id: 'gk', label: 'Gardien', of: 'du gardien' },
  { id: 'dc', label: 'Défense centrale', of: 'de la défense centrale' },
  { id: 'lat', label: 'Latéraux', of: 'des latéraux' },
  { id: 'mil', label: 'Milieux', of: 'des milieux' },
  { id: 'ail', label: 'Ailiers', of: 'des ailiers' },
  { id: 'att', label: 'Attaquants', of: 'des attaquants' },
] as const;
export type PosId = (typeof POSITIONS)[number]['id'];
export interface Obs { id: string; pos: PosId; tone: 'minus' | 'plus'; label: string }
const m = (pos: PosId, id: string, label: string): Obs => ({ id: `${pos}_${id}`, pos, tone: 'minus', label });
const p = (pos: PosId, id: string, label: string): Obs => ({ id: `${pos}_${id}`, pos, tone: 'plus', label });

export const OBSERVATIONS: Obs[] = [
  m('gk', 'relance_axe', 'Relance trop souvent dans l’axe'), m('gk', 'pied', 'En difficulté au pied sous pression'), m('gk', 'sorties', 'Hésite sur les sorties aériennes'),
  m('gk', 'placement', 'Mal placé sur les tirs'), m('gk', 'com', 'Guide peu sa défense'),
  p('gk', 'arrets', 'Décisif sur sa ligne'), p('gk', 'relance_ok', 'Relances propres'), p('gk', 'com_ok', 'Guide bien sa défense'),

  m('dc', 'profondeur', 'Prise dans son dos sur les ballons en profondeur'), m('dc', 'duels', 'Perd ses duels'), m('dc', 'alignement', 'Mal alignée'),
  m('dc', 'relance', 'Relance imprécise sous pression'), m('dc', 'marquage', 'Marquage lâche dans la surface'),
  p('dc', 'duels_ok', 'Solide dans les duels'), p('dc', 'anticipation', 'Anticipe bien'), p('dc', 'relance_ok', 'Relance propre'),

  m('lat', 'repli', 'Replis tardifs'), m('lat', 'un_contre_un', 'Débordés en un contre un'), m('lat', 'centres', 'Centres peu précis'), m('lat', 'soutien', 'Peu de soutien offensif'),
  p('lat', 'surnombre', 'Apportent le surnombre'), p('lat', 'defense_ok', 'Solides défensivement'),

  m('mil', 'pertes', 'Pertes de balle dans notre camp'), m('mil', 'orientation', 'Reçoivent sans avoir regardé avant'), m('mil', 'pressing', 'Pressing désordonné'),
  m('mil', 'couverture', 'Laissent des espaces devant la défense'), m('mil', 'vers_avant', 'Peu de passes vers l’avant'),
  p('mil', 'recup_ok', 'Récupèrent beaucoup de ballons'), p('mil', 'jeu_ok', 'Orientent bien le jeu'),

  m('ail', 'debordement', 'Ne passent pas leur vis-à-vis'), m('ail', 'derniere_passe', 'Centres ou dernières passes ratés'), m('ail', 'repli', 'Ne défendent pas à la perte'),
  m('ail', 'surface', 'Restent sur la ligne, jamais dans la surface'),
  p('ail', 'percussion_ok', 'Font des différences balle au pied'), p('ail', 'centres_ok', 'Bons centres'),

  m('att', 'finition', 'Manquent les occasions franches'), m('att', 'appels', 'Peu d’appels en profondeur'), m('att', 'dos_au_but', 'Perdent le ballon dos au but'),
  m('att', 'pressing', 'Ne gênent pas la relance adverse'), m('att', 'hors_jeu', 'Souvent hors-jeu'),
  p('att', 'finition_ok', 'Efficaces devant le but'), p('att', 'appels_ok', 'Bons appels'), p('att', 'pivot_ok', 'Bon jeu en pivot'),
];
export const obsOf = (id: string) => OBSERVATIONS.find((o) => o.id === id);

const d = (obs: string, title: string, duration: number, players: string, material: string, objective: string, organisation: string, instruction: string, success: string, variant: string): Drill =>
  ({ id: 'p-' + obs, axis: obs, title, duration, players, ages: 'U11 à seniors', material, objective, organisation, instruction, success, variant });
/** Un atelier ciblé par point à travailler. L'identifiant de l'atelier reprend celui de l'observation. */
export const POSITION_DRILLS: Drill[] = [
  d('gk_relance_axe', 'Relancer sur les côtés', 15, 'Gardien + 4 joueurs', 'Un but, 4 coupelles, ballons', 'Choisir le côté plutôt que l’axe.', 'Deux portes de coupelles sur les côtés à 20 m, un adversaire dans l’axe. Le coach annonce le côté libre au dernier moment.', 'Regarder avant de recevoir, relancer loin du pressing.', 'Huit relances sur dix dans une porte.', 'Deux adversaires qui ferment un côté au hasard.'),
  d('gk_pied', 'Le gardien, joueur de champ', 15, 'Gardien + 4 à 6 joueurs', 'Coupelles, ballons', 'Être à l’aise au pied sous pression.', 'Conservation 4 contre 2 dans un carré de 15 m, le gardien en appui obligatoire.', 'Deux touches : contrôle orienté, passe.', 'Dix passes d’affilée passant par le gardien.', 'Une touche pour le gardien.'),
  d('gk_sorties', 'Sortir sur les centres', 15, 'Gardien + 3 joueurs', 'Un but, ballons', 'Décider vite : je sors ou je reste.', 'Centres des deux côtés, un attaquant passif puis actif.', 'Annoncer « J’ai ! » et aller au bout.', 'Sept ballons captés ou boxés sur dix.', 'Deux attaquants dans la surface.'),
  d('gk_placement', 'Se placer sur la ligne du ballon', 10, 'Gardien + 2 tireurs', 'Un but, coupelles', 'Fermer l’angle avant le tir.', 'Tirs depuis cinq positions repérées ; le gardien se replace entre chaque.', 'Un pas vers le ballon, pieds posés au moment de la frappe.', 'Bien placé sur huit tirs sur dix.', 'Passe latérale avant le tir.'),
  d('gk_com', 'Le gardien commande', 15, '6 contre 4', 'Un but, chasubles', 'Guider sa défense à la voix.', 'Attaque placée contre la défense ; seul le gardien a le droit de parler.', 'Annoncer : « Sors », « Serre », « Seul ».', 'La défense réagit à chaque consigne.', 'Défense de dos au ballon au départ.'),

  d('dc_profondeur', 'Défendre le ballon dans le dos', 15, '2 défenseurs + 2 attaquants + 1 passeur', 'Un but, ballons', 'Reculer à temps sur le ballon long.', 'Le passeur joue long dès qu’il lève la tête ; les défenseurs partent sur l’appui du passeur.', 'Se mettre de trois quarts, jamais à plat.', 'Sept ballons longs sur dix repris par la défense.', 'Passeur pressé ou non : la ligne monte ou recule.'),
  d('dc_duels', 'Duels en un contre un', 10, 'Par deux', 'Mini-buts, ballons', 'Gagner le duel sans se jeter.', 'Un contre un dans un couloir de 10 m vers un mini-but.', 'Cadrer, accompagner, intervenir quand le ballon s’éloigne du pied.', 'Deux duels gagnés sur trois.', 'Attaquant lancé.'),
  d('dc_alignement', 'Monter et reculer ensemble', 15, '4 défenseurs + 3 attaquants', 'Coupelles, ballons', 'Garder une ligne à plat.', 'La ligne suit le ballon que le coach déplace ; au signal, tout le monde monte.', 'Se régler sur le défenseur central.', 'Aucun défenseur en retard sur cinq montées.', 'Ajouter le hors-jeu en jeu réel.'),
  d('dc_relance', 'Relancer sous pression', 15, '4 contre 2 puis 4 contre 3', 'Coupelles, ballons', 'Trouver le joueur libre sans dégager.', 'Sortie de balle depuis sa surface vers deux portes à 25 m.', 'S’écarter, proposer une solution courte et une longue.', 'Six sorties propres sur dix.', 'Limiter à deux touches.'),
  d('dc_marquage', 'Marquer dans la surface', 15, '3 défenseurs + 3 attaquants + 2 centreurs', 'Un but, ballons', 'Voir le ballon et son joueur.', 'Centres alternés ; chaque défenseur prend un attaquant.', 'Un bras de distance, placé entre l’attaquant et le but.', 'Aucune reprise sans opposition sur dix centres.', 'Attaquants qui croisent leurs courses.'),

  d('lat_repli', 'Revenir à la perte', 15, '4 contre 4 + 2 latéraux', 'Deux buts, chasubles', 'Replier dès la perte du ballon.', 'Le latéral monte ; au signal, le ballon change d’équipe et il doit être revenu avant le tir.', 'Sprinter vers son but, pas vers le ballon.', 'Revenu à temps quatre fois sur cinq.', 'Départ plus haut sur le terrain.'),
  d('lat_un_contre_un', 'Défendre dans le couloir', 10, 'Par deux', 'Coupelles, ballons', 'Orienter l’ailier vers la touche.', 'Un contre un dans un couloir de 8 m, ligne de fond à protéger.', 'Fermer l’intérieur, rester sur ses appuis.', 'L’ailier ne centre pas deux fois sur trois.', 'Ailier lancé avec le ballon.'),
  d('lat_centres', 'Centrer en mouvement', 15, '4 à 8 joueurs', 'Un but, coupelles, ballons', 'Centrer juste après une course.', 'Appui, course dans le couloir, centre vers deux zones marquées.', 'Lever la tête avant le dernier contrôle.', 'Six centres dans la zone sur dix.', 'Un défenseur gêne le centre.'),
  d('lat_soutien', 'Le dédoublement', 15, '6 à 9 joueurs', 'Un but, ballons', 'Offrir une solution dans le couloir.', 'Par trois : ailier fixé, le latéral dédouble et reçoit dans la course.', 'Partir quand l’ailier lève la tête.', 'Un dédoublement réussi sur deux.', 'Ajouter un défenseur.'),

  d('mil_pertes', 'Sortir du pressing', 15, '5 contre 3', 'Coupelles, chasubles', 'Garder le ballon dans notre camp.', 'Conservation dans un rectangle de 20 × 15 m ; cinq passes valent un point.', 'Se démarquer entre deux adversaires.', 'Trois séries de cinq passes en trois minutes.', 'Passer à 5 contre 4.'),
  d('mil_orientation', 'Regarder avant de recevoir', 10, 'Par quatre', 'Coupelles de couleur, ballons', 'Prendre l’information avant le contrôle.', 'Le joueur reçoit dos au jeu ; un partenaire lève une couleur derrière lui.', 'Tourner la tête avant le ballon, annoncer la couleur.', 'Neuf couleurs justes sur dix.', 'Ajouter un adversaire qui presse.'),
  d('mil_pressing', 'Presser ensemble', 15, '6 contre 4', 'Mini-buts, chasubles', 'Partir au même signal.', 'Relance adverse à quatre ; le pressing se déclenche sur la passe latérale.', 'Le plus proche sort, les autres ferment les passes.', 'Trois récupérations en cinq minutes.', 'Ajouter un relanceur.'),
  d('mil_couverture', 'Protéger l’axe', 15, '3 milieux + 4 attaquants', 'Coupelles, ballons', 'Fermer l’espace devant la défense.', 'Les attaquants cherchent une passe dans une zone axiale ; les milieux coulissent.', 'Un sort, les deux autres se resserrent.', 'Moins de deux passes dans la zone en trois minutes.', 'Ajouter un cinquième attaquant.'),
  d('mil_vers_avant', 'Jouer vers l’avant', 15, '6 contre 6', 'Trois zones, chasubles', 'Chercher la passe qui casse une ligne.', 'Trois zones ; une passe qui traverse une zone vaut un point.', 'Première intention vers l’avant.', 'Cinq passes traversantes par équipe.', 'Deux touches au milieu.'),

  d('ail_debordement', 'Un contre un sur l’aile', 15, 'Par deux', 'Un but, coupelles, ballons', 'Éliminer et enchaîner.', 'Duel dans le couloir, puis centre ou frappe.', 'Changer de rythme, attaquer le pied avant du défenseur.', 'Un duel gagné sur deux.', 'Limiter le temps à six secondes.'),
  d('ail_derniere_passe', 'Le centre en retrait', 15, '6 à 8 joueurs', 'Un but, ballons', 'Soigner la dernière passe.', 'Débordement puis passe en retrait vers deux finisseurs qui croisent.', 'Lever la tête, jouer au sol.', 'Six passes exploitables sur dix.', 'Un défenseur dans la surface.'),
  d('ail_repli', 'Défendre à la perte', 15, '5 contre 5', 'Deux buts, chasubles', 'Revenir aider son latéral.', 'Jeu réduit ; un but encaissé depuis le couloir d’un ailier non replié compte double.', 'Courir d’abord vers l’intérieur.', 'Aucun but concédé depuis son couloir.', 'Terrain plus long.'),
  d('ail_surface', 'Attaquer le second poteau', 15, '6 à 8 joueurs', 'Un but, ballons', 'Entrer dans la surface quand le ballon est de l’autre côté.', 'Centre côté opposé ; l’ailier doit finir au second poteau.', 'Partir quand le centreur arme.', 'Présent au second poteau huit fois sur dix.', 'Ajouter un défenseur.'),

  d('att_finition', 'Face-à-face et reprises', 15, 'Rotation des joueurs', 'Un but, ballons', 'Choisir sa frappe devant le but.', 'Enchaîner : face-à-face, puis reprise sur centre en retrait.', 'Regarder le gardien, frapper placé.', 'Deux buts sur trois passages.', 'Un défenseur revient de derrière.'),
  d('att_appels', 'Appels dans le dos', 15, '6 à 8 joueurs', 'Un but, coupelles', 'Proposer la profondeur.', 'Un meneur, deux attaquants qui croisent leurs courses, un défenseur.', 'Faux appel vers le ballon, puis départ dans le dos.', 'Une passe en profondeur réussie sur deux.', 'Ajouter la règle du hors-jeu.'),
  d('att_dos_au_but', 'Garder le ballon dos au but', 10, 'Par trois', 'Coupelles, ballons', 'Protéger et remiser.', 'Passe dans les pieds, un défenseur dans le dos, remise sur un soutien.', 'Utiliser son corps, jouer en une ou deux touches.', 'Huit remises propres sur dix.', 'Le défenseur peut intercepter.'),
  d('att_pressing', 'Gêner la relance', 15, '3 attaquants contre 4 relanceurs', 'Mini-buts, chasubles', 'Orienter la relance adverse.', 'Les relanceurs visent deux portes ; les attaquants ferment un côté.', 'Courir en courbe pour couper la passe.', 'Deux ballons gagnés en trois minutes.', 'Un relanceur de plus.'),
  d('att_hors_jeu', 'Partir au bon moment', 10, '4 à 6 joueurs', 'Coupelles, ballons', 'Rester en jeu au départ de la passe.', 'Une ligne de coupelles figure la défense ; départ sur le geste du passeur.', 'Courir le long de la ligne avant de plonger.', 'En jeu huit fois sur dix.', 'Un défenseur qui monte au dernier moment.'),
];
export const positionDrill = (obs: string) => POSITION_DRILLS.find((x) => x.axis === obs);

export type Review = Partial<Record<PosId, string[]>>;
/** Ne garde que des postes et des observations connus, rangés au bon poste. */
export function cleanReview(raw: unknown): Review {
  const out: Review = {}, r = (raw ?? {}) as Record<string, unknown>;
  for (const pos of POSITIONS) {
    if (!Array.isArray(r[pos.id])) continue;
    out[pos.id] = [...new Set((r[pos.id] as unknown[]).filter((x): x is string => typeof x === 'string' && obsOf(x)?.pos === pos.id))];
  }
  return out;
}
export interface PositionWork { pos: PosId; label: string; work: { obs: string; label: string; count: number }[]; strengths: { label: string; count: number }[] }
/** Ce que le coach a relevé sur ses derniers matchs appréciés : points à travailler (les plus fréquents d'abord) et points d'appui. */
export function positionWork(reviews: Review[]): PositionWork[] {
  const out: PositionWork[] = [];
  for (const pos of POSITIONS) {
    const count = new Map<string, number>();
    for (const r of reviews) for (const id of r[pos.id] ?? []) count.set(id, (count.get(id) ?? 0) + 1);
    const list = [...count].map(([id, n]) => ({ o: obsOf(id)!, n })).filter((x) => x.o).sort((a, b) => b.n - a.n);
    const work = list.filter((x) => x.o.tone === 'minus').map((x) => ({ obs: x.o.id, label: x.o.label, count: x.n }));
    const strengths = list.filter((x) => x.o.tone === 'plus').map((x) => ({ label: x.o.label, count: x.n }));
    if (work.length || strengths.length) out.push({ pos: pos.id, label: pos.label, work, strengths });
  }
  return out;
}
