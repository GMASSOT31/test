// Partage d'un quiz par SMS, sans compte (lien /q#<jeton>). Intégré à Code.gs par build.cjs.
// Coupé par défaut : sans réglage « share_access », rien n'est visible et toutes les ouvertures sont refusées.
//   partage_<id>  : { kind, quizId, quizAjoute, fam, famAjoute, created, expires } ; id = empreinte du jeton
//   share_access  : { on, familles }
// Ni l'un ni l'autre n'entre dans la sauvegarde ou l'import : après une restauration, la fonction est coupée et sans aucun lien.
// Le jeton n'est jamais enregistré. Aucune réponse, aucun score, aucune progression n'est écrit : seuls des compteurs
// de fréquence, éphémères (table cache), sont tenus par lien et par famille.
var SHARE_PREFIX = 'partage_';
var SHARE_ACCESS_KEY = 'share_access';
// Pilote (décision du 28/12/2026) : famille de l'administrateur principal seulement. Appliqué par shareAllowed_ à chaque création,
// liste, ouverture et réponse : une liste de familles enregistrée, importée ou altérée n'a aucun effet.
var SHARE_PILOT = true;
var SHARE_DAYS = 7;
var SHARE_MIN_QUESTIONS = 5;
var SHARE_MAX_FAMILY = 10;
var SHARE_MAX_TOTAL = 100;
var SHARE_CREATE_PER_MIN = 5;
var SHARE_OPEN_PER_MIN = 60;
var SHARE_CHECK_PER_MIN = 120;
var SHARE_EXCLUDED = ['poker-all-in', 'poker-outs'];   // leurs images sont ajoutées par la page élève, pas par la leçon
var SHARE_GONE = "Ce lien n'est plus disponible.";     // seul message, quelle que soit la cause
var SHARE_CHANGED = 'Cette question a changé. Recommence le quiz.';

// ---------- fonctions publiques : les sept seules (toute autre fonction de ce fichier finit par _) ----------

function createQuizShare(cred, kind, quizId) {
  var me = checkAdmin_(cred), config = shareConfig_();
  if (!shareAllowed_(config, me.fam)) throw new Error("L'envoi par SMS n'est pas disponible.");
  var target = { kind: kind, quizId: quizId, fam: me.fam };
  var quiz = shareLesson_(target);
  if (!quiz) throw new Error('Leçon introuvable.');
  if (shareQuestions_(quiz).length < SHARE_MIN_QUESTIONS)
    throw new Error('Il faut au moins ' + SHARE_MIN_QUESTIONS + ' questions à choix, sans image.');
  shareLimit_('partage-creation|' + me.fam, SHARE_CREATE_PER_MIN);
  var now = Date.now();
  purgeShares_(function (link) { return !(link.expires > now) || !shareAllowed_(config, link.fam); });
  var links = list_(SHARE_PREFIX);
  if (links.filter(function (l) { return l.fam === me.fam; }).length >= SHARE_MAX_FAMILY)
    throw new Error('Tu as déjà ' + SHARE_MAX_FAMILY + ' liens actifs. Coupes-en un pour en créer un autre.');
  if (links.length >= SHARE_MAX_TOTAL) throw new Error('Trop de liens actifs pour le moment. Réessaie plus tard.');
  var token = Utilities.getUuid().replace(/-/g, '').toLowerCase();
  var id = shareId_(token);
  var expires = now + SHARE_DAYS * DAY_MS;
  PropertiesService.getScriptProperties().setProperty(SHARE_PREFIX + id, JSON.stringify({
    kind: kind, quizId: quizId, quizAjoute: quiz.ajoute || 0, fam: me.fam, famAjoute: shareFamilyDate_(me.fam), created: now, expires: expires
  }));
  return { id: id, token: token, expires: expires };
}

// questions : nombre de questions envoyables de chaque leçon proposée (« quiz:<id> » ou « builtin:<id> »), pour l'espace parents
function listQuizShares(cred) {
  var me = checkAdmin_(cred);
  if (!shareAllowed_(shareConfig_(), me.fam)) return { enabled: false, links: [] };
  var now = Date.now(), prefix = SHARE_PREFIX, questions = {}, sh = shares_();
  list_(QUIZ_PREFIX).filter(ownedBy_(me)).forEach(function (q) { questions['quiz:' + q.id] = shareQuestions_(withQids_(q)).length; });
  builtins_().filter(function (q) { return visibleBuiltin_(sh, q.id, me.fam); }).forEach(function (q) {
    questions['builtin:' + q.id] = SHARE_EXCLUDED.indexOf(q.id) >= 0 ? 0 : shareQuestions_(q).length;
  });
  var props = PropertiesService.getScriptProperties().getProperties();
  var links = Object.keys(props).filter(function (k) { return k.indexOf(prefix) === 0; })
    .map(function (k) { return { id: k.slice(prefix.length), link: parseJson_(props[k]) }; })
    .filter(function (x) { return x.link && x.link.fam === me.fam && x.link.expires > now; })
    .sort(function (a, b) { return a.link.created - b.link.created; })
    .map(function (x) { return { id: x.id, kind: x.link.kind, quizId: x.link.quizId, expires: x.link.expires }; });
  return { enabled: true, links: links, questions: questions };
}

// Possible même fonction coupée : un parent doit toujours pouvoir couper son lien.
function revokeQuizShare(cred, id) {
  var me = checkAdmin_(cred);
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) throw new Error('Lien introuvable.');
  var store = PropertiesService.getScriptProperties();
  var link = parseJson_(store.getProperty(SHARE_PREFIX + id));
  if (!link) return true;   // déjà coupé ou expiré
  if (link.fam !== me.fam) throw new Error('Lien introuvable.');
  store.deleteProperty(SHARE_PREFIX + id);
  return true;
}

// Sans compte. Réponse construite par liste blanche : ne jamais copier la question puis retirer des champs.
function openQuizShare(token) {
  var share = openShare_(token);
  shareLimit_('partage-ouverture|' + share.id, SHARE_OPEN_PER_MIN);
  return {
    titre: String(share.quiz.titre || ''),
    emoji: String(share.quiz.emoji || '📘'),
    expires: share.link.expires,
    questions: share.questions.map(function (q) {
      // ordre alphabétique : il ne dit rien de la bonne réponse (la page mélange ensuite)
      return { id: q.id, question: String(q.question), options: shareOptions_(q).sort() };
    })
  };
}

// Sans compte. Corrige UNE réponse ; n'enregistre ni réponse, ni score, ni progression.
function checkQuizShareAnswer(token, qid, reponse) {
  var share = openShare_(token);
  shareLimit_('partage-reponse|' + share.id, SHARE_CHECK_PER_MIN);
  var q = share.questions.filter(function (x) { return x.id === qid; })[0];
  if (!q || typeof reponse !== 'string' || shareOptions_(q).indexOf(reponse) < 0) throw new Error(SHARE_CHANGED);
  var correct = q.options[q.correct];   // textes comparés, pas les positions : deux options peuvent être identiques
  return { ok: reponse === correct, correct: correct, explication: typeof q.explication === 'string' ? q.explication : '' };
}

function getShareSettings(cred) { ownerOnly_(cred); return shareConfig_(); }

// Couper la fonction (ou retirer une famille) supprime aussitôt les liens concernés : ils ne revivent pas à la réactivation.
// Activer une fonction qui était coupée repart aussi de zéro : un lien resté en base par un autre chemin est supprimé.
function setShareAccess(cred, on, familles) {
  ownerOnly_(cred);
  var known = parents_().map(function (p) { return p.id; });
  if (typeof on !== 'boolean' || !Array.isArray(familles) || familles.length > MAX_FAMILIES) throw new Error("Réglage de l'envoi par SMS invalide.");
  if (SHARE_PILOT && familles.length) throw new Error("Pilote : l'envoi par SMS est réservé à la famille de l'administrateur.");
  if (familles.some(function (f) { return known.indexOf(f) < 0; })) throw new Error('Famille inconnue.');
  var wasOn = shareConfig_().on;
  var config = { on: on, familles: Array.from(new Set(familles)) };
  PropertiesService.getScriptProperties().setProperty(SHARE_ACCESS_KEY, JSON.stringify(config));
  purgeShares_(function (link) { return !wasOn || !shareAllowed_(config, link.fam); });
  return config;
}

// ---------- fonctions internes ----------

function shareConfig_() {
  var c = parseJson_(PropertiesService.getScriptProperties().getProperty(SHARE_ACCESS_KEY)) || {};
  return { on: c.on === true, familles: Array.isArray(c.familles) ? c.familles.filter(function (f) { return typeof f === 'string' && f; }) : [] };
}
// Seul contrôle d'accès par famille ('' = administrateur principal). Pendant le pilote, la liste enregistrée est ignorée.
function shareAllowed_(config, fam) { return config.on && (fam === '' || (!SHARE_PILOT && config.familles.indexOf(fam) >= 0)); }
function shareId_(token) { return hashPin_('partage', token).slice(0, 32); }

// Date de création de la famille : '' = administrateur principal (0). null = famille supprimée.
function shareFamilyDate_(fam) {
  if (fam === '') return 0;
  var p = parseJson_(PropertiesService.getScriptProperties().getProperty(PARENT_PREFIX + fam));
  return p ? p.ajoute || 0 : null;
}

// La leçon visée, si cette famille a le droit de l'envoyer : ses propres leçons, ou une leçon fournie qu'elle voit. Sinon null.
// Jamais visibleQuiz_ : il accepte tout pour l'administrateur, et les leçons partagées par d'autres.
function shareLesson_(target) {
  var id = target.quizId, store = PropertiesService.getScriptProperties();
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(id)) return null;
  if (target.kind === 'quiz') {
    var quiz = getItem_(store, QUIZ_PREFIX, id);
    return quiz && Array.isArray(quiz.questions) && (quiz.fam || '') === target.fam ? withQids_(quiz) : null;
  }
  if (target.kind !== 'builtin' || SHARE_EXCLUDED.indexOf(id) >= 0) return null;
  if (!isBuiltin_(id) || !visibleBuiltin_(target.fam ? shares_() : {}, id, target.fam)) return null;
  return builtins_().filter(function (q) { return q.id === id; })[0];
}

// Questions envoyables : à choix, sans aucune image (énoncé ou correction), hors préparations « Préparer un contrôle ».
// Une image reste lisible par son adresse après la coupure du lien : pendant le pilote, aucune n'est envoyée.
function shareQuestions_(quiz) {
  if (quiz.notions || quiz.blanc || quiz.creation) return [];
  var seen = {};
  return quiz.questions.filter(function (q) {
    if (seen[q.id]) return false;   // deux énoncés identiques sans identifiant ont la même empreinte : seul le premier compte
    seen[q.id] = true;
    return Array.isArray(q.options) && typeof q.options[q.correct] === 'string' && !q.image && !q.imageReponse && shareOptions_(q).length >= 2;
  });
}
function shareOptions_(q) { return Array.from(new Set(q.options)); }

// Tout est revérifié à chaque ouverture et à chaque réponse. Un jeton mal formé est refusé avant toute lecture ; un mauvais
// jeton n'incrémente aucun compteur, donc ne bloque jamais les bons.
function openShare_(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token)) throw new Error(SHARE_GONE);
  var id = shareId_(token);
  var link = parseJson_(PropertiesService.getScriptProperties().getProperty(SHARE_PREFIX + id));
  if (!link || !(link.expires > Date.now()) || !shareAllowed_(shareConfig_(), link.fam)) throw new Error(SHARE_GONE);
  // identifiants réutilisables : une leçon ou une famille supprimée puis recréée sous le même nom n'hérite pas du lien
  if (shareFamilyDate_(link.fam) !== link.famAjoute) throw new Error(SHARE_GONE);
  var quiz = shareLesson_(link);
  if (!quiz || (link.kind === 'quiz' && (quiz.ajoute || 0) !== link.quizAjoute)) throw new Error(SHARE_GONE);
  var questions = shareQuestions_(quiz);
  if (questions.length < SHARE_MIN_QUESTIONS) throw new Error(SHARE_GONE);
  return { id: id, link: link, quiz: quiz, questions: questions };
}

function shareLimit_(key, max) {
  var cache = CacheService.getScriptCache();
  var bucket = key + '|' + Math.floor(Date.now() / MIN_MS);
  var n = Number(cache.get(bucket) || 0);
  if (n >= max) throw new Error('Trop de demandes. Réessaie dans une minute.');
  cache.put(bucket, String(n + 1), 120);
}

// Supprime les liens pour lesquels test(lien) est vrai (expirés, leçon ou famille supprimée, fonction coupée)
function purgeShares_(test) {
  var store = PropertiesService.getScriptProperties(), props = store.getProperties();
  Object.keys(props).forEach(function (k) {
    if (k.indexOf(SHARE_PREFIX) !== 0) return;
    var link = parseJson_(props[k]);
    if (!link || test(link)) store.deleteProperty(k);
  });
}
