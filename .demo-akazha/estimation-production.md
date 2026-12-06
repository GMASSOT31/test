# Ākāzha : passage en production (estimation interne, non destinée au client)

Ordres de grandeur à confirmer avant de signer un devis. La maquette actuelle garde ses données dans le téléphone de celui qui teste : rien de ce qui suit n'est encore construit.

## 1. Carte seule (socle des deux offres)
| Travail | Charge estimée |
|---|---|
| Base de données persistante de la carte, lecture publique | 0,5 jour |
| Authentification sécurisée du patron (plus d'identifiant de démonstration), protection de l'administration | 0,5 jour |
| Carte de secours statique, hébergée séparément, régénérée à chaque modification | 0,5 jour |
| Allergènes, mentions de prix et de promotion obligatoires | 0,5 jour, plus la saisie par le restaurant |
| Sauvegardes et export | 0,25 jour |
| Branchement des QR codes existants (redirection par le prestataire), essais sur place | 0,5 jour |
| Documentation technique (offre Autonomie) | 0,5 jour |
| **Total** | **environ 3 jours** |

## 2. Module de commande à table (en plus)
| Travail | Charge estimée |
|---|---|
| Synchronisation entre téléphones et tablette du bar, signal sonore | 1,5 jour |
| Identification fiable des tables (QR code signé par table) | 0,5 jour |
| Commandes en double, coupures réseau, reprise après erreur | 1 jour |
| Séparation des rôles, historique des commandes | 1 jour |
| Isolation des données par établissement (utile dès le deuxième client) | 0,5 jour |
| Bascule vers la carte de secours si le module ne répond plus | 0,5 jour |
| Essais de charge et essais réels (au moins deux soirées), corrections | 2 jours |
| **Total** | **environ 7 jours** |

Socle technique possible : Supabase (base, authentification, temps réel) ou Cloudflare (Workers, Durable Objects). Le choix ne change pas sensiblement la charge.

## 3. Coûts mensuels selon l'usage (à vérifier sur les grilles tarifaires en vigueur au moment du devis)
| Scénario | Hébergement | Coût estimé |
|---|---|---|
| Carte seule, un établissement | Cloudflare Pages, offre gratuite | 0 € |
| Commande à table, un établissement (environ 60 commandes par soirée) | Offre gratuite Cloudflare ou Supabase | 0 €, avec le risque de mise en veille ou de plafond d'une offre gratuite |
| Commande à table, fiabilité exigée | Offre payante d'entrée de gamme (Cloudflare Workers ou Supabase Pro) | environ 5 à 25 € par mois, mutualisable entre établissements |
| Dix établissements sur le même socle | Une seule offre payante | environ 25 à 50 € par mois au total |
| Nom de domaine dédié (facultatif) | — | environ 1 € par mois |

## 4. Rentabilité à vérifier avant de s'engager
- Autonomie, 359 € : environ 3 jours, soit environ 120 € par jour avant charges, sans le module de commande.
- Sérénité, 799 € : environ 3 jours, plus 1 à 2 jours d'installation, de formation et de suivi, soit 160 à 200 € par jour avant charges, sans le module de commande.
- Les deux offres mentionnent le « module de commande facultatif » : s'il est livré dans le prix, la charge passe à 10 à 12 jours et l'offre devient déficitaire sur ce premier client. La charge se répartit ensuite sur les clients suivants, puisque le développement n'est fait qu'une fois.
- Maintenance à 39 € par mois : le coût technique est faible ; ce qui compte est le temps d'assistance. Une heure par mois consomme l'essentiel de la marge.
- La garantie de 30 jours et le parrainage peuvent ramener le revenu d'une vente à zéro.

## 5. Hors périmètre
Paiement en ligne, liaison avec la caisse, photos des plats, traduction.
