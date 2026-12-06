import { priceLabel, OFFER } from '../../shared/offer';

const H = ({ children }: { children: React.ReactNode }) => <h2 className="title mt-8 text-2xl">{children}</h2>;
const P = ({ children }: { children: React.ReactNode }) => <p className="mt-3 leading-relaxed text-mute">{children}</p>;
export default function Privacy({ go }: { go: (to: string) => void }) {
  return <main className="mx-auto max-w-xl px-6 py-8">
    <button className="text-sm font-semibold text-mute" onClick={() => history.length > 1 ? history.back() : go('/decouvrir')}>‹ Retour</button>
    <div className="display mt-4 text-2xl text-accent">MANAGy</div>
    <h1 className="title mt-2 text-4xl">Confidentialité et conditions</h1>
    <H>Ce que MANAGy enregistre</H>
    <P>Pour votre compte : votre prénom ou nom, votre adresse e-mail et un mot de passe (conservé sous forme d’empreinte). Pour votre équipe : son nom, sa catégorie, vos matchs, les tirs relevés, vos séances et vos notes.</P>
    <P>MANAGy n’enregistre aucun nom de joueur, aucune photographie, aucune donnée médicale. Les statistiques sont collectives.</P>
    <H>Qui voit quoi</H>
    <P>Vos données sportives ne sont visibles que par les coachs que vous invitez dans votre équipe. Votre parrain voit uniquement votre prénom, la date de votre adhésion et le statut de votre parrainage. La personne qui relève un match avec un lien d’observation n’accède qu’à ce match, pendant 48 heures.</P>
    <P>Les tirs relevés, rendus anonymes et regroupés toutes équipes confondues, peuvent servir à améliorer le modèle statistique.</P>
    <H>Mesure du parcours</H>
    <P>La page de présentation compte de façon anonyme les étapes franchies (questionnaire, lecture, inscription), sans cookie publicitaire, sans identifiant de personne et sans outil tiers.</P>
    <H>Vos droits</H>
    <P>Depuis vos réglages, vous pouvez exporter les données de votre équipe et supprimer celle-ci. Pour supprimer votre compte ou exercer vos droits d’accès et de rectification, adressez-vous à la personne qui administre MANAGy.</P>
    <H>Conditions de l’offre</H>
    <P>L’expérimentation porte sur {OFFER.trialMatches} matchs terminés et analysés ; elle est gratuite et sans carte bancaire. L’adhésion annuelle grand public est de {priceLabel}. Avec un parrainage valide, la première année est offerte, et peut être reconduite chaque année si le parrain renouvelle son parrainage.</P>
    <P>Aucun paiement n’est prélevé automatiquement : toute adhésion payante fait l’objet d’une demande explicite de votre part. Vous pouvez arrêter à tout moment ; vos données restent consultables et exportables.</P>
    <P>Les buts attendus et les points attendus sont des estimations issues d’un modèle simplifié. Ce sont des aides à la réflexion, pas des mesures scientifiques ni des garanties de résultat.</P>
  </main>;
}
