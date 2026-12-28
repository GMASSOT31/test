// Quiz reçu par SMS, sans compte (/q#<jeton>). Le serveur envoie les questions seules, puis corrige chaque réponse.
// Tout reste dans cet onglet (sessionStorage) : ni session d'élève ou de parent, ni score ou réponse enregistrés ailleurs.
(function () {
  'use strict';
  var CLE = 'quizy-partage', PAR_PARTIE = 10, DELAI = 15000;
  var zone = document.getElementById('quiz');
  // S = { jeton, quiz, partie } ; partie = { liste, i, bons, choix (réponse envoyée, pas encore corrigée), fait: { r, o } }
  var S = null, tour = 0;

  function lire() { try { return JSON.parse(sessionStorage.getItem(CLE)); } catch (e) { return null; } }
  function garder() { try { sessionStorage.setItem(CLE, JSON.stringify(S)); } catch (e) { /* stockage interdit : la partie reste en mémoire */ } }
  function oublier() { S = null; try { sessionStorage.removeItem(CLE); } catch (e) { /* rien à effacer */ } }

  // Texte uniquement : les contenus passent par append(), jamais par du HTML
  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'onclick') el.addEventListener('click', v); else el.setAttribute(k, v === true ? '' : v);
    });
    Array.prototype.slice.call(arguments, 2).flat().forEach(function (c) { if (c != null) el.append(c); });
    return el;
  }
  function btn(texte, cls, fn) { return h('button', { type: 'button', class: ('btn ' + cls).trim(), onclick: fn }, texte); }
  function monte(cls, contenu, focus) {
    tour++;   // une réponse du serveur arrivée après un changement d'écran est ignorée
    zone.replaceChildren(h('div', { class: 'ecran ' + cls }, contenu));
    window.scrollTo(0, 0);
    if (focus) focus.focus({ preventScroll: true });
  }
  function melange(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var k = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[k]; a[k] = t; }
    return a;
  }

  // Appel serveur avec délai maximal. suite(erreur, valeur) n'est appelée qu'une fois, et seulement si l'écran n'a pas changé.
  function appel(fn, args, suite) {
    var moi = ++tour, fini = false;
    var une = function (err, v) { if (fini) return; fini = true; clearTimeout(minuteur); if (moi === tour) suite(err, v); };
    var minuteur = setTimeout(function () { une('NetworkError'); }, DELAI);
    var run = google.script.run
      .withSuccessHandler(function (v) { une(null, v); })
      .withFailureHandler(function (e) { une(String(e && e.message || 'NetworkError')); });
    run[fn].apply(null, args);
  }
  var reseau = function (e) { return /^NetworkError/.test(e); };
  var perduPour = function (e) { return /plus disponible/.test(e); };

  function perdu() {
    oublier();
    var titre = h('h1', { tabindex: '-1' }, "Ce lien n'est plus disponible");
    monte('centre vide', [h('span', { class: 'emo', 'aria-hidden': 'true' }, '⏳'), titre, h('p', {}, "Demande un nouveau lien à la personne qui te l'a envoyé.")], titre);
  }
  function panne(message, reessayer) {
    var r = reseau(message), b = btn('Réessayer', '', reessayer);
    monte('centre vide', [h('span', { class: 'emo', 'aria-hidden': 'true' }, r ? '📡' : '⏳'), h('h1', {}, r ? 'Pas de connexion' : 'Un instant…'),
      h('p', { class: 'faits', role: 'alert' }, r ? 'Vérifie ton réseau, puis réessaie.' : message), b], b);
  }
  function modifie() {
    var b = btn('Recommencer', '', function () { S.partie = null; ouvrir(true); });
    monte('centre vide', [h('span', { class: 'emo', 'aria-hidden': 'true' }, '✏️'), h('h1', {}, "Ce quiz vient d'être modifié"),
      h('p', { class: 'faits', role: 'alert' }, 'Recommence avec la nouvelle version.'), b], b);
  }

  // La partie gardée correspond-elle encore aux questions du serveur ?
  function memeQuiz(liste, questions) {
    var cle = function (q) { return JSON.stringify([q.id, q.question, q.options.slice().sort()]); };
    var connues = questions.map(cle);
    return liste.every(function (q) { return connues.indexOf(cle(q)) >= 0; });
  }
  function ouvrir(direct) {
    monte('centre vide', [h('p', { class: 'faits', role: 'status' }, 'Ouverture du quiz…')]);
    appel('openQuizShare', [S.jeton], function (err, quiz) {
      if (err) return perduPour(err) ? perdu() : panne(err, function () { ouvrir(direct); });
      S.quiz = quiz;
      if (S.partie && !memeQuiz(S.partie.liste, quiz.questions)) S.partie = null;
      garder();
      if (direct) nouvelle();
      else if (S.partie && S.partie.i >= S.partie.liste.length) bilan();
      else accueil();
    });
  }

  function accueil() {
    var n = S.quiz.questions.length, enCours = !!S.partie;
    var go = btn(enCours ? '▶ Continuer' : "▶ C'est parti !", 'large', enCours ? question : nouvelle);
    // ?v=4 : présentation pour les parents, sans mesure de visite
    var infos = h('p', { class: 'avis', id: 'infos', hidden: true }, 'QUIZy aide les enfants à réviser leurs leçons avec des quiz. ',
      h('a', { href: '/bienvenue?v=4', target: '_blank', rel: 'noopener noreferrer' }, 'Présentation pour les parents'));
    var quoi = h('button', { type: 'button', class: 'linkish', 'aria-expanded': 'false', 'aria-controls': 'infos', onclick: function () {
      infos.hidden = !infos.hidden;
      quoi.setAttribute('aria-expanded', String(!infos.hidden));
    } }, "C'est quoi QUIZy ?");
    monte('centre', [h('span', { class: 'emo', 'aria-hidden': 'true' }, S.quiz.emoji), h('h1', {}, S.quiz.titre),
      h('p', { class: 'faits' }, n > PAR_PARTIE ? PAR_PARTIE + ' questions, tirées au sort parmi ' + n : n + ' questions'), go,
      h('p', { class: 'rassure' }, 'Sans compte. Ton score reste sur ce téléphone.'), h('div', { class: 'pied' }, quoi, infos)], go);
  }

  function nouvelle() {
    S.partie = { liste: melange(S.quiz.questions).slice(0, PAR_PARTIE).map(function (q) { return { id: q.id, question: q.question, options: melange(q.options) }; }),
      i: 0, bons: 0, choix: null, fait: null };
    garder();
    question();
  }

  function question() {
    var p = S.partie, q = p.liste[p.i], n = p.liste.length;
    var etat = h('p', { class: 'retour', role: 'status' }), suite = h('div', { class: 'suite' }), rempli = h('span', {});
    var bar = h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Progression', 'aria-valuemin': '0', 'aria-valuemax': n }, rempli);
    var titre = h('h1', { class: 'q', tabindex: '-1' }, q.question);
    var boutons = q.options.map(function (o) { return h('button', { type: 'button', class: 'option', onclick: function () { repondre(o); } }, o); });
    function avance(k) { rempli.style.width = k / n * 100 + '%'; bar.setAttribute('aria-valuenow', k); }
    function bas(contenu, b) { suite.replaceChildren.apply(suite, contenu.concat(b)); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
    function montre(r, o) {
      boutons.forEach(function (b) {
        var t = b.textContent;
        b.disabled = true;
        b.className = 'option ' + (t === r.correct ? 'correct' : t === o ? 'incorrect' : 'dim');
      });
      etat.className = 'retour ' + (r.ok ? 'ok' : 'ko');
      etat.textContent = r.ok ? "Bravo, c'est ça !" : 'Pas grave. La bonne réponse : ' + r.correct;
      avance(p.i + 1);
      var s = btn(p.i + 1 < n ? 'Continuer ➔' : 'Voir mon score', '', function () {
        p.fait = null; p.choix = null; p.i++;
        garder();
        if (p.i < n) question(); else bilan();
      });
      if (r.explication) s.setAttribute('aria-describedby', 'explique');
      bas(r.explication ? [h('p', { class: 'explique', id: 'explique' }, r.explication)] : [], s);
    }
    // La réponse touchée est gardée avant l'envoi : ni une panne, ni un rechargement ne permettent d'en changer
    function repondre(o) {
      p.choix = o;
      garder();
      boutons.forEach(function (b) { b.disabled = true; b.classList.toggle('choisi', b.textContent === o); });
      etat.className = 'retour';
      etat.textContent = 'Vérification…';
      suite.replaceChildren();
      appel('checkQuizShareAnswer', [S.jeton, q.id, o], function (err, r) {
        if (!err) {
          if (r.ok) p.bons++;
          p.fait = { r: r, o: o };
          garder();
          return montre(r, o);
        }
        if (perduPour(err)) return perdu();
        if (/a changé/.test(err)) return modifie();
        etat.textContent = (reseau(err) ? 'Pas de connexion.' : err) + ' Ta réponse est gardée.';
        bas([], btn('Réessayer', '', function () { repondre(o); }));
      });
    }
    monte('', [h('div', { class: 'tete' }, h('button', { type: 'button', class: 'back', onclick: accueil }, '✕ Arrêter'), h('span', { class: 'compte' }, (p.i + 1) + ' / ' + n)),
      bar, titre, h('div', { class: 'options' }, boutons), etat, suite], titre);
    avance(p.i);
    if (p.fait) montre(p.fait.r, p.fait.o); else if (p.choix !== null) repondre(p.choix);
  }

  function bilan() {
    var p = S.partie, n = p.liste.length;
    var score = h('h1', { class: 'score', tabindex: '-1' }, p.bons + ' sur ' + n);
    var texte = "J'ai fait " + p.bons + ' sur ' + n + ' au quiz « ' + S.quiz.titre + ' ».';
    // sans application Messages (ordinateur), pas de bouton SMS
    var sms = window.matchMedia('(pointer: coarse)').matches
      ? [h('a', { class: 'btn secondary', href: 'sms:?&body=' + encodeURIComponent(texte) }, 'Envoyer mon score par SMS'), h('p', { class: 'faits' }, 'Seulement si tu veux.')] : [];
    monte('centre bilan', [h('img', { src: '/trophee.svg', alt: '' }), score,
      h('p', { class: 'mot' }, p.bons === n ? 'Sans faute, bravo !' : p.bons >= n / 2 ? 'Bien joué !' : 'Bon début. Rejoue pour progresser.'),
      btn('Rejouer', 'large', nouvelle)].concat(sms), score);
  }

  function demarrer() {
    var ancre = location.hash.slice(1), garde = lire();
    // le jeton quitte l'adresse (et l'historique) avant tout appel
    if (location.hash) history.replaceState(null, '', location.pathname);
    var jeton = ancre || (garde && garde.jeton);
    if (!/^[0-9a-f]{32}$/.test(jeton || '')) return perdu();
    S = garde && garde.jeton === jeton ? garde : { jeton: jeton, quiz: null, partie: null };
    garder();
    ouvrir(false);
  }
  window.addEventListener('hashchange', function () { if (location.hash) demarrer(); });
  demarrer();
})();
