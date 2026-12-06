# Ākāzha : passage en production (estimation interne, non destinée au client)

Estimations d'ordre de grandeur, à confirmer avant de signer un devis. Les durées supposent le même mode de développement que la maquette.

## Formule « carte seule » (les deux offres)
| Travail | Charge estimée |
|---|---|
| Stockage partagé de la carte (aujourd'hui dans le téléphone) et lecture publique | 0,5 jour |
| Connexion sécurisée du patron (mot de passe réel, blocage après erreurs) | 0,5 jour |
| Carte de secours statique, hébergée séparément, régénérée à chaque modification | 0,5 jour |
| Allergènes et mentions obligatoires (saisie + affichage) | 0,5 jour, plus la saisie par le restaurant |
| Sauvegarde et export de la carte | 0,25 jour |
| Branchement des QR codes existants (redirection par le prestataire) et tests sur place | 0,5 jour |
| Documentation d'installation (offre Autonomie) | 0,5 jour |
| **Total** | **environ 3 jours** |

## Module de commande à table (en plus)
| Travail | Charge estimée |
|---|---|
| Synchronisation entre téléphones et écran du bar, signal sonore | 1,5 jour |
| Identification fiable des tables (QR code signé par table) | 0,5 jour |
| Commandes en double, coupures réseau, reprise après erreur | 1 jour |
| Historique des commandes, droits d'accès du personnel | 1 jour |
| Bascule automatique vers la carte de secours si le module ne répond plus | 0,5 jour |
| Essais en conditions réelles (au moins deux soirées) et corrections | 2 jours |
| **Total** | **environ 6 à 7 jours** |

## Coûts récurrents
- Hébergement Cloudflare (offre gratuite) : 0 € aux volumes d'un seul établissement, à surveiller si la commande à table est activée.
- Nom de domaine dédié, facultatif : environ 10 à 15 € par an.
- Maintenance et assistance : non chiffrées, à définir (forfait annuel ou à la demande).

## Rentabilité à vérifier
- Autonomie à 359 € pour environ 3 jours de travail : environ 120 € par jour, avant charges.
- Sérénité à 799 € : environ 3 jours + installation et accompagnement (1 à 2 jours) : 160 à 200 € par jour, avant charges.
- Si le module de commande est inclus sans supplément, la charge passe à 9 à 12 jours : les deux offres deviennent déficitaires. Le facturer à part ou le sortir du périmètre de lancement.
- La garantie de remboursement et le parrainage peuvent ramener le revenu d'une vente à zéro.

## Hors périmètre
Paiement en ligne, liaison avec la caisse, photos des plats, traduction.
