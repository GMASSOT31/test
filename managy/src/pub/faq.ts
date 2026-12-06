import { OFFER, priceLabel } from '../../shared/offer';

export type FaqCat = 'Prix et parrainage' | 'Utilisation et simplicité' | 'Football et statistiques' | 'Données et confidentialité';
export interface FaqItem { id: string; cat: FaqCat; top?: boolean; q: string; a: string[] }
const n = OFFER.trialMatches;

/** Réponses alignées sur ce que l'application fait réellement aujourd'hui. */
export const FAQ: FaqItem[] = [
  { id: 'free', cat: 'Prix et parrainage', top: true, q: 'Est-ce vraiment gratuit si j’ai été parrainé ?', a: [
    'Oui. Grâce à votre parrainage, vous bénéficiez de cinq matchs d’essai gratuits, puis d’une première année d’adhésion offerte si vous souhaitez continuer.',
    `Vous n’avez pas les ${priceLabel} du tarif annuel grand public à payer cette année.`, 'Aucune carte bancaire ne vous est demandée pour commencer.'] },
  { id: 'after', cat: 'Prix et parrainage', top: true, q: 'Que se passe-t-il après ma première année gratuite ?', a: [
    'Votre parrain peut reconduire votre parrainage. S’il choisit de le renouveler, une nouvelle année MANAGy vous est offerte.',
    'Vous êtes informé dans l’application avant l’expiration de votre accès.', 'Vous ne serez jamais facturé automatiquement.'] },
  { id: 'norenew', cat: 'Prix et parrainage', q: 'Et si mon parrain ne renouvelle pas mon parrainage ?', a: [
    'Vous pourrez bénéficier d’une nouvelle invitation valide, demander une adhésion au tarif annuel grand public ou arrêter.', 'Aucun paiement ne sera effectué sans votre accord. Vos données restent consultables et exportables.'] },
  { id: 'price', cat: 'Prix et parrainage', top: true, q: 'Combien coûte MANAGy sans parrainage ?', a: [
    `Le tarif annuel grand public est de ${priceLabel}.`, 'Vous pouvez cependant découvrir l’application gratuitement pendant cinq matchs avant de décider.',
    'Le parrainage permet aux entraîneurs recommandés par un adhérent de bénéficier d’une première année offerte.'] },
  { id: 'why', cat: 'Prix et parrainage', q: `Pourquoi offrir un outil qui coûte normalement ${priceLabel} ?`, a: [
    'MANAGy privilégie le développement par recommandation entre entraîneurs.',
    'Plutôt que de consacrer l’essentiel de nos efforts à une acquisition publicitaire massive, nous souhaitons développer une communauté de coachs qui découvrent et recommandent l’outil parce qu’ils y trouvent une véritable utilité.',
    'Le parrainage est au cœur de ce modèle.'] },
  { id: 'end', cat: 'Prix et parrainage', top: true, q: 'Et si je ne suis pas convaincu après cinq matchs ?', a: [
    'Vous arrêtez simplement. Aucun paiement ne vous aura été demandé. Aucune résiliation complexe ne sera nécessaire.',
    'Nous préférons que vous poursuiviez parce que MANAGy vous apporte quelque chose, et non parce que vous êtes engagé financièrement.'] },
  { id: 'invite', cat: 'Prix et parrainage', q: 'Puis-je inviter d’autres entraîneurs ?', a: [
    'Une fois votre adhésion confirmée, vous disposez d’un lien personnel pour recommander MANAGy à d’autres entraîneurs.',
    'Ils pourront à leur tour découvrir l’application et bénéficier des conditions de parrainage.', 'Votre rôle est de partager un outil que vous trouvez utile, pas de devenir commercial : il n’y a ni commission ni rémunération.'] },

  { id: 'digital', cat: 'Utilisation et simplicité', top: true, q: 'Je ne suis pas très à l’aise avec les outils numériques. Est-ce pour moi ?', a: [
    'Absolument. MANAGy a précisément été pensé pour les entraîneurs qui souhaitent se concentrer sur le football plutôt que sur l’informatique.',
    'Les interfaces privilégient les boutons simples, les illustrations et les informations immédiatement compréhensibles.', 'Vous n’avez aucune compétence informatique particulière à acquérir.'] },
  { id: 'time', cat: 'Utilisation et simplicité', top: true, q: 'Est-ce que MANAGy va me prendre beaucoup de temps ?', a: [
    'MANAGy est conçu pour s’intégrer à votre fonctionnement habituel. L’objectif n’est pas de vous ajouter des heures de travail administratif.',
    'Un tir se relève en deux gestes : on touche le terrain, on choisit le résultat. La lecture des résultats est synthétique, et vous choisissez ensuite le niveau de détail à explorer.',
    'Le temps réel nécessaire dépend du nombre d’événements relevés et de la précision recherchée.'] },
  { id: 'alone', cat: 'Utilisation et simplicité', q: 'Je suis seul à gérer mon équipe. Comment puis-je observer le match et saisir les données ?', a: [
    'Vous n’êtes pas obligé de tout relever vous-même. Avant le match, vous pouvez envoyer un simple lien à un parent ou à un adjoint : il relève les tirs depuis son téléphone, sans compte ni installation.',
    'Vous pouvez aussi saisir vous-même, puis compléter ou corriger après la rencontre.', 'L’objectif est de vous aider à entraîner, pas de vous empêcher de suivre le jeu.'] },
  { id: 'phone', cat: 'Utilisation et simplicité', top: true, q: 'Est-ce utilisable sur mon téléphone ?', a: [
    'Oui, MANAGy est une application web conçue en priorité pour les smartphones. Elle est accessible depuis un navigateur récent, notamment sur iPhone et Android, ainsi que sur tablette et ordinateur.',
    'Vous pouvez ajouter MANAGy à l’écran d’accueil de votre téléphone pour y accéder comme à une application classique, selon les possibilités de votre appareil.'] },
  { id: 'store', cat: 'Utilisation et simplicité', q: 'Dois-je télécharger une application sur l’App Store ou Google Play ?', a: [
    'Non. MANAGy est accessible directement depuis votre navigateur. Vous ouvrez votre invitation et vous pouvez commencer sans passer par un magasin d’applications.',
    'Pour l’ajouter à votre écran d’accueil : ouvrez le menu de votre navigateur, puis « Ajouter à l’écran d’accueil ».'] },
  { id: 'offline', cat: 'Utilisation et simplicité', q: 'Et si je n’ai pas une bonne connexion au bord du terrain ?', a: [
    'La saisie du match fonctionne sans connexion. Une fois la page du match ouverte avec du réseau, les tirs, les buts et le chronométrage sont enregistrés sur le téléphone, puis envoyés automatiquement dès que la connexion revient, sans doublon.',
    'Une connexion reste nécessaire pour ouvrir le match la première fois et pour consulter vos analyses.'] },
  { id: 'gear', cat: 'Utilisation et simplicité', q: 'Ai-je besoin d’une caméra, d’un GPS ou de matériel coûteux ?', a: [
    'Non. Les analyses reposent sur le relevé des tirs à la main. Un smartphone et des observations suffisent pour commencer.', 'Vous n’avez pas besoin d’investir dans une infrastructure comparable à celle d’un club professionnel.'] },
  { id: 'staff', cat: 'Utilisation et simplicité', q: 'Puis-je utiliser MANAGy avec mon adjoint ?', a: [
    'Oui. Depuis vos réglages, vous invitez un co-coach dans votre équipe : il crée son propre compte et retrouve les mêmes matchs, les mêmes analyses et le cahier partagé.',
    'Il ne peut ni supprimer l’équipe ni inviter à son tour. Chacun garde ses identifiants : inutile de partager les vôtres.'] },

  { id: 'maths', cat: 'Football et statistiques', top: true, q: 'Dois-je être bon en mathématiques ou en statistiques ?', a: [
    'Non. Les calculs sont effectués par MANAGy. Votre rôle consiste à observer les événements du match et à utiliser les informations qui vous sont présentées.',
    'Les indicateurs sont accompagnés d’explications en langage courant. Vous n’avez pas besoin de connaître les formules des xG ou des XP pour commencer.'] },
  { id: 'level', cat: 'Football et statistiques', q: 'Est-ce adapté à mon niveau de compétition ?', a: [
    'MANAGy a été pensé pour rendre l’analyse sportive accessible aux entraîneurs amateurs. District, régional ou autre : l’objectif reste le même, mieux comprendre la performance de votre équipe.',
    'Les catégories U11 à seniors sont proposées, avec des durées de match préréglées et modifiables. Le modèle statistique est aujourd’hui le même pour toutes : la pertinence des analyses dépend des données relevées et du contexte de votre compétition.'] },
  { id: 'ai', cat: 'Football et statistiques', q: 'L’intelligence artificielle va-t-elle me dire comment entraîner ?', a: [
    'Non. Vous restez entièrement responsable de vos décisions sportives et pédagogiques. MANAGy vous aide à identifier des axes de réflexion et à mieux interpréter certaines données.',
    'Il ne remplace ni votre expérience, ni votre connaissance des joueurs, ni votre philosophie de jeu. Ses diagnostics reposent sur des règles d’analyse transparentes, que vous pouvez accepter ou écarter.',
    'MANAGy ne vous apprend pas à entraîner. Il vous aide à savoir quoi entraîner.'] },
  { id: 'reliable', cat: 'Football et statistiques', q: 'Les statistiques sont-elles vraiment fiables dans le football amateur ?', a: [
    'Une statistique n’est pertinente que si les observations qui l’alimentent sont suffisamment fiables. MANAGy ne prétend pas disposer de tous les capteurs et moyens d’observation des clubs professionnels.',
    'Il vous aide à structurer les données accessibles à votre niveau. Les indicateurs sont des aides à l’interprétation, pas des vérités absolues : le croisement des observations, des tendances et de votre expérience reste essentiel.'] },
  { id: 'xgxp', cat: 'Football et statistiques', q: 'Que signifient les xG et les XP ?', a: [
    'Les xG, ou Expected Goals (buts attendus), estiment la probabilité qu’une occasion se transforme en but, selon l’endroit et la situation du tir.',
    'Les XP, ou Expected Points (points attendus), estiment le nombre de points qu’une équipe pouvait espérer au vu des occasions des deux équipes.',
    'Ce sont des indicateurs connus du football professionnel, que MANAGy vous présente sous une forme visuelle. Vous n’avez pas à réaliser les calculs vous-même.'] },
  { id: 'win', cat: 'Football et statistiques', q: 'MANAGy va-t-il me faire gagner davantage de matchs ?', a: [
    'Aucun logiciel ne peut garantir une victoire. Le football dépend de nombreux facteurs, dont le talent, la préparation, les choix tactiques, les circonstances et l’incertitude propre au sport.',
    'L’objectif de MANAGy est de vous aider à prendre des décisions mieux informées et à orienter vos entraînements avec davantage de précision.'] },

  { id: 'privacy', cat: 'Données et confidentialité', q: 'Mes données sont-elles visibles par les autres entraîneurs ?', a: [
    'Non. Vos données sportives restent privées : seuls les coachs que vous invitez dans votre équipe y accèdent.',
    'Votre parrain ne voit que votre prénom, la date de votre adhésion et le statut de votre parrainage. Il n’a accès ni à vos analyses, ni à vos choix, ni à vos matchs.',
    'MANAGy n’enregistre aucun nom de joueur, aucune photo, aucune donnée médicale.'] },
];
export const FAQ_CATS: FaqCat[] = ['Prix et parrainage', 'Utilisation et simplicité', 'Football et statistiques', 'Données et confidentialité'];
export const trialLabel = `${n} matchs`;
