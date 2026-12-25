'use strict';
const offers = [
  [
    'Il a réussi son quiz.',
    'Mais saura-t-il réussir son contrôle ?',
    'Une IA peut créer un quiz. QUIZy aide votre enfant à retrouver la réponse par lui-même, même sans les choix.',
    'cahier',
  ],
  [
    '19 h 17.',
    'Demain, il a contrôle.',
    'Vous rentrez du travail. Il reste le dîner, les devoirs… et cette leçon. QUIZy guide la révision pour vous aider à voir ce qu’il a compris.',
    'soir',
  ],
  [
    'Réussir un QCM,',
    'ce n’est pas maîtriser sa leçon.',
    'Saurait-il expliquer sa réponse avec un autre exemple ? C’est là que vous voyez ce qu’il a compris.',
  ],
  [
    '19 h 17.',
    'Demain, il a contrôle.',
    'Vous rentrez du travail. Il reste le dîner, les devoirs… et cette leçon. Un quiz peut être prêt en quelques secondes. Mais comment savoir ce que votre enfant a vraiment compris ?',
    'soir',
  ],
];
// Identifiants dans l'ordre de offers. Activer deux variantes ou plus pour un nouveau test.
const ACTIVE_VARIANTS = [4];
const campaign = new URLSearchParams(location.search).get('v');
const forced = /^\d+$/.test(campaign || '') && Number(campaign) >= 1 && Number(campaign) <= offers.length;
let variant = forced ? Number(campaign) : ACTIVE_VARIANTS[0];
let visit = '';
if (!forced) {
  try {
    // Une affectation stable par configuration d'expérience, sans réutiliser l'ancien test A/B/C.
    const attribution = 'quizy-landing:' + ACTIVE_VARIANTS.join('-');
    const saved = Number(localStorage.getItem(attribution));
    variant = ACTIVE_VARIANTS.includes(saved) ? saved : ACTIVE_VARIANTS[Math.floor(Math.random() * ACTIVE_VARIANTS.length)];
    localStorage.setItem(attribution, String(variant));
    const session = JSON.parse(sessionStorage.getItem('quizy-visit') || 'null');
    const current =
      session?.expires > Date.now() && session.variant === variant
        ? session
        : { variant, id: crypto.randomUUID(), expires: Date.now() + 1800000 };
    sessionStorage.setItem('quizy-visit', JSON.stringify(current));
    visit = current.id;
  } catch {
    variant = ACTIVE_VARIANTS[0];
  } // Repli stable sans mesure si le stockage est interdit.
}
const el = (selector) => document.querySelector(selector);
const mix = variant === 4;
document.body.classList.toggle('landing-mix', mix);
document.querySelectorAll('.mix-only').forEach((item) => { item.hidden = !mix; });
document.querySelectorAll('.legacy-only').forEach((item) => { item.hidden = mix; });
if (mix) { const image = el('.openloop img'); image.src = image.dataset.src; }
const [title, accent, story, photo] = offers[variant - 1];
const highlight = document.createElement('span');
highlight.textContent = accent;
el('h1').append(title + ' ', highlight);
el('#story').textContent = story;
if (photo) {
  el('#photo').src = '/' + photo + '.webp';
  el('#photo').hidden = false;
} else el('#math').hidden = false;

async function api(name, ...args) {
  const response = await fetch('/api/' + name, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || 'Réessayez plus tard.');
}
if (visit) api('landingVisit', visit, variant).catch(() => {});
const dialog = el('dialog');
document.querySelectorAll('main .cta').forEach((button) => (button.onclick = () => dialog.showModal()));
el('#close').onclick = () => dialog.close();
el('form').onsubmit = async (event) => {
  event.preventDefault();
  const submit = el('form button');
  submit.disabled = true;
  try {
    await api('requestAdmission', el('#email').value.trim(), el('#website').value, visit);
    el('form').reset();
    el('form').hidden = true;
    el('#title').textContent = 'Demande reçue';
    el('#message').textContent =
      'Votre demande est en attente de validation par Gabriel. Aucun compte n’a encore été créé.';
    el('#close').focus();
  } catch (error) {
    submit.disabled = false;
    el('#message').textContent =
      error instanceof TypeError ? 'Connexion impossible. Réessayez.' : error.message;
  }
};
