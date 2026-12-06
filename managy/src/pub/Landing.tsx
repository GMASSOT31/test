import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { OFFER, PHOTOS, personalize, priceLabel } from '../../shared/offer';
import { XpReport } from '../coach/shared';
import { cx } from '../ui';
import { exampleStats } from './example';
import { FAQ, FAQ_CATS } from './faq';
import Podcast from './Podcast';

export interface Variant { sponsored: boolean; sponsor: string | null }
interface Ctx { v: Variant; activate: (where: string) => void; track: (name: string, detail?: string) => void; seen: (el: Element | null) => void }
const LandingCtx = createContext<Ctx>(null as unknown as Ctx);

function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null), [on, setOn] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); o.disconnect(); } }, { threshold: 0.12 }); if (ref.current) o.observe(ref.current); return () => o.disconnect(); }, []);
  return <div ref={ref} className={cx('reveal', on && 'in', className)}>{children}</div>;
}
/** Emplacement photographique. Tant que le fichier n'est pas fourni : une ambiance lumineuse, jamais un dessin de remplacement. */
function Photo({ name, children, tall, eager }: { name: string; children?: ReactNode; tall?: boolean; eager?: boolean }) {
  const p = PHOTOS[name];
  // Sans photographie, l'emplacement reste discret ; avec, il occupe l'écran.
  return <div className={cx('relative isolate flex flex-col justify-end overflow-hidden', tall ? 'min-h-[100dvh]' : p?.ready ? 'min-h-[62dvh]' : 'min-h-[30dvh]')} data-photo={name}>
    {p?.ready
      ? <img src={`/photos/${name}.webp`} alt={p.alt} width={832} height={1216} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" className="absolute inset-0 -z-20 h-full w-full object-cover" />
      : <div aria-hidden className="absolute inset-0 -z-20" style={{ background: 'radial-gradient(90% 55% at 50% 8%, rgba(181,247,84,0.16) 0%, rgba(54,197,229,0.07) 38%, transparent 70%), linear-gradient(180deg, #152336 0%, #0A111B 78%)' }} />}
    <div aria-hidden className="absolute inset-0 -z-10" style={{ background: tall ? 'linear-gradient(180deg, rgba(10,17,27,0.35) 0%, rgba(10,17,27,0.05) 16%, rgba(10,17,27,0.5) 55%, #0A111B 97%)' : 'linear-gradient(180deg, rgba(10,17,27,0.1) 0%, rgba(10,17,27,0.45) 50%, #0A111B 96%)' }} />
    {children}
  </div>;
}
const Sec = ({ children, alt }: { children: ReactNode; alt?: boolean }) => <section className={cx('px-6 py-14', alt && 'bg-card2')}><Reveal>{children}</Reveal></section>;
const Over = ({ children }: { children: ReactNode }) => <div className="eyebrow text-accent">{children}</div>;
const T = ({ children }: { children: ReactNode }) => <h2 className="title mt-2 text-[2.5rem]">{children}</h2>;
const P = ({ children, strong }: { children: ReactNode; strong?: boolean }) => <p className={cx('mt-4 text-lg leading-relaxed', strong ? 'font-semibold text-ink' : 'text-mute')}>{children}</p>;
const Punch = ({ children }: { children: ReactNode }) => <p className="title mt-6 text-2xl text-accent">{children}</p>;

/** Bouton d'activation : tous déclenchent le même parcours. Sa visibilité masque le bandeau fixe. */
function Cta({ where, label, note, className }: { where: string; label?: string; note?: ReactNode; className?: string }) {
  const { v, activate, seen } = useContext(LandingCtx);
  return <div className={className}>
    <button ref={seen} data-cta onClick={() => activate(where)} className="glow min-h-16 w-full rounded-2xl bg-accent px-5 text-lg font-extrabold text-onaccent transition active:scale-[0.98]">
      {label ?? (v.sponsored ? 'Activer mon invitation privée' : `Tester mes ${OFFER.trialMatches} premiers matchs`)}</button>
    {note !== null && <div className="mt-3 text-center text-sm text-mute">{note ?? (v.sponsored
      ? <><b className="text-ink">{priceLabel} offerts cette année grâce à votre parrainage.</b><br />{OFFER.trialMatches} matchs d’essai · Sans carte bancaire · Sans engagement</>
      : 'Gratuitement et sans engagement.')}</div>}
  </div>;
}
function Phone({ src, alt, eager, className }: { src: string; alt: string; eager?: boolean; className?: string }) {
  return <div className={cx('overflow-hidden rounded-[2.2rem] border-[7px] border-[#2B3B50] bg-black shadow-2xl', className)}>
    <img src={src} alt={alt} width={390} height={800} loading={eager ? 'eager' : 'lazy'} decoding="async" className="block h-auto w-full" /></div>;
}

const CAPTURES = [
  { f: 'managy-dashboard', t: 'Retrouvez vos priorités en quelques secondes.', alt: 'Écran d’accueil de MANAGy : prochaine rencontre, performances et priorité d’entraînement' },
  { f: 'managy-match-input', t: 'Deux gestes pour relever un tir.', alt: 'Écran de saisie : un terrain tactile pour situer chaque tir' },
  { f: 'managy-xp-analysis', t: 'Comprenez ce que le score ne vous dit pas.', alt: 'Rapport XP d’un match : points obtenus, points attendus et buts attendus' },
  { f: 'managy-simulation', t: 'Testez vos impressions avant de tirer des conclusions.', alt: 'Simulation du match rejoué 100 fois et chiffres détaillés' },
  { f: 'managy-progression', t: 'Visualisez la progression de votre équipe.', alt: 'Courbes d’évolution des occasions créées et concédées' },
  { f: 'managy-shotmap', t: 'Voyez d’où viennent vraiment les occasions.', alt: 'Carte des tirs sur demi-terrain' },
];
const GAINS = [
  ['Exploitez mieux votre temps d’entraînement', 'Identifiez vos priorités au lieu de multiplier les exercices sans savoir lesquels répondent le mieux aux besoins de votre équipe.'],
  ['Prenez du recul après une défaite', 'Distinguez le résultat ponctuel des tendances de fond.'],
  ['Identifiez les faiblesses récurrentes', 'Repérez les situations qui pénalisent régulièrement votre collectif.'],
  ['Valorisez le travail déjà accompli', 'Observez les améliorations de votre équipe, même lorsqu’elles ne se traduisent pas immédiatement au classement.'],
  ['Affinez vos décisions tactiques', 'Appuyez vos observations sur des indicateurs et des simulations.'],
  ['Construisez une progression continue', 'Ne repartez plus de zéro après chaque rencontre.'],
];
const LOOP = [
  ['Observer', 'Relevez les événements importants de votre match grâce à une interface pensée pour le terrain.'],
  ['Analyser', 'Découvrez ce que vos résultats ne vous disent pas toujours grâce aux indicateurs de performance et aux simulations.'],
  ['Orienter', 'Identifiez vos priorités de travail. Consacrez votre précieux temps d’entraînement aux besoins de votre équipe.'],
  ['Mesurer', 'Observez, rencontre après rencontre, si le travail effectué se traduit par une amélioration des performances.'],
];

function Bars() { // exemple mathématique : rendement comparé de deux tirs
  const ref = useRef<HTMLDivElement>(null), [on, setOn] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.4 }); if (ref.current) o.observe(ref.current); return () => o.disconnect(); }, []);
  const row = (label: string, rate: string, pts: number, accent: boolean) => <div className="rounded-2xl border border-line bg-card p-4">
    <div className="flex items-baseline justify-between"><span className="title text-xl">{label}</span><span className="text-mute">{rate} de réussite</span></div>
    <div className="mt-3 h-4 overflow-hidden rounded-full bg-card2"><div className={cx('h-full rounded-full transition-all duration-1000', accent ? 'bg-accent' : 'bg-mute')} style={{ width: on ? `${(pts / 120) * 100}%` : '0%' }} /></div>
    <div className="mt-2 text-sm">100 tirs = <b className={cx('display text-2xl', accent && 'text-accent')}>{pts} points</b></div></div>;
  return <div ref={ref} className="mt-6 space-y-3">{row('Tir à 2 points', '50 %', 100, false)}{row('Tir à 3 points', '40 %', 120, true)}
    <p className="text-center font-bold text-accent">+20 % de rendement dans cet exemple.</p><p className="text-center text-xs text-mute">Exemple mathématique illustratif.</p></div>;
}
function LoopDiagram() {
  const pos = [[150, 34], [266, 150], [150, 266], [34, 150]];
  return <svg viewBox="0 0 300 300" className="mx-auto mt-6 w-full max-w-xs" role="img" aria-label="La boucle XP : observer, analyser, orienter, mesurer, puis recommencer">
    <circle cx="150" cy="150" r="116" fill="none" stroke="#2B3B50" strokeWidth="2" />
    <circle cx="150" cy="150" r="116" fill="none" stroke="#B5F754" strokeWidth="3" strokeDasharray="14 12" strokeLinecap="round"><animateTransform attributeName="transform" type="rotate" from="0 150 150" to="360 150 150" dur="40s" repeatCount="indefinite" /></circle>
    <circle cx="150" cy="150" r="52" fill="#192635" stroke="#B5F754" strokeWidth="2" /><text x="150" y="166" textAnchor="middle" fill="#B5F754" fontSize="46" fontWeight="800" fontStyle="italic" fontFamily="Barlow Condensed, sans-serif">XP</text>
    {LOOP.map(([l], i) => <g key={l}><circle cx={pos[i][0]} cy={pos[i][1]} r="30" fill="#0A111B" stroke="#B5F754" strokeWidth="2" />
      <text x={pos[i][0]} y={pos[i][1] - 4} textAnchor="middle" fill="#B5F754" fontSize="15" fontWeight="800">{i + 1}</text>
      <text x={pos[i][0]} y={pos[i][1] + 11} textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="700">{l.toUpperCase()}</text></g>)}
  </svg>;
}
function Curves() {
  return <figure className="mt-6 rounded-2xl border border-line bg-card p-4">
    <svg viewBox="0 0 320 190" className="w-full" role="img" aria-label="Illustration : deux courbes de connaissances accumulées, l’écart grandit au fil des rencontres">
      <line x1="30" y1="160" x2="310" y2="160" stroke="#2B3B50" strokeWidth="1.5" /><line x1="30" y1="14" x2="30" y2="160" stroke="#2B3B50" strokeWidth="1.5" />
      <path d="M30 150 C 110 138, 180 96, 310 22 L 310 112 C 200 132, 110 144, 30 150 Z" fill="#B5F754" opacity="0.14" />
      <path d="M30 150 C 110 144, 200 132, 310 112" fill="none" stroke="#A9B6C7" strokeWidth="3" strokeLinecap="round" />
      <path d="M30 150 C 110 138, 180 96, 310 22" fill="none" stroke="#B5F754" strokeWidth="3.5" strokeLinecap="round" />
      <text x="304" y="16" textAnchor="end" fill="#B5F754" fontSize="10" fontWeight="700">Analyse continue</text><text x="304" y="128" textAnchor="end" fill="#A9B6C7" fontSize="10" fontWeight="700">Méthodes habituelles</text>
      <text x="252" y="74" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">Écart potentiel</text>
      <text x="170" y="182" textAnchor="middle" fill="#A9B6C7" fontSize="10">Rencontres successives</text>
      <text x="14" y="90" textAnchor="middle" fill="#A9B6C7" fontSize="10" transform="rotate(-90 14 90)">Connaissances accumulées</text>
    </svg>
    <figcaption className="mt-2 text-center text-xs text-mute">Illustration conceptuelle, non fondée sur une mesure réelle des gains.</figcaption>
  </figure>;
}
function Faq() {
  const { track } = useContext(LandingCtx), [open, setOpen] = useState<string | null>(null), [all, setAll] = useState(false);
  const item = (f: (typeof FAQ)[number]) => <div key={f.id} className="border-b border-line">
    <button id={'faq-' + f.id} aria-expanded={open === f.id} aria-controls={'faq-panel-' + f.id} onClick={() => { setOpen(open === f.id ? null : f.id); if (open !== f.id) track('faq_opened', f.id); }}
      className="flex min-h-16 w-full items-center gap-3 py-3 text-left text-lg font-semibold"><span className="min-w-0 flex-1">{f.q}</span><span aria-hidden className={cx('text-2xl text-accent transition-transform', open === f.id && 'rotate-45')}>+</span></button>
    {open === f.id && <div id={'faq-panel-' + f.id} role="region" aria-labelledby={'faq-' + f.id} className="rise pb-5">{f.a.map((p, i) => <p key={i} className="mt-2 leading-relaxed text-mute first:mt-0">{p}</p>)}</div>}
  </div>;
  return <section className="px-6 py-14" id="faq"><Reveal>
    <T>Vous vous posez encore quelques questions ?</T><P>Tout ce que vous devez savoir avant d’activer MANAGy.</P>
    <div className="mt-6">{all ? FAQ_CATS.map((c) => <div key={c} className="mt-8 first:mt-0"><div className="eyebrow mb-1 text-accent">{c}</div>{FAQ.filter((f) => f.cat === c).map(item)}</div>) : FAQ.filter((f) => f.top).map(item)}</div>
    <button onClick={() => setAll(!all)} className="mt-6 min-h-14 w-full rounded-2xl border border-line font-semibold" aria-expanded={all}>{all ? 'Voir seulement l’essentiel' : `Voir toutes les questions (${FAQ.length})`}</button>
  </Reveal></section>;
}

export default function Landing({ variant, answers, notice, onActivate, track, go }: { variant: Variant; answers: Record<string, string>; notice?: string | null; onActivate: () => void; track: (name: string, detail?: string) => void; go: (to: string) => void }) {
  const v = variant, perso = personalize(answers), stats = useRef(exampleStats()).current;
  // Bandeau fixe : après le premier écran, et seulement quand aucun bouton principal n'est visible.
  const [sticky, setSticky] = useState(false), visible = useRef(new Set<Element>()), scrolled = useRef(false), io = useRef<IntersectionObserver | null>(null);
  const update = () => setSticky(scrolled.current && visible.current.size === 0);
  if (!io.current && typeof IntersectionObserver !== 'undefined') io.current = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) visible.current.add(e.target); else visible.current.delete(e.target); } update(); }, { threshold: 0.3 });
  const seen = (el: Element | null) => { if (el) io.current?.observe(el); };
  useEffect(() => { const f = () => { scrolled.current = scrollY > innerHeight * 0.7; update(); }; addEventListener('scroll', f, { passive: true }); return () => { removeEventListener('scroll', f); io.current?.disconnect(); }; }, []); // eslint-disable-line
  const ctx: Ctx = { v, track, seen, activate: (where) => { track('cta_clicked', where); onActivate(); } };

  return <LandingCtx.Provider value={ctx}><main className="mx-auto max-w-xl pb-28" data-variant={v.sponsored ? 'sponsored' : 'public'}>
    {/* 1 — Hero */}
    <Photo name="hero-coach" tall eager>
      <header className="absolute inset-x-0 top-0 px-6 pt-[max(1.25rem,env(safe-area-inset-top))]"><div className="display text-3xl text-accent">MANAGy.</div><div className="eyebrow mt-1">Cercle privé des entraîneurs</div></header>
      <div className="px-6 pb-8 pt-24">
        {v.sponsored && <div className="mb-4 inline-block rounded-2xl border border-accent bg-bg/70 px-4 py-2.5 backdrop-blur" data-testid="sponsor-badge">
          <div className="font-bold text-accent">✓ Votre invitation est reconnue.</div><div className="text-sm">{v.sponsor ? `Vous avez été parrainé par ${v.sponsor}.` : 'Vous avez été parrainé par un adhérent MANAGy.'}</div></div>}
        {notice && <div className="mb-5 rounded-2xl border border-warn bg-bg/70 px-4 py-2.5 text-sm" role="status">{notice}</div>}
        <h1 className="title text-[2.7rem]">Votre club est amateur. <span className="text-accent">Votre préparation n’a plus besoin de l’être.</span></h1>
        <p className="mt-4 leading-relaxed">L’intelligence artificielle démocratise les outils d’analyse autrefois réservés aux plus grands clubs.</p>
        <Cta where="hero" className="mt-6" />
      </div>
    </Photo>
    <section className="px-6 pb-8"><Reveal>
      <p className="text-lg leading-relaxed text-mute">Découvrez la boucle XP, la méthode qui transforme chaque match en une opportunité de faire progresser votre équipe.</p>
      {perso.priority && <p className="mt-4 rounded-2xl border border-line bg-card p-4" data-testid="perso">{perso.priority}</p>}
    </Reveal></section>
    <section className="px-6 pb-6"><Reveal><Phone src="/captures/managy-dashboard.webp" alt={CAPTURES[0].alt} eager className="mx-auto w-[15.5rem]" />
      <p className="mt-3 text-center text-sm text-mute">L’application MANAGy, avec une équipe de démonstration.</p></Reveal></section>

    {/* 2 — Problème */}
    <Photo name="coach-defeat"><div className="px-6 pb-2 pt-24"><Reveal><T>Il y a des dimanches que l’on aimerait oublier.</T></Reveal></div></Photo>
    <section className="px-6 pb-14"><Reveal>
      <P strong>Le coup de sifflet final.</P>
      <P>Vos joueurs baissent la tête. Vous apercevez l’entraîneur adverse célébrer la victoire avec son staff. Vous lui serrez la main.</P>
      <P>Vous rassemblez vos joueurs. Vous cherchez les mots pour les remotiver, alors que vous-même avez du mal à digérer cette défaite.</P>
      <P>Vous ressentez cette amertume, parfois même cette pointe de honte, que seuls ceux qui portent la responsabilité d’une équipe peuvent comprendre.</P>
      <P>Vous aviez pourtant consacré vos soirées à préparer cette rencontre.</P>
      <P>Dans la voiture, sur le chemin du retour, les mêmes questions tournent en boucle.</P>
      <ul className="mt-5 space-y-3 border-l-2 border-accent pl-4 text-lg font-semibold italic"><li>Pourquoi n’avons-nous pas réussi à concrétiser ?</li><li>Est-ce que j’ai suffisamment travaillé notre organisation défensive ?</li><li>Ai-je réellement préparé mon équipe sur les bonnes priorités ?</li></ul>
      <P>Vous savez que mardi, il faudra retourner sur le terrain. Mais que faudra-t-il travailler précisément ?</P>
      <Punch>Car le plus frustrant n’est pas de perdre. C’est de ne pas savoir exactement ce qu’il aurait fallu faire pour mieux préparer son équipe.</Punch>
      {perso.pain && <p className="mt-5 rounded-2xl border border-line bg-card p-4">{perso.pain}</p>}
    </Reveal></section>

    {/* 3 — Limites de l'intuition */}
    <Sec alt><T>Et si votre expérience ne vous racontait qu’une partie de l’histoire ?</T>
      <P strong>Votre expérience est indispensable. Votre intuition est précieuse. Votre connaissance des joueurs est irremplaçable.</P>
      <P>Mais aucun entraîneur n’échappe aux biais de perception.</P>
      <ul className="mt-5 space-y-3 text-lg">{['Une occasion manquée à la dernière minute peut occulter quatre-vingt-dix minutes de jeu.', 'Une erreur individuelle peut masquer un problème collectif.', 'Une victoire peut vous conforter dans une organisation pourtant fragile.', 'Une défaite peut vous conduire à abandonner une stratégie qui fonctionnait.']
        .map((t) => <li key={t} className="flex gap-3"><span className="text-accent">▸</span><span>{t}</span></li>)}</ul></Sec>
    <Photo name="pilot-navigation"><div className="px-6 pb-2 pt-24"><Reveal><p className="title text-3xl">Imaginez un pilote expérimenté traversant un épais brouillard.</p></Reveal></div></Photo>
    <section className="px-6 pb-14"><Reveal>
      <P>Son expérience est essentielle. Pourtant, il ne renoncerait jamais à ses instruments de navigation.</P>
      <P>Non pas parce qu’il doute de ses compétences. Mais parce qu’il sait que ses instruments lui donnent accès à des informations que ses propres sens ne peuvent pas toujours percevoir.</P>
      <P strong>MANAGy est à l’entraîneur ce que les instruments de navigation sont au pilote.</P>
      <Punch>Il ne décide pas à votre place. Il vous permet de décider avec davantage de précision.</Punch></Reveal></section>

    {/* 4 — NBA */}
    <Photo name="basketball-revolution"><div className="px-6 pb-2 pt-24"><Reveal><T>Ils n’avaient pas seulement besoin de meilleurs joueurs. Ils avaient besoin de meilleures décisions.</T></Reveal></div></Photo>
    <section className="px-6 pb-14"><Reveal>
      <P>Pendant des décennies, les entraîneurs de NBA ont développé leur stratégie autour de convictions profondément ancrées. Puis certains ont commencé à poser une question dérangeante.</P>
      <P strong>Et si ce que nous croyions savoir depuis toujours était imparfait ?</P>
      <P>À Houston, les analystes ont étudié des milliers de tirs. Ils ont comparé leur efficacité, leur localisation et leur rendement. Ils ont identifié des opportunités que les méthodes traditionnelles d’observation ne permettaient pas toujours de percevoir.</P>
      <Bars />
      <P strong>Le tir qui semblait le moins fiable pouvait finalement devenir le plus rentable.</P>
      <P>Ce simple changement de regard a contribué à transformer durablement le basketball moderne. Lors de la saison 2017-2018, les Houston Rockets ont tenté davantage de tirs à trois points que de tirs à deux points.</P>
      <p className="mt-2 text-xs text-mute">Source : <a className="underline" href="https://www.oreilly.com/library/view/analytics-stories/9781119646037/c38.xhtml" target="_blank" rel="noreferrer">Analytics Stories, chapitre 38</a>.</p>
      <P>Les premiers à exploiter ces méthodes ont remis en question les certitudes de leurs concurrents. Puis les autres ont progressivement suivi.</P>
      <P>La révolution statistique s’est également installée dans le football professionnel. Les grands clubs ont investi dans des logiciels, des analystes et des équipes spécialisées. Pendant longtemps, ces outils sont restés inaccessibles aux entraîneurs amateurs.</P>
      <P strong>Mais quelque chose vient de changer : l’intelligence artificielle.</P>
      <P>Elle contribue à démocratiser des capacités d’analyse autrefois réservées aux structures disposant de budgets considérables.</P>
      <Punch>Et ce qui s’est passé dans le sport professionnel pourrait désormais se reproduire dans votre championnat.</Punch></Reveal></section>

    <Podcast />

    {/* 5 — Boucle XP */}
    <Sec alt><Over>La méthode MANAGy</Over><T>Découvrez la boucle XP.</T>
      <P strong>Un match. Des enseignements. Des entraînements mieux ciblés. Une progression mesurable.</P>
      <LoopDiagram />
      <ol className="mt-6 space-y-4">{LOOP.map(([l, d], i) => <li key={l} className="flex gap-4"><span className="display flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-accent text-xl text-accent">{i + 1}</span>
        <div><div className="title text-xl">{l}</div><p className="mt-1 text-mute">{d}</p></div></li>)}</ol>
      <P strong>Puis recommencez. Semaine après semaine. Match après match.</P><P>C’est ainsi que se construit une progression continue.</P>
      <Punch>Ne laissez plus un match se terminer au coup de sifflet final.</Punch>
      <p className="mt-5 text-sm text-mute">XP signifie Expected Points, ou points attendus : un indicateur connu de l’analyse sportive, que MANAGy n’a pas inventé. La boucle XP MANAGy est la manière de l’inscrire dans un cycle continu : observer, analyser, orienter, mesurer.</p></Sec>

    {/* 6 — Démonstration */}
    <Sec><T>Vous avez perdu 1-0. Mais fallait-il vraiment tout changer ?</T>
      <div className="mt-6"><XpReport stats={stats} us="Votre équipe" them="Adversaire" demo /></div>
      <P strong>Le tableau d’affichage vous dit que vous avez perdu.</P>
      <P>L’analyse XP vous aide à comprendre si votre équipe a réellement été dominée. Peut-être que votre organisation était pertinente. Peut-être que votre priorité se trouve ailleurs.</P>
      <P>Imaginez le nombre d’heures d’entraînement que vous pourriez mieux exploiter en distinguant les véritables problèmes des simples impressions.</P>
      <Punch>Ne changez plus ce qui fonctionne simplement parce que vous avez perdu. Ne conservez plus ce qui dysfonctionne simplement parce que vous avez gagné.</Punch>
      <p className="mt-4 text-sm text-mute">Ces chiffres ouvrent des pistes à examiner, selon le contexte du match et la qualité des observations. Ils ne désignent pas à eux seuls une cause.</p></Sec>

    {/* 7 — Projection */}
    <Photo name="team-victory"><div className="px-6 pb-2 pt-24"><Reveal><T>Retrouvez cette fierté particulière des victoires que l’on a construites.</T></Reveal></div></Photo>
    <section className="px-6 pb-14"><Reveal>
      <P strong>Imaginez. Nous sommes dimanche.</P>
      <P>Votre équipe récupère le ballon, enchaîne les passes et construit exactement cette action que vous avez travaillée lors des dernières séances. Le ballon termine au fond des filets.</P>
      <P>Vous serrez le poing. Sur le banc, votre adjoint vous regarde. Vous échangez un sourire. Vous savez tous les deux ce que représente cette action.</P>
      <P strong>Les répétitions. Les corrections. Les choix effectués au fil des semaines.</P>
      <P>Puis vient le coup de sifflet final. Dans le vestiaire, les joueurs chantent. Vous les regardez célébrer.</P>
      <P>Vous ressentez cette satisfaction profonde que connaissent les entraîneurs lorsque le travail accompli ensemble finit par porter ses fruits.</P>
      <Punch>Ce n’est pas seulement la victoire qui vous rend fier. C’est d’avoir contribué à la construire.</Punch>
      <P>MANAGy a été conçu pour vous aider à multiplier les occasions de vivre ces moments.</P></Reveal></section>

    {/* 8 — Gains */}
    <Photo name="coach-training"><div className="px-6 pb-2 pt-24"><Reveal><T>Moins de suppositions. Plus de précision.</T></Reveal></div></Photo>
    <Sec>
      <div className="grid gap-3">{GAINS.map(([t, d], i) => <div key={t} className="rounded-2xl border border-line bg-card p-4"><div className="display text-2xl text-accent">0{i + 1}</div><div className="mt-1 text-lg font-bold">{t}</div><p className="mt-1 text-mute">{d}</p></div>)}</div></Sec>

    {/* 9 — Preuves produit */}
    <section className="py-14"><Reveal>
      <div className="px-6"><T>Votre propre centre de performance. Dans votre poche.</T>{perso.simple && <P>{perso.simple}</P>}</div>
      <div className="snap-x-row mt-7 gap-5 px-[calc(50%-7.75rem)]" role="region" aria-label="Captures de l’application, à faire défiler" tabIndex={0}>
        {CAPTURES.map((c) => <figure key={c.f} className="w-[15.5rem]"><Phone src={`/captures/${c.f}.webp`} alt={c.alt} /><figcaption className="mt-3 text-center font-semibold">{c.t}</figcaption></figure>)}</div>
      <p className="mt-2 text-center text-xs text-mute">Faites défiler · Captures réelles de l’application, données de démonstration.</p>
      <div className="px-6"><P strong>Pas de tableaux Excel interminables. Pas de formation en statistiques. Pas de formules mathématiques à maîtriser.</P>
        <P>Juste des informations visuelles, compréhensibles et exploitables pour mieux préparer votre équipe.</P>
        <P>Vous restez l’entraîneur. Vous conservez votre liberté pédagogique, vos convictions et votre philosophie de jeu.</P>
        <Punch>MANAGy ne vous apprend pas à entraîner. Il vous aide à savoir quoi entraîner.</Punch>
        <Cta where="preuves" className="mt-7" /></div></Reveal></section>

    {/* 10 — Urgence */}
    <Sec alt><T>Le train de l’innovation vient de quitter la gare.</T>
      <P>À chaque révolution technologique, de nouveaux outils apparaissent. Une poignée de précurseurs se les approprie. Ils expérimentent. Ils apprennent. Ils perfectionnent leurs méthodes.</P>
      <P>Pendant ce temps, les autres attendent de voir si cela fonctionne. Lorsque ces derniers décident finalement de s’y mettre, les premiers ont déjà accumulé une expérience considérable.</P>
      <P>L’intelligence artificielle accélère aujourd’hui ce phénomène dans presque tous les métiers.</P>
      <P strong>Pourquoi le football amateur ferait-il exception ?</P>
      <Curves />
      <P>Chaque match que vous analysez peut vous apporter de nouveaux enseignements. Chaque semaine peut affiner votre compréhension de votre équipe. Chaque entraînement peut devenir plus pertinent.</P>
      <P strong>Ce qui crée l’avance, ce n’est pas seulement de posséder un outil. C’est d’avoir appris à l’exploiter avant les autres.</P>
      <Punch>L’avance ne se construit pas en un match. Elle s’accumule chaque semaine.</Punch></Sec>

    {/* 11 — Appartenance */}
    <Photo name="private-coaches-circle"><div className="px-6 pb-2 pt-24"><Reveal><T>MANAGy n’est pas destiné à tous les entraîneurs.</T></Reveal></div></Photo>
    <section className="px-6 pb-14"><Reveal>
      <P>MANAGy rassemble des entraîneurs qui partagent une même conviction : il est toujours possible de progresser dans sa manière d’entraîner.</P>
      <ul className="mt-5 space-y-3 text-lg">{['Des entraîneurs qui acceptent de remettre en question leurs certitudes.', 'Qui préfèrent comprendre plutôt que supposer.', 'Qui considèrent que la préparation d’une victoire commence bien avant l’entrée sur le terrain.'].map((t) => <li key={t} className="flex gap-3"><span className="text-accent">▸</span><span>{t}</span></li>)}</ul>
      <P>C’est pourquoi MANAGy a choisi un développement différent. L’accès aux avantages du cercle privé MANAGy se fait par parrainage. Chaque adhérent peut recommander des entraîneurs avec lesquels il partage cette philosophie.</P>
      {v.sponsored ? <Punch>Et si vous êtes ici aujourd’hui, c’est que quelqu’un a pensé à vous.</Punch>
        : <p className="mt-5 rounded-2xl border border-line bg-card p-4 text-lg">Vous pouvez découvrir MANAGy pendant cinq matchs. Les avantages du cercle privé sont accessibles sur recommandation d’un adhérent.</p>}</Reveal></section>

    {/* 12 — Offre */}
    <section className="px-6 pb-14" id="offre"><Reveal><div className="rounded-3xl border border-accent bg-card p-6" data-testid="offer">
      {v.sponsored ? <>
        <Over>Votre privilège de parrainage</Over><h2 className="title mt-2 text-4xl">Quelqu’un a pensé à vous.</h2>
        <P>Si vous êtes ici, c’est qu’un adhérent MANAGy vous a parrainé. Grâce à cette recommandation, vous n’avez pas les {priceLabel} à payer cette année.</P>
        <div className="mt-6 text-center"><div className="text-mute">Tarif annuel MANAGy : <s data-testid="price">{priceLabel}</s></div><div className="display text-7xl text-accent">0 €</div><div className="mt-1 font-semibold">Votre première année offerte grâce à votre parrain.</div></div>
        <div className="eyebrow mt-6">Vous bénéficiez de</div>
        <ul className="mt-2 space-y-2.5">{['Vos cinq premiers matchs offerts.', 'L’accès au cercle privé MANAGy.', 'La méthode de la boucle XP.', 'L’analyse et les simulations de vos matchs.', 'Le suivi de la progression de votre équipe.', 'Votre centre de performance sur smartphone.'].map((t) => <li key={t} className="flex gap-3"><span className="font-bold text-accent">✓</span>{t}</li>)}</ul>
        <p className="mt-5 text-sm text-mute">Votre gratuité pourra être reconduite chaque année si votre parrain renouvelle son parrainage. Sans reconduction : nouvelle invitation, adhésion au tarif grand public ou arrêt, à votre choix. Aucun prélèvement automatique.</p>
        <Cta where="offre" label="Activer mon année offerte" note="Aucune carte bancaire · Aucun engagement" className="mt-6" />
      </> : <>
        <Over>Découvrez MANAGy</Over><h2 className="title mt-2 text-4xl">Cinq matchs pour découvrir une nouvelle manière de préparer votre équipe.</h2>
        <div className="mt-6 grid grid-cols-2 gap-3 text-center"><div className="rounded-2xl bg-card2 p-4"><div className="display text-5xl text-accent">0 €</div><div className="eyebrow mt-1 leading-tight">Expérimentation · cinq matchs</div></div>
          <div className="rounded-2xl bg-card2 p-4"><div className="display text-5xl" data-testid="price">{priceLabel}</div><div className="eyebrow mt-1 leading-tight">Par an, à l’issue de l’expérimentation</div></div></div>
        <p className="mt-5 text-mute">À la fin des cinq matchs, vous choisissez : demander votre adhésion annuelle, ou arrêter. Aucun prélèvement automatique.</p>
        <p className="mt-3 font-semibold">Si vous bénéficiez d’un parrainage valide, votre première année peut vous être offerte.</p>
        <Cta where="offre" note="Aucune carte bancaire · Aucun engagement" className="mt-6" />
      </>}
    </div></Reveal></section>

    {/* 13 — Garantie */}
    <Sec alt>
      <div className="flex items-center gap-4"><svg viewBox="0 0 48 56" className="h-16 w-14 shrink-0" aria-hidden><path d="M24 2 44 9v17c0 13-8.5 22.5-20 28C12.500 48.500 4 39 4 26V9z" fill="#192635" stroke="#B5F754" strokeWidth="2.5" /><path d="m15 28 6.500 6.500L34 21" fill="none" stroke="#B5F754" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <div><div className="eyebrow text-accent">Garantie 5 matchs — zéro risque financier</div><div className="mt-2 flex gap-1.5" aria-hidden>{[1, 2, 3, 4, 5].map((i) => <span key={i} className="display flex h-9 w-9 items-center justify-center rounded-full border-2 border-accent text-accent">{i}</span>)}</div></div></div>
      <h2 className="title mt-5 text-[2.5rem]">Notre garantie : cinq matchs pour vous convaincre.</h2>
      {v.sponsored && <P>Nous ne voulons pas que vous rejoigniez MANAGy uniquement parce que votre parrain vous l’a recommandé.</P>}
      <P>Nous voulons que vous le rejoigniez parce que vous avez constaté, par vous-même, ce qu’il peut vous apporter.</P>
      <P strong>Analysez vos cinq prochaines rencontres. Testez vos simulations. Expérimentez la boucle XP.</P>
      <P>À l’issue de ces cinq matchs, posez-vous une seule question :</P>
      <p className="title mt-4 text-2xl">« Est-ce que MANAGy m’aide à mieux préparer mon équipe ? »</p>
      <P>Si la réponse est non, vous êtes libre de partir. Vous n’aurez rien dépensé.</P>
      <P>{v.sponsored ? 'Si la réponse est oui, confirmez votre adhésion et profitez de votre année offerte grâce à votre parrainage.' : `Si la réponse est oui, demandez votre adhésion annuelle à ${priceLabel}, ou faites valoir un parrainage valide.`}</P>
      <P strong>Vous n’avez rien à payer pour essayer. Vous n’avez rien à installer depuis un store. Vous avez simplement cinq matchs pour découvrir une nouvelle manière de préparer votre équipe.</P></Sec>

    <Faq />

    {/* Dernier appel */}
    <Photo name="coach-future"><div className="px-6 pb-12 pt-28"><Reveal>
      <T>Votre prochain avantage commence avant votre prochain match.</T>
      <P strong>Les outils ont changé. Les opportunités aussi. Votre passion, elle, reste la même.</P>
      <Cta where="final" className="mt-7" label={v.sponsored ? 'Activer mon invitation MANAGy' : `Commencer mes ${OFFER.trialMatches} matchs gratuits`}
        note={v.sponsored ? `${priceLabel} offerts cette année · ${OFFER.trialMatches} matchs pour vous convaincre` : 'Sans carte bancaire · Sans engagement'} />
      <div className="mt-12 text-center"><div className="display text-3xl text-accent">MANAGy.</div><div className="mt-1 font-semibold">Observez. Comprenez. Progressez.</div><div className="mt-1 text-sm text-mute">Le cercle privé des entraîneurs qui ne cessent jamais d’apprendre.</div></div>
      <div className="mt-8 flex justify-center gap-5 text-sm text-mute"><button className="underline" onClick={() => go('/confidentialite')}>Confidentialité et conditions</button><button className="underline" onClick={() => go('/')}>J’ai déjà un compte</button></div>
      <p className="mt-4 text-center text-xs text-mute">Photographies d’illustration générées par intelligence artificielle. Captures d’écran réelles de l’application.</p>
    </Reveal></div></Photo>

    {/* Bandeau fixe */}
    <div className={cx('fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur transition-transform duration-200', sticky ? 'translate-y-0' : 'translate-y-full')} aria-hidden={!sticky} data-testid="sticky">
      <div className="safe-b mx-auto flex max-w-xl items-center gap-3 px-4 pt-2.5">
        <div className="min-w-0 flex-1 leading-tight">{v.sponsored ? <><div><s className="text-mute">{priceLabel}</s> <b className="text-accent">0 € cette année</b></div><div className="text-sm text-mute">Grâce à votre parrain.</div></>
          : <><div className="font-bold">{OFFER.trialMatches} matchs gratuits</div><div className="text-sm text-mute">Sans carte bancaire.</div></>}</div>
        <button tabIndex={sticky ? 0 : -1} onClick={() => ctx.activate('sticky')} className="min-h-12 shrink-0 rounded-xl bg-accent px-5 font-extrabold text-onaccent">{v.sponsored ? 'Activer mon accès' : 'Essayer MANAGy'}</button>
      </div></div>
  </main></LandingCtx.Provider>;
}
