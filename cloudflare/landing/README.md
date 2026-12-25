# QUIZy · Page de bienvenue et accès privé

Branche `codex/landing-quizy-abc` créée depuis `main` 7f12547. Lot initialement indépendant, intégré ensuite avec la PR nº 80. La route dédiée fonctionne aussi avant connexion. Les pages élève, parents et installation gardent leurs adresses.

## Captures sur comptes fictifs

| Accroche | Mobile 390 px | Ordinateur 1 366 px |
|---|---|---|
| Quiz et contrôle | [Voir A](1-390.png) | [Voir A](1-1366.png) |
| 19 h 17 | [Voir B](2-390.png) | [Voir B](2-1366.png) |
| Transfert | [Voir C](3-390.png) | [Voir C](3-1366.png) |

Le cahier du 24 décembre et le texte extrait des trois références Library ont été lus. Les PNG d'origine n'ont pas pu être consultés visuellement. Les téléchargements signés ont renvoyé HTTP 403. Les photos du cahier et de la cuisine sont des illustrations originales générées pour ce lot. La démonstration de divisibilité est du texte HTML. Le logo blanc provient de QUIZy et la police Nunito est servie localement, avec sa licence. Aucune capture fictive du produit.

## Affectation

- `/bienvenue` utilise la liste `ACTIVE_VARIANTS` dans `cloudflare/static/bienvenue.js`, actuellement `[4]` (la maquette combinée validée). Dès que plusieurs versions sont actives, le navigateur tire uniformément au hasard et garde le choix pour cette configuration. Le stockage local conserve uniquement le numéro avec une clé dérivée des variantes actives. Aucun profil ni ciblage.
- `/bienvenue?v=1`, `/bienvenue?v=2`, `/bienvenue?v=3`, `/bienvenue?v=4` imposent la version pour cette URL, sans modifier l'affectation normale. Un paramètre inconnu revient à l'affectation normale. Utiliser ces chemins après l'hôte local ou, seulement après validation et publication, l'hôte QUIZy.
- L'URL forcée et le repli stable sur la première variante active si le stockage est indisponible sont exclus des compteurs. Le formulaire reste utilisable. Une demande issue d'une campagne entre bien dans la file d'admission.

## Mesure et limites

Dans le menu administrateur → Familles invitées → Bienvenue, chaque taux est le nombre de visites avec nouvelle demande enregistrée divisé par toutes les visites éligibles enregistrées pour cette accroche. Une visite correspond à un onglet pendant une fenêtre de 30 minutes. Le rechargement conserve son identifiant aléatoire temporaire. Une nouvelle demande compte au plus une fois par fenêtre. Aucun comptage des clics comme demandes. Le refus ultérieur ou l'expiration n'enlève rien aux totaux.

Le Worker conserve huit compteurs dans `landing_abc`, sans associer la variante à une adresse. Le jeton de visite en sessionStorage est renouvelé à la visite suivante après expiration. Sa correspondance serveur expire en 30 minutes. Ni pixel tiers ni conservation d'IP par cette fonctionnalité. Aucune donnée d'enfant demandée. La page ne charge que ses propres ressources. Les compteurs ne mesurent ni personnes uniques ni efficacité scolaire. Navigateurs multiples, robots, blocages réseau, envois tardifs, limites de débit ou onglets dupliqués peuvent biaiser le taux. Les points de collecte publics ne constituent pas une mesure antifraude. Avant publication, valider les conditions de mesure, les informations à donner et la durée de l'expérience.

## Admission

Le formulaire demande seulement l'e-mail du parent. Le serveur valide le format, un champ piège, les doublons actifs et la capacité de 100 demandes. Deux plafonds globaux par minute limitent les écritures à 120 visites et 10 soumissions. Ces limites peuvent pénaliser des demandes légitimes en cas d'afflux. Il n'y a pas de vérification automatique de la boîte mail. Vérifier le destinataire avant toute remise manuelle.

Seul le compte propriétaire voit la file via `adminData` et décide via `decideAdmission`. Un refus retire la demande. L'acceptation produit un code individuel utilisable une fois, pendant 48 h au plus et dans la limite des sept jours de la demande. Gabriel peut le révoquer. Aucun e-mail automatique. La remise passe par un canal privé choisi par Gabriel. Le lien Activer mon invitation ouvre `/parents#invitation` sans code. Le formulaire existant et `createFamily` contrôlent le code, les quotas et les identifiants. Le code général et les anciens liens de quiz invités restent distincts et fonctionnels.

File, adresses et codes sont dans le cache SQLite existant, exclus de l'export. Ils cessent d'être accessibles à l'expiration et sont purgés physiquement lors d'une écriture ultérieure du cache. Une restauration vide ce cache. Pas de nouvelle table, pas de migration. Aucun historique nominatif après consommation ou suppression. Un retour à la version précédente rend les demandes et codes de ce lot inaccessibles. Avant un retour arrière approuvé, traiter les demandes en attente sans exporter de fichier de contacts.

## Recette

Depuis la racine avec Node 24, dépendances Cloudflare, Playwright et Chromium disponibles, lancer `node cloudflare/landing/test.cjs`. Le script régénère les six captures. Pour les contrôles automatisés d'accessibilité, fournir le chemin local de axe.min.js via la variable AXE. Les tests utilisent le routeur HTTP local et SQLite en mémoire. Ne pas exécuter plusieurs builds simultanément dans le même dossier.

Trois largeurs testées, 320, 390 et 1 366 px. Les tests couvrent les trois intervalles du tirage, le rechargement, les campagnes, le stockage refusé, les deux boutons, Échap, le formulaire, les compteurs, les doublons, le refus d'un compte invité, l'acceptation par le propriétaire, l'activation côté parent, l'usage unique, la révocation, l'expiration et les anciennes routes. Axe-core 4.14.1 n'a signalé aucune violation à 390 px pour les trois variantes et leurs dialogues. Cela ne remplace pas une vérification avec VoiceOver, Safari iPhone et appareil réel.

## Hors périmètre

La version combinée annonce les variantes et le contrôle blanc des leçons créées avec Préparer un contrôle. Prévoir ultérieurement la délégation du parrainage avec quotas et révocation, puis les retours post-évaluation facultatifs, reportables et modifiables. Conserver les réponses négatives, neutres, positives et les dénominateurs complets, en distinguant absences de réponse et abandons. Une éventuelle pause ne concernera que le parcours choisi et sera réversible sans perte de progression. Aucune suspension punitive de la famille. Ne publier ni promesse d'efficacité ni statistique sociale sans preuve. L'objectif de cinq minutes concerne uniquement la préparation et reste à mesurer.

## Bilan sur 2d0f7b8

Test dédié réussi avec les six captures ci-dessus. [Douze suites historiques ciblées](tests.txt), 461 contrôles, zéro échec. Connexions, menus, familles, export, Wrangler local, profils, installation, quiz sur invitation, Enquête et Fil. La suite complète n'a pas été relancée pour ce lot. Aucun test sur la production ni envoi d'e-mail. Les seuils réels d'abus et la répartition en trafic réel restent à observer après autorisation.

## Évolution du 25 décembre 2026 : version combinée validée

La page `/bienvenue` affiche désormais la variante 4 combinant l'ouverture narrative « 19 h 17 », la photographie de géométrie, le mécanisme de maîtrise adaptative et les quatre principes scientifiques, puis un exemple de bilan clairement illustratif. Les chemins `?v=1`, `?v=2`, `?v=3` restent accessibles ; `?v=4` force la nouvelle version. Les visites ordinaires vont à la V4, avec un quatrième compteur indépendant : les anciens compteurs restent conservés. Les campagnes forcées ne sont pas comptées et le repli sans stockage reste utilisable. Pour ajouter une variante ultérieurement, ajouter une entrée à `offers`, étendre `LANDING_VARIANT_COUNT` dans `admission.js` et compléter la liste `ACTIVE_VARIANTS` seulement après validation. Les données agrégées sont conservées ; pour comparer proprement lors d'une nouvelle expérimentation, comparer les différences de compteurs à partir du démarrage, plutôt que les historiques sur des périodes différentes. Aucun changement de parcours d'admission, de données de familles ou de moteur pédagogique. Le test dédié couvre les quatre variantes, les tailles 320/390/1366 et l'historique des compteurs. Les références scientifiques portent sur les mécanismes d'apprentissage, et non une efficacité de QUIZy démontrée par essai comparatif.
