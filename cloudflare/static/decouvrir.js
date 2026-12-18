/* QUIZy — « Fil » (module interne « Découvrir »), porté du prototype validé (GMASSOT31/quizy, PR 1, d05273e).
 * Fil vertical plein écran, une carte à la fois : fiches originales, vidéo originale locale, mini-jeux, carte « Tes leçons ».
 * - AUCUN lecteur, lien ni appel tiers : la vidéo vient de /decouvrir/… (route protégée, jeton revérifié par le serveur).
 * - Le catalogue arrive du serveur (getDiscoverFeed) ; cette page ne décide jamais seule de l'accès.
 * - Rien n'est enregistré : ni réponse, ni score, ni historique ; le choix des thèmes reste en mémoire.
 * - Un seul média actif ; son coupé dès qu'on change de carte, d'onglet ou que l'appli passe en arrière-plan.
 * Utilisation : QuizyDecouvrir.mount(élément, { feed, startIndex, themes, quizysSummary, onOpenLessons, onOpenLesson, onMediaError }) */
(function () {
  'use strict';
  const PAGE_SIZE = 3;
  const KIND_LABEL = { fiche: 'Fiche', video: 'Vidéo', game: 'Mini-jeu', quizys: 'Tes leçons' };

  // ---------- logique du fil (pagination, sans boucle ni doublon) ----------
  const KINDS = ['fiche', 'video', 'game', 'quizys'];
  const LOCAL = /^\/decouvrir\/[\w.-]+\?j=[0-9a-f]{32}$/;
  function isValidCard(c) {
    if (!c || typeof c.id !== 'string' || typeof c.title !== 'string' || !KINDS.includes(c.kind)) return false;
    if (c.kind === 'quizys') return true;
    if (typeof c.theme !== 'string' || typeof c.lesson !== 'string') return false;
    if (c.kind === 'video') return !!c.media && [c.media.mp4, c.media.webm].every(u => typeof u === 'string' && LOCAL.test(u));
    if (c.kind === 'game') return Array.isArray(c.game && c.game.shots) && c.game.shots.length > 0;
    return true;
  }
  function createSource(cards) {
    const list = cards.filter(isValidCard);
    return async function fetchPage({ cursor = 0, size = 5, themes = null } = {}) {
      const pool = themes && themes.length ? list.filter(c => !c.theme || themes.includes(c.theme)) : list;
      const items = pool.slice(cursor, cursor + size), end = cursor + items.length;
      return { items, nextCursor: end < pool.length ? end : null };
    };
  }
  function createFeed({ fetchPage, pageSize = 5, prefetchAhead = 1, themes = null }) {
    const state = { items: [], cursor: 0, exhausted: false, loading: null };
    const seen = new Set();
    async function loadMore() {
      if (state.exhausted) return [];
      if (state.loading) return state.loading;
      state.loading = (async () => {
        const { items, nextCursor } = await fetchPage({ cursor: state.cursor, size: pageSize, themes });
        const fresh = items.filter(c => !seen.has(c.id));
        fresh.forEach(c => seen.add(c.id));
        state.items.push(...fresh);
        if (nextCursor == null || items.length === 0) state.exhausted = true; else state.cursor = nextCursor;
        return fresh;
      })();
      try { return await state.loading; } finally { state.loading = null; }
    }
    const shouldPrefetch = i => !state.exhausted && !state.loading && i >= state.items.length - 1 - prefetchAhead;
    return { state, loadMore, shouldPrefetch };
  }

  // ---------- outils DOM ----------
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(k));
    return el;
  }
  function svg(markup) { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstChild; }
  // Visuels originaux (SVG maison)
  const ART = {
    voitures: '<svg viewBox="0 0 200 200" aria-hidden="true" class="qd-art"><rect x="62" y="22" width="76" height="100" rx="6" fill="none" stroke="#ffb199" stroke-width="6"/><rect class="qd-piston" x="70" y="58" width="60" height="30" rx="4" fill="#ff6a3d"/><line x1="100" y1="88" x2="118" y2="150" stroke="#ffd3c4" stroke-width="8" stroke-linecap="round"/><circle cx="100" cy="160" r="26" fill="none" stroke="#ffb199" stroke-width="6"/><circle cx="118" cy="150" r="7" fill="#fff"/><path d="M76 40 l8 -10 l8 10 l8 -10 l8 10 l8 -10 l8 10" fill="none" stroke="#ffd640" stroke-width="4"/></svg>',
    foot: '<svg viewBox="0 0 200 200" aria-hidden="true" class="qd-art"><rect x="20" y="30" width="160" height="40" fill="none" stroke="#c8f5da" stroke-width="5"/><line x1="0" y1="70" x2="200" y2="70" stroke="#c8f5da" stroke-width="3"/><g fill="#9fd9b8"><rect x="58" y="110" width="14" height="38" rx="6"/><rect x="88" y="110" width="14" height="38" rx="6"/><rect x="128" y="104" width="14" height="44" rx="6"/></g><circle cx="94" cy="170" r="9" fill="#fff"/><path d="M135 100 l0 60" stroke="#ff5fa2" stroke-width="3" stroke-dasharray="5 5"/></svg>',
    rap: '<svg viewBox="0 0 200 200" aria-hidden="true" class="qd-art"><g fill="#ffcc33">' + [40, 90, 60, 130, 80, 150, 70, 110, 50, 95, 65].map((v, i) => '<rect class="qd-beat" x="' + (18 + i * 15) + '" y="' + (100 - v / 2) + '" width="9" height="' + v + '" rx="4"/>').join('') + '</g></svg>'
  };

  // ---------- mini-jeu « Anticipe la courbe » (3 tirs fixes, sans chrono, sans récompense) ----------
  const FIELD = { w: 300, h: 300, goalY: 40, postL: 60, postR: 240, start: [150, 270] };
  function shotPoint(shot, t) {
    const [sx, sy] = FIELD.start, [cx, cy] = shot.c, ex = shot.e[0], ey = FIELD.goalY, u = 1 - t;
    return [u * u * sx + 2 * u * t * cx + t * t * ex, u * u * sy + 2 * u * t * cy + t * t * ey];
  }
  function judge(aimX, shot) {
    const d = Math.abs(aimX - shot.e[0]);
    if (d <= 14) return { good: true, label: 'Dans le mille !' };
    if (d <= 34) return { good: true, label: 'Pas loin, bien anticipé.' };
    return { good: false, label: aimX < shot.e[0] ? 'Raté : la courbe allait plus à droite.' : 'Raté : la courbe allait plus à gauche.' };
  }
  const clampAim = x => Math.max(FIELD.postL, Math.min(FIELD.postR, x));
  function mountGame(stage, panel, card, { say, reduced }) {
    const shots = card.game.shots;
    let i = 0, aim = 150, good = 0, phase = 'aim', raf = 0, timer = 0;
    const canvas = h('canvas', { class: 'qd-canvas', width: '600', height: '600', role: 'img',
      'aria-label': 'Terrain vu de dessus : le ballon part du bas, la cage est en haut. Touche la ligne de but pour placer ton viseur.' });
    const ctx = canvas.getContext('2d');
    const status = h('p', { class: 'qd-gstatus', 'aria-live': 'polite' });
    const left = h('button', { class: 'qd-pill qd-icon', type: 'button', 'aria-label': 'Viseur vers la gauche', onclick: () => move(-12) }, '◀');
    const right = h('button', { class: 'qd-pill qd-icon', type: 'button', 'aria-label': 'Viseur vers la droite', onclick: () => move(12) }, '▶');
    const fire = h('button', { class: 'qd-pill qd-main', type: 'button', onclick: shoot }, 'Tirer');
    const again = h('button', { class: 'qd-pill', type: 'button', hidden: true, onclick: restart }, 'Rejouer (facultatif)');
    stage.append(canvas);
    panel.append(status, h('div', { class: 'qd-gcontrols' }, left, fire, right, again));
    let down = null;
    canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    canvas.addEventListener('pointerup', e => {
      if (!down || phase !== 'aim') return;
      const moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]);
      down = null;
      if (moved > 10) return;
      const r = canvas.getBoundingClientRect();
      aim = clampAim(((e.clientX - r.left) / r.width) * FIELD.w);
      draw();
    });
    function move(dx) { if (phase === 'aim') { aim = clampAim(aim + dx); draw(); } }
    function text() {
      if (phase === 'done') status.textContent = `Manche terminée : ${good} tir${good > 1 ? 's' : ''} sur ${shots.length} bien anticipé${good > 1 ? 's' : ''}. Le ballon qui tourne finit toujours par se courber davantage.`;
      else if (phase === 'aim') status.textContent = `Tir ${i + 1}/${shots.length} · place ton viseur sur la ligne de but, puis Tirer.`;
    }
    function draw(t = 0.3) {
      const s = canvas.width / FIELD.w;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      for (let y = 0; y < FIELD.h; y += 30) { ctx.fillStyle = (y / 30) % 2 ? '#1a7c44' : '#166e3c'; ctx.fillRect(0, y, FIELD.w, 30); }
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.strokeRect(FIELD.postL, 12, FIELD.postR - FIELD.postL, FIELD.goalY - 12);
      ctx.beginPath(); ctx.moveTo(0, FIELD.goalY); ctx.lineTo(FIELD.w, FIELD.goalY); ctx.stroke();
      const shot = shots[Math.min(i, shots.length - 1)];
      ctx.setLineDash([3, 6]); ctx.strokeStyle = '#ffd640'; ctx.lineWidth = 3; ctx.beginPath();
      for (let k = 0; k <= 30; k++) { const [x, y] = shotPoint(shot, (k / 30) * Math.min(t, 0.3)); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke(); ctx.setLineDash([]);
      if (t > 0.3) {
        ctx.strokeStyle = 'rgba(255,214,64,.55)'; ctx.beginPath();
        for (let k = 0; k <= 40; k++) { const [x, y] = shotPoint(shot, 0.3 + (k / 40) * (t - 0.3)); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
      const spinRight = shot.c[0] < shot.e[0];
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath();
      ctx.arc(FIELD.start[0], FIELD.start[1], 15, spinRight ? Math.PI : 0, spinRight ? 1.8 * Math.PI : -0.8 * Math.PI, !spinRight); ctx.stroke();
      ctx.strokeStyle = '#ff5fa2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(aim, FIELD.goalY, 10, 0, 2 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(aim - 16, FIELD.goalY); ctx.lineTo(aim + 16, FIELD.goalY); ctx.moveTo(aim, FIELD.goalY - 16); ctx.lineTo(aim, FIELD.goalY + 16); ctx.stroke();
      const [bx, by] = shotPoint(shot, t > 0.3 ? t : 0);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, 7, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    function shoot() {
      if (phase !== 'aim') return;
      phase = 'flying'; fire.disabled = left.disabled = right.disabled = true;
      const t0 = performance.now(), dur = reduced ? 1 : 900;
      const tick = now => {
        const t = Math.min(1, 0.3 + 0.7 * (now - t0) / dur);
        draw(t);
        if (t < 1) { raf = requestAnimationFrame(tick); return; }
        const r = judge(aim, shots[i]);
        if (r.good) good++;
        say(r.label); status.textContent = r.label;
        i++;
        timer = setTimeout(() => {
          if (i >= shots.length) { phase = 'done'; again.hidden = false; fire.hidden = left.hidden = right.hidden = true; text(); return; }
          phase = 'aim'; aim = 150; fire.disabled = left.disabled = right.disabled = false; draw(); text();
        }, reduced ? 50 : 700);
      };
      raf = requestAnimationFrame(tick);
    }
    function restart() {
      i = 0; aim = 150; good = 0; phase = 'aim';
      again.hidden = true; fire.hidden = left.hidden = right.hidden = false;
      fire.disabled = left.disabled = right.disabled = false;
      draw(); text(); fire.focus();
    }
    draw(); text();
    return {
      stop() {
        cancelAnimationFrame(raf); clearTimeout(timer);
        if (phase === 'flying') { phase = 'aim'; fire.disabled = left.disabled = right.disabled = false; draw(); text(); }
      },
      get state() { return { phase, shot: i, good, aim }; }
    };
  }

  // ---------- vue du fil ----------
  function mount(root, opts) {
    const { feed: data, startIndex = 0, quizysSummary, onOpenLessons, onOpenLesson, onMediaError } = opts;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const themes = data.themes || [];
    let selected = new Set(opts.themes && opts.themes.length ? opts.themes : themes.map(t => t.id));
    let feed = null, current = 0, active = null, io = null, generation = 0, alive = true, target = startIndex;
    const games = new Map();

    root.classList.add('qd');
    root.replaceChildren();
    const status = h('p', { class: 'qd-sr', 'aria-live': 'polite' });
    const chips = h('div', { class: 'qd-chips', role: 'group', 'aria-label': 'Thèmes affichés' });
    const prevBtn = h('button', { class: 'qd-arrow', type: 'button', 'aria-label': 'Carte précédente', onclick: () => go(current - 1) }, '↑');
    const nextBtn = h('button', { class: 'qd-arrow', type: 'button', 'aria-label': 'Carte suivante', onclick: () => go(current + 1) }, '↓');
    const list = h('div', { class: 'qd-feed', role: 'feed', 'aria-label': 'Fil', 'aria-busy': 'true', tabindex: '0' });
    root.append(h('div', { class: 'qd-bar' }, h('h2', { class: 'qd-sr' }, 'Fil'), chips, prevBtn, nextBtn), list, status);

    const slots = () => [...list.querySelectorAll('article')];
    function say(msg) { status.textContent = ''; requestAnimationFrame(() => { status.textContent = msg; }); }
    function stopActive() { if (active) { active.stop(); active = null; } }
    function setActive(a) { if (active && active.el !== a.el) stopActive(); active = a; }

    function ficheStage(card, stage) {
      stage.append(h('div', { class: 'qd-ph' }, svg(ART[card.theme] || ART.foot)));
    }
    function videoStage(card, stage, actions) {
      const v = h('video', { class: 'qd-video', playsinline: true, 'webkit-playsinline': true, controls: true, preload: 'none',
        poster: card.media.poster, 'aria-label': 'Vidéo : ' + card.title, controlslist: 'nodownload noremoteplayback', disablepictureinpicture: true });
      if (card.media.mp4) v.append(h('source', { src: card.media.mp4, type: 'video/mp4' }));
      if (card.media.webm) v.append(h('source', { src: card.media.webm, type: 'video/webm' }));
      stage.append(v);
      const playBtn = h('button', { class: 'qd-pill qd-main', type: 'button' }, '▶ Regarder');
      const entry = { el: stage, stop: () => { v.pause(); } };
      v.addEventListener('play', () => { setActive(entry); playBtn.textContent = '❚❚ Pause'; });
      v.addEventListener('pause', () => { playBtn.textContent = '▶ Regarder'; });
      // fichier refusé (fil coupé entre-temps) : la page revérifie aussitôt auprès du serveur
      const failed = () => { if (alive && onMediaError) onMediaError(); };
      v.addEventListener('error', failed);
      v.querySelectorAll('source').forEach(s => s.addEventListener('error', () => { if (s === v.lastElementChild) failed(); }));
      playBtn.addEventListener('click', () => {
        if (!v.paused) { v.pause(); return; }
        setActive(entry);
        const p = v.play();
        if (p && p.catch) p.catch(() => say('Lecture impossible ici.'));
      });
      actions.unshift(playBtn);
    }
    function quizysStage(stage) {
      const s = quizysSummary ? quizysSummary() : { due: 0, lessons: [] };
      stage.append(h('div', { class: 'qd-qz' },
        h('p', { class: 'qd-qz-n' }, String(s.due)),
        h('p', { class: 'qd-qz-l' }, s.due > 1 ? 'questions à réviser' : s.due ? 'question à réviser' : 'Rien à réviser pour l’instant'),
        s.lessons.length ? h('ul', { class: 'qd-qz-list' }, s.lessons.map(l => h('li', {},
          h('button', { class: 'qd-qz-lesson', type: 'button', onclick: () => onOpenLesson && onOpenLesson(l.id) },
            h('span', { class: 'qd-dot' + (l.due ? ' qd-due' : '') }), `${l.emoji || '🎓'} ${l.titre}${l.due ? ' · ' + l.due + ' à réviser' : ''}`)))) : null));
    }
    function renderCard(card, index) {
      const theme = themes.find(t => t.id === card.theme), tid = 'qd-t-' + card.id;
      const stage = h('div', { class: 'qd-stage' }), panel = h('div', { class: 'qd-info' }), actions = [];
      const art = h('article', { class: `qd-card qd-k-${card.kind} qd-th-${card.theme || 'quizy'}`, tabindex: '-1', 'aria-labelledby': tid,
        'aria-posinset': String(index + 1), 'aria-setsize': '-1', 'data-id': card.id, 'data-kind': card.kind }, stage, panel);
      panel.append(h('div', { class: 'qd-who' },
        h('span', { class: 'qd-avatar', 'aria-hidden': 'true' }, (card.credit || 'Q').trim()[0]),
        h('span', { class: 'qd-by' }, h('span', { class: 'qd-credit' }, card.credit || 'QUIZy'),
          h('span', { class: 'qd-kind' }, KIND_LABEL[card.kind] + (theme ? ' · ' + theme.label : '')))),
        h('h3', { id: tid, class: 'qd-title' }, card.title));
      if (card.lesson) panel.append(h('p', { class: 'qd-lesson' }, card.lesson));
      if (card.kind === 'fiche') ficheStage(card, stage);
      if (card.kind === 'video') videoStage(card, stage, actions);
      if (card.kind === 'quizys') {
        quizysStage(stage);
        actions.push(h('button', { class: 'qd-pill qd-main', type: 'button', onclick: () => onOpenLessons && onOpenLessons() }, 'Ouvrir mes leçons'));
      }
      if (card.kind === 'game') games.set(art, mountGame(stage, panel, card, { say, reduced }));
      const q = card.question;
      let quiz = null;
      if (q) {
        const feedback = h('div', { class: 'qd-feedback', 'aria-live': 'polite' });
        const btns = q.choices.map((c, i) => h('button', { class: 'qd-choice', type: 'button', onclick: () => answer(i) }, c));
        const skip = h('button', { class: 'qd-skip', type: 'button', onclick: () => closeQuiz(true) }, 'Ignorer la question');
        quiz = h('div', { class: 'qd-quiz', hidden: true }, h('p', { class: 'qd-q' }, q.prompt), h('div', { class: 'qd-choices' }, btns), feedback, skip);
        // réponse vérifiée dans la page, jamais envoyée ni enregistrée
        const answer = i => {
          const ok = i === q.answer;
          btns.forEach((b, j) => { b.disabled = true; if (j === q.answer) b.classList.add('qd-right'); else if (j === i) b.classList.add('qd-wrong'); });
          feedback.replaceChildren(h('p', { class: ok ? 'qd-ok' : 'qd-ko' }, ok ? 'Bien vu !' : 'Pas tout à fait.'), h('p', {}, q.explanation));
          skip.textContent = 'Revenir à la carte';
        };
        const openQuiz = () => { art.classList.add('qd-quiz-open'); quiz.hidden = false; btns[0].focus(); };
        function closeQuiz(skipped) {
          art.classList.remove('qd-quiz-open'); quiz.hidden = true;
          if (skipped) say('Question ignorée.');
          const first = art.querySelector('.qd-actions .qd-pill'); if (first) first.focus();
        }
        actions.push(h('button', { class: 'qd-pill', type: 'button', onclick: openQuiz }, 'Mini-quiz'));
      }
      if (actions.length) panel.append(h('div', { class: 'qd-actions' }, actions));
      if (quiz) panel.append(quiz);
      return art;
    }
    function renderEnd() {
      return h('article', { class: 'qd-card qd-end', tabindex: '-1', 'aria-labelledby': 'qd-end-t' },
        h('div', { class: 'qd-info' },
          h('h3', { id: 'qd-end-t', class: 'qd-title' }, 'Tu as tout vu pour l’instant'),
          h('p', { class: 'qd-lesson' }, 'Pas de nouvelles cartes dans ces thèmes. On ne te remontre pas les mêmes en boucle : d’autres arriveront plus tard.'),
          h('div', { class: 'qd-actions' },
            h('button', { class: 'qd-pill qd-main', type: 'button', onclick: () => onOpenLessons && onOpenLessons() }, 'Mes leçons'),
            h('button', { class: 'qd-pill', type: 'button', onclick: () => { const c = chips.querySelector('button'); if (c) c.focus(); } }, 'Changer de thèmes'))));
    }

    async function loadNext() {
      const gen = generation;
      list.setAttribute('aria-busy', 'true');
      const fresh = await feed.loadMore();
      if (gen !== generation || !alive) return;
      const start = list.querySelectorAll('article[data-id]').length;
      const old = list.querySelector('.qd-end'); if (old) old.remove();
      fresh.forEach((c, i) => { const el = renderCard(c, start + i); list.append(el); if (io) io.observe(el); });
      if (feed.state.exhausted) {
        const n = list.querySelectorAll('article[data-id]').length;
        list.querySelectorAll('article[data-id]').forEach(a => a.setAttribute('aria-setsize', String(n)));
        const end = renderEnd(); list.append(end); if (io) io.observe(end);
      }
      list.setAttribute('aria-busy', 'false');
      // retour au même endroit : on recharge les lots jusqu'à la carte où l'on était
      if (target > 0) {
        if (slots().length <= target && !feed.state.exhausted) { loadNext(); return; }
        const i = Math.min(target, slots().length - 1); target = 0;
        const el = slots()[i];
        list.scrollTop = el.offsetTop; current = i; el.focus({ preventScroll: true });
      }
      updateNav();
    }
    function updateNav() { prevBtn.disabled = current <= 0; nextBtn.disabled = current >= slots().length - 1; }
    function go(i) {
      const all = slots();
      if (i < 0 || i >= all.length) return;
      list.scrollTo({ top: all[i].offsetTop, behavior: reduced ? 'auto' : 'smooth' });
      all[i].focus({ preventScroll: true });
      setCurrent(i);
    }
    function setCurrent(i) {
      if (i < 0 || target > 0) return;
      const changed = i !== current;
      current = i;
      const el = slots()[i];
      if (changed) {
        if (active && el && !el.contains(active.el)) stopActive();
        games.forEach((g, art) => { if (art !== el) g.stop(); });
      }
      updateNav();
      if (feed && feed.shouldPrefetch(current)) loadNext();
    }
    function restart() {
      generation++;
      stopActive();
      games.forEach(g => g.stop()); games.clear();
      list.replaceChildren();
      current = 0;
      feed = createFeed({ fetchPage: createSource(data.cards || []), pageSize: PAGE_SIZE, prefetchAhead: 1, themes: [...selected] });
      if (io) io.disconnect();
      io = new IntersectionObserver(entries => {
        // l'index vient de la position réelle (une carte = une hauteur de fil) : un ancien signal ne peut pas le fausser
        if (entries.some(e => e.isIntersecting && e.intersectionRatio >= 0.6) && list.clientHeight)
          setCurrent(Math.min(slots().length - 1, Math.round(list.scrollTop / list.clientHeight)));
      }, { root: list, threshold: [0.6] });
      list.scrollTop = 0;
      loadNext();
    }
    function renderChips() {
      chips.replaceChildren(...themes.map(t => h('button', {
        type: 'button', class: 'qd-chip', 'aria-pressed': String(selected.has(t.id)),
        onclick: e => {
          if (selected.has(t.id) && selected.size === 1) { say('Garde au moins un thème.'); return; }
          selected.has(t.id) ? selected.delete(t.id) : selected.add(t.id);
          e.currentTarget.setAttribute('aria-pressed', String(selected.has(t.id)));
          say('Thèmes : ' + themes.filter(x => selected.has(x.id)).map(x => x.label).join(', ') + '.');
          target = 0;
          restart();
        }
      }, t.label)));
    }
    const onKey = e => {
      if (e.target.closest('input, textarea, select, video') || e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key;
      if (k === 'ArrowDown' || k === 'PageDown' || k === 'j') { e.preventDefault(); go(current + 1); }
      else if (k === 'ArrowUp' || k === 'PageUp' || k === 'k') { e.preventDefault(); go(current - 1); }
    };
    root.addEventListener('keydown', onKey);
    const onHidden = () => { if (document.hidden) { stopActive(); games.forEach(g => g.stop()); } };
    document.addEventListener('visibilitychange', onHidden);

    renderChips();
    restart();

    return {
      // coupure (fil désactivé, autre onglet, déconnexion) : média arrêté, fichiers libérés, DOM vidé
      destroy() {
        alive = false; generation++;
        stopActive();
        games.forEach(g => g.stop()); games.clear();
        if (io) io.disconnect();
        document.removeEventListener('visibilitychange', onHidden);
        root.removeEventListener('keydown', onKey);
        root.querySelectorAll('video').forEach(v => { v.pause(); v.removeAttribute('src'); v.replaceChildren(); v.load(); });
        root.replaceChildren();
        root.classList.remove('qd');
      },
      get current() { return current; },
      get selected() { return [...selected]; },
      get playing() { return [...root.querySelectorAll('video')].some(v => !v.paused); }
    };
  }

  window.QuizyDecouvrir = { mount, _test: { isValidCard, createSource, createFeed, judge, shotPoint } };
})();
