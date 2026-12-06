import { useEffect, useRef, useState } from 'react';
import { CATEGORIES, QUIZ, quizTransition } from '../../shared/catalog';
import { api } from '../api';
import { Btn, Card, ErrorBox, Spinner, useLoad } from '../ui';

type Go = (to: string, replace?: boolean) => void;
interface Info { kind: 'coach' | 'cocoach'; inviter: string; team: string | null; quizDone: boolean }

/** Parcours d'invitation : quiz (une minute), transition personnalisée, présentation, activation. `token` nul : simple découverte. */
export default function Invite({ token, go }: { token: string | null; go: Go }) {
  const { data, error } = useLoad<Info | null>(() => (token ? api('/api/invite/' + token) : Promise.resolve(null)), [token]);
  const me = useLoad(() => api('/api/me'), []);
  const [step, setStep] = useState<'quiz' | 'bridge' | 'landing' | 'activate'>('quiz'), [answers, setAnswers] = useState<Record<string, string>>({}), [q, setQ] = useState(0);
  useEffect(() => { if (data?.kind === 'cocoach') setStep('activate'); }, [data]);
  if (error) return <main className="mx-auto max-w-sm px-5 py-16 text-center"><div className="display text-3xl text-accent">MANAGy</div><p className="mt-6 text-lg">{error}</p>
    <p className="mt-2 text-mute">Demandez une nouvelle invitation à la personne qui vous l’a transmise.</p><Btn kind="ghost" className="mt-6" onClick={() => go('/')}>J’ai déjà un compte</Btn></main>;
  if (token && !data) return <Spinner />;
  const answer = (id: string, a: string) => {
    const next = { ...answers, [id]: a }; setAnswers(next);
    if (q + 1 < QUIZ.length) setQ(q + 1);
    else { setStep('bridge'); if (token) api(`/api/invite/${token}/quiz`, { body: { answers: next } }).catch(() => {}); }
  };
  if (step === 'quiz') {
    const cur = QUIZ[q];
    return <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-8">
      <div className="display text-2xl text-accent">MANAGy</div>
      {q === 0 && <p className="mt-3 text-mute">{data ? `${data.inviter} vous invite à découvrir MANAGy. ` : ''}Sept questions, une minute.</p>}
      <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-card2" role="progressbar" aria-valuenow={q + 1} aria-valuemin={1} aria-valuemax={QUIZ.length}><div className="h-full bg-accent transition-all" style={{ width: `${((q + 1) / QUIZ.length) * 100}%` }} /></div>
      <div key={cur.id} className="rise mt-8 flex-1"><div className="eyebrow">Question {q + 1} sur {QUIZ.length}</div><h1 className="mt-2 text-2xl font-extrabold leading-tight">{cur.q}</h1>
        <div className="mt-6 space-y-3">{cur.a.map((a) => <button key={a} onClick={() => answer(cur.id, a)} className="min-h-16 w-full rounded-2xl border-2 border-line bg-card px-4 text-left text-lg font-semibold active:border-accent">{a}</button>)}</div></div>
      {q > 0 && <button className="py-3 text-sm text-mute underline" onClick={() => setQ(q - 1)}>Question précédente</button>}
    </main>;
  }
  if (step === 'bridge') return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
    <div className="rise"><p className="text-2xl font-bold leading-snug">{quizTransition(answers)}</p>
      <p className="display mt-6 text-2xl text-accent">C’est précisément pour cela que MANAGy a été créé.</p><Btn big className="mt-8 w-full" onClick={() => { setStep('landing'); scrollTo(0, 0); }}>Découvrir MANAGy</Btn></div></main>;
  if (step === 'landing') return <Landing invited={!!token} onActivate={() => { setStep('activate'); scrollTo(0, 0); }} />;
  return <Activate token={token!} info={data!} logged={me.data?.user ?? null} go={go} />;
}

function Activate({ token, info, logged, go }: { token: string; info: Info; logged: { name: string } | null; go: Go }) {
  const [f, setF] = useState({ memberCode: '', name: '', email: '', password: '', teamName: '', club: '', category: 'U14' }), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try { const r = await api(`/api/invite/${token}/activate`, { body: f }); if (r.teamId) localStorage.setItem('managy-team', r.teamId); location.href = '/'; } catch (x: any) { setError(x.message); setBusy(false); }
  };
  return <main className="mx-auto max-w-md px-5 py-8">
    <div className="display text-2xl text-accent">MANAGy</div>
    <h1 className="mt-3 text-2xl font-extrabold">{info.kind === 'cocoach' ? `Rejoindre ${info.team}` : 'Activer mon invitation'}</h1>
    <p className="mt-1 text-mute">{info.kind === 'cocoach' ? `${info.inviter} vous invite à suivre l’équipe avec lui : mêmes matchs, mêmes analyses, cahier partagé.` : `Invitation de ${info.inviter}. Créez votre compte et votre première équipe.`}</p>
    <form className="mt-6 space-y-3" onSubmit={submit}>
      {logged ? <Card><p>Connecté en tant que <b>{logged.name}</b>. L’équipe sera ajoutée à votre compte.</p></Card> : <>
        <label className="block"><span className="eyebrow">Code adhérent</span><input className="field mt-1" required inputMode="numeric" autoComplete="off" maxLength={40} value={f.memberCode} onChange={set('memberCode')} />
          <span className="mt-1 block text-sm text-mute">Transmis par la personne qui vous invite. Sans ce code, l’inscription n’est pas possible.</span></label>
        <label className="block"><span className="eyebrow">Votre prénom et nom</span><input className="field mt-1" required maxLength={80} autoComplete="name" value={f.name} onChange={set('name')} /></label>
        <label className="block"><span className="eyebrow">Adresse e-mail</span><input className="field mt-1" type="email" required autoComplete="username" value={f.email} onChange={set('email')} /></label>
        <label className="block"><span className="eyebrow">Mot de passe (8 caractères minimum)</span><input className="field mt-1" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} /></label></>}
      {info.kind === 'coach' && <>
        <label className="block"><span className="eyebrow">Nom de votre équipe</span><input className="field mt-1" required maxLength={60} placeholder="Ex. U14 D1" value={f.teamName} onChange={set('teamName')} /></label>
        <label className="block"><span className="eyebrow">Club (facultatif)</span><input className="field mt-1" maxLength={60} value={f.club} onChange={set('club')} /></label>
        <label className="block"><span className="eyebrow">Catégorie</span><select className="field mt-1" value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label></>}
      {error && <ErrorBox>{error}</ErrorBox>}
      <Btn type="submit" big className="w-full" disabled={busy}>{info.kind === 'cocoach' ? 'Rejoindre l’équipe' : 'Créer mon compte'}</Btn>
      {!logged && <p className="text-center text-sm text-mute">Déjà membre ? <button type="button" className="underline" onClick={() => go('/')}>Connectez-vous</button>, puis rouvrez ce lien.</p>}
      <p className="text-xs text-mute">MANAGy enregistre uniquement des statistiques collectives : aucun nom de joueur, aucune photo. Les tirs relevés, rendus anonymes, peuvent servir à améliorer le modèle statistique.</p>
    </form>
  </main>;
}

function Reveal({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null), [on, setOn] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.15 }); if (ref.current) o.observe(ref.current); return () => o.disconnect(); }, []);
  return <section ref={ref} className={'px-6 py-12 transition-all duration-700 ' + (on ? 'opacity-100' : 'translate-y-6 opacity-0')}>{children}</section>;
}
const H = ({ children }: { children: React.ReactNode }) => <h2 className="display text-3xl leading-[1.05]">{children}</h2>;
const P = ({ children }: { children: React.ReactNode }) => <p className="mt-4 text-lg leading-relaxed text-mute">{children}</p>;

const Price = () => <div className="mt-6 rounded-2xl border border-accent bg-card p-4 text-center" data-testid="price">
  <div className="eyebrow">Tarif pour les non-adhérents MANAGy</div><div className="display mt-1 text-4xl text-accent">998 € <span className="text-xl text-ink">/ an</span></div></div>;

export function Landing({ invited, onActivate }: { invited: boolean; onActivate: () => void }) {
  return <main className="mx-auto max-w-xl">
    <section className="relative flex min-h-[92dvh] flex-col justify-end overflow-hidden px-6 pb-12 pt-10">
      <div aria-hidden className="absolute inset-0 -z-10" style={{ background: 'radial-gradient(120% 60% at 50% 0%, #1d3b2a 0%, #0C1210 60%), repeating-linear-gradient(90deg, transparent 0 48px, rgba(185,245,54,0.04) 48px 96px)' }} />
      <div className="display text-2xl text-accent">MANAGy</div>
      <h1 className="display mt-8 text-[2.6rem] leading-[1]">Les professionnels ont changé leur manière de s’entraîner.</h1>
      <p className="display mt-4 text-2xl text-accent">Et si votre équipe pouvait en profiter ?</p>
      <P>Les outils d’analyse du sport professionnel, désormais accessibles aux entraîneurs de football amateur.</P>
      <p className="mt-4 text-lg">Sans matériel coûteux. Sans connaissances en statistiques. Sans perdre de temps.</p>
      <div className="mt-8 flex gap-2">{[['2,4', 'Attendus créés'], ['1,1', 'Attendus subis'], ['64 %', 'Territoire']].map(([v, l]) => <div key={l} className="flex-1 rounded-xl border border-line bg-card/80 px-2 py-3 text-center"><div className="display text-3xl text-accent">{v}</div><div className="eyebrow mt-1">{l}</div></div>)}</div>
      <p className="mt-2 text-xs text-mute">Exemple d’écran, données fictives.</p>
    </section>
    <Reveal><H>Le score ne raconte pas toujours le match.</H>
      <P>Vous venez de perdre 2-0. Pourtant, votre équipe a dominé. Elle s’est créé des occasions. Elle a joué dans le camp adverse.</P>
      <P>Fallait-il vraiment changer votre organisation ? Travailler davantage la finition ? Ou simplement continuer dans la même direction ?</P>
      <p className="mt-4 text-lg">Le résultat est incontestable. Son interprétation l’est beaucoup moins.</p><p className="mt-2 text-lg font-bold text-accent">MANAGy vous aide à faire la différence.</p>
      <div className="mt-6 rounded-2xl border border-line bg-card p-4 text-center"><div className="display text-4xl">0 — 2</div><div className="mt-1 text-mute">Score attendu <b className="text-data">2,65 — 0,85</b></div></div></Reveal>
    <Reveal><H>Aux États-Unis, les données ont changé le sport.</H>
      <P>Pendant longtemps, les entraîneurs de basketball se sont appuyés principalement sur leur expérience et leur intuition. Puis certaines équipes de NBA ont commencé à poser une question différente.</P>
      <p className="mt-4 text-lg">Non plus seulement : « Comment mieux tirer ? »<br /><b className="text-accent">Mais aussi : « Quels tirs rapportent le plus de points ? »</b></p>
      <P>En étudiant des milliers de situations, elles ont remis en question les habitudes de jeu et modifié leur manière de construire leurs attaques. Elles n’ont pas remplacé le talent des joueurs. Elles ont utilisé les données pour mieux l’exploiter.</P>
      <p className="mt-4 text-lg font-bold">Pourquoi cette approche devrait-elle être réservée aux professionnels ?</p></Reveal>
    <Reveal><H>Votre intuition est précieuse. Donnez-lui de nouveaux outils.</H>
      <P>Votre expérience vous permet de ressentir le jeu. MANAGy vous permet de mesurer ce qui s’y passe.</P>
      <ul className="mt-5 space-y-3 text-lg">{['Votre équipe crée-t-elle suffisamment d’occasions ?', 'Sont-elles réellement dangereuses ?', 'Votre défense protège-t-elle efficacement son but ?', 'Les derniers entraînements semblent-ils porter leurs fruits ?'].map((t) => <li key={t} className="flex gap-3"><span className="text-accent">▸</span>{t}</li>)}</ul>
      <p className="mt-5 text-lg font-bold">Des réponses concrètes pour des décisions plus éclairées.</p></Reveal>
    <Reveal><H>Un parent. Un téléphone. Un match.</H>
      <p className="mt-4 text-lg">Pas de caméra. Pas de capteur GPS. Pas de logiciel compliqué.</p>
      <P>Quelques minutes avant la rencontre, transmettez un lien à un parent volontaire. Depuis son téléphone, il relève les tirs des deux équipes. À la fin du match, MANAGy transforme ces observations en statistiques et en pistes de travail.</P>
      <p className="mt-4 text-lg font-bold text-accent">Vous n’avez aucun calcul à faire.</p></Reveal>
    <Reveal><H>Votre prochain entraînement commence par une meilleure question.</H>
      <P>MANAGy identifie les tendances de votre équipe et vous aide à déterminer les axes à privilégier.</P>
      <div className="mt-5 flex flex-wrap gap-2">{['Finition', 'Animation offensive', 'Organisation défensive', 'Transitions', 'Coups de pied arrêtés'].map((t) => <span key={t} className="rounded-full border border-accent px-3 py-1.5 font-semibold text-accent">{t}</span>)}</div>
      <P>Vous restez libre de construire vos séances. Parce qu’aucune donnée ne remplacera jamais votre connaissance de vos joueurs.</P></Reveal>
    <Reveal><H>Le football amateur mérite aussi ses outils professionnels.</H>
      <P>MANAGy est une communauté d’entraîneurs curieux, passionnés et désireux de progresser. L’accès se fait uniquement sur invitation.</P>
      {invited ? <><p className="mt-4 text-lg">Si vous êtes ici, c’est qu’un membre de cette communauté a pensé à vous.</p><p className="mt-2 text-lg font-bold">À votre tour de découvrir votre équipe autrement.</p>
        <Price /><p className="mt-3 text-mute">Votre invitation s’active avec le <b className="text-ink">code adhérent</b> transmis par la personne qui vous invite.</p>
        <Btn big className="glow mt-6 w-full" onClick={onActivate}>Activer mon invitation</Btn></>
        : <><Price /><p className="mt-4 rounded-2xl border border-line bg-card p-4 text-lg">Pour rejoindre MANAGy, demandez une invitation et son code adhérent à un entraîneur déjà membre.</p></>}
      <p className="mt-4 text-center text-mute">Aucune application à télécharger.<br />Accessible directement depuis votre téléphone.</p>
      <p className="mt-8 text-center text-sm text-mute">MANAGy s’inspire de la démarche des professionnels, avec un modèle simplifié adapté au football amateur : ses chiffres sont des estimations, pas des mesures scientifiques.</p>
      <p className="display mt-6 text-center text-accent">MANAGy — Observez. Comprenez. Progressez.</p></Reveal>
  </main>;
}
