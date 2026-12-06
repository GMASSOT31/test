import { useEffect, useRef, useState } from 'react';
import { CATEGORIES } from '../../shared/catalog';
import { OFFER, QUIZ, priceLabel } from '../../shared/offer';
import { api } from '../api';
import { Btn, ErrorBox, Spinner, cx } from '../ui';
import Landing, { type Variant } from './Landing';

type Go = (to: string, replace?: boolean) => void;
type Step = 'intro' | 'quiz' | 'landing' | 'signup';
interface Saved { step: Step; q: number; answers: Record<string, string> }

/** Parcours d'acquisition : introduction, cinq questions, présentation, inscription. `token` nul : visiteur grand public. */
export default function Join({ token, go }: { token: string | null; go: Go }) {
  const key = 'managy-join:' + (token ?? 'public');
  const saved = useRef<Saved | null>((() => { try { return JSON.parse(sessionStorage.getItem(key) ?? 'null'); } catch { return null; } })()).current;
  const [ref, setRef] = useState<{ loading: boolean; valid: boolean; sponsor: string | null; needCode: boolean }>({ loading: !!token, valid: false, sponsor: null, needCode: false });
  const [step, setStep] = useState<Step>(saved?.step ?? 'intro'), [q, setQ] = useState(saved?.q ?? 0), [answers, setAnswers] = useState<Record<string, string>>(saved?.answers ?? {});
  useEffect(() => { // le parrainage est vérifié par le serveur : une adresse modifiée ne donne droit à rien
    if (!token) return;
    api('/api/ref/' + token).then((r) => setRef({ loading: false, valid: true, sponsor: r.sponsor, needCode: !!r.needCode })).catch(() => setRef({ loading: false, valid: false, sponsor: null, needCode: false }));
  }, [token]);
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify({ step, q, answers })); } catch { /* stockage indisponible */ } scrollTo(0, 0); }, [step, q]); // eslint-disable-line
  const variant: Variant = { sponsored: ref.valid, sponsor: ref.sponsor }, tag = ref.valid ? 'sponsored' : 'public';
  const track = (name: string, detail = '') => { api('/api/track', { body: { name, variant: tag, detail } }).catch(() => {}); };
  useEffect(() => { if (step === 'landing' && !ref.loading) track('landing_viewed'); }, [step, ref.loading]); // eslint-disable-line
  if (ref.loading) return <Spinner />;

  if (step === 'intro') return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
    <div className="rise">
      <div className="display text-5xl text-accent">MANAGy.</div><div className="eyebrow mt-1">Cercle privé des entraîneurs</div>
      {ref.valid && <p className="title mt-10 text-3xl" data-testid="intro-sponsor">{ref.sponsor ? `${ref.sponsor} vous invite à rejoindre MANAGy.` : 'Un adhérent vous invite à rejoindre MANAGy.'}</p>}
      {token && !ref.valid && <p className="mt-10 rounded-2xl border border-warn p-4" role="status">Cette invitation n’est pas reconnue. Vous pouvez tout de même découvrir MANAGy.</p>}
      <p className={cx('text-xl leading-relaxed', ref.valid || token ? 'mt-5' : 'mt-10')}>Découvrez en quelques questions comment les méthodes d’analyse du football professionnel pourraient vous aider à faire progresser votre équipe.</p>
      <p className="mt-3 text-mute">Cinq questions · moins d’une minute</p>
      <Btn big className="mt-8 w-full" onClick={() => { track('funnel_started'); setStep('quiz'); }}>C’est parti</Btn>
      <button className="mt-4 w-full py-2 text-sm text-mute underline" onClick={() => setStep('landing')}>Voir directement la présentation</button>
    </div></main>;

  if (step === 'quiz') {
    const cur = QUIZ[q];
    const pick = (a: string) => { // la réponse fait passer à la question suivante, sans bouton « suivant »
      const next = { ...answers, [cur.id]: a }; setAnswers(next); track('funnel_question_answered', `${cur.id}:${a}`);
      if (q + 1 < QUIZ.length) setQ(q + 1); else { track('funnel_completed'); setStep('landing'); }
    };
    return <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-6 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-3">
        <button onClick={() => (q ? setQ(q - 1) : setStep('intro'))} aria-label="Question précédente" className="h-11 w-11 shrink-0 rounded-full border border-line text-xl">‹</button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-card" role="progressbar" aria-valuemin={1} aria-valuemax={QUIZ.length} aria-valuenow={q + 1} aria-label={`Question ${q + 1} sur ${QUIZ.length}`}>
          <div className="h-full bg-accent transition-all duration-300" style={{ width: `${((q + 1) / QUIZ.length) * 100}%` }} /></div>
        <span className="w-9 text-right text-sm text-mute">{q + 1}/{QUIZ.length}</span>
      </div>
      <div key={cur.id} className="rise flex flex-1 flex-col justify-center py-6">
        <h1 className="title text-[2.1rem]">{cur.q}</h1>
        <div className="mt-7 space-y-3">{cur.a.map((a) => <button key={a.id} onClick={() => pick(a.id)} aria-pressed={answers[cur.id] === a.id}
          className={cx('min-h-16 w-full rounded-2xl border-2 px-4 py-3 text-left text-lg font-semibold transition active:scale-[0.99]', answers[cur.id] === a.id ? 'border-accent bg-card' : 'border-line bg-card')}>{a.label}</button>)}</div>
      </div>
    </main>;
  }
  if (step === 'landing') return <Landing variant={variant} answers={answers} go={go} track={track}
    notice={token && !ref.valid ? 'Cette invitation n’est pas reconnue : vous découvrez l’offre grand public.' : null}
    onActivate={() => { track('signup_started'); setStep('signup'); }} />;
  return <Signup token={ref.valid ? token : null} variant={variant} needCode={ref.needCode} answers={answers} onBack={() => setStep('landing')} go={go} />;
}

function Signup({ token, variant, needCode, answers, onBack, go }: { token: string | null; variant: Variant; needCode: boolean; answers: Record<string, string>; onBack: () => void; go: Go }) {
  const [f, setF] = useState({ name: '', email: '', password: '', teamName: '', category: 'U14', memberCode: '' }), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await api('/api/signup', { body: { ...f, ref: token, answers } });
      localStorage.setItem('managy-team', r.teamId); localStorage.setItem('managy-welcome', r.exampleId);
      location.href = '/';
    } catch (x: any) { setError(x.message); setBusy(false); }
  };
  return <main className="mx-auto max-w-md px-6 pb-10 pt-[max(1.25rem,env(safe-area-inset-top))]">
    <button onClick={onBack} className="text-sm font-semibold text-mute">‹ Retour à la présentation</button>
    <div className="display mt-4 text-3xl text-accent">MANAGy.</div>
    <h1 className="title mt-3 text-4xl">{variant.sponsored ? 'Activer mon invitation' : 'Commencer mes 5 matchs'}</h1>
    {/* Conditions affichées avant l'activation */}
    <div className="mt-4 rounded-2xl border border-line bg-card p-4 text-sm" data-testid="conditions">
      {variant.sponsored ? <>
        <p className="font-bold text-accent">{variant.sponsor ? `Parrainé par ${variant.sponsor}` : 'Invitation reconnue'}</p>
        <p className="mt-1">{OFFER.trialMatches} matchs d’essai gratuits. Ensuite, si vous confirmez : première année offerte (au lieu de {priceLabel}), reconductible si votre parrain renouvelle.</p></>
        : <p>{OFFER.trialMatches} matchs d’essai gratuits. Ensuite, si vous souhaitez continuer : {priceLabel} par an, sur demande explicite de votre part, ou première année offerte avec un parrainage valide.</p>}
      <p className="mt-1 text-mute">Aucune carte bancaire. Aucun prélèvement automatique. Vous arrêtez quand vous voulez.</p>
    </div>
    <form className="mt-5 space-y-3" onSubmit={submit}>
      <label className="block"><span className="eyebrow">Votre prénom</span><input className="field mt-1" required maxLength={80} autoComplete="given-name" value={f.name} onChange={set('name')} /></label>
      <label className="block"><span className="eyebrow">Adresse e-mail</span><input className="field mt-1" type="email" required autoComplete="username" value={f.email} onChange={set('email')} /></label>
      <label className="block"><span className="eyebrow">Choisissez un mot de passe (8 caractères minimum)</span><input className="field mt-1" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} /></label>
      <div className="flex gap-3">
        <label className="block min-w-0 flex-1"><span className="eyebrow">Nom de votre équipe</span><input className="field mt-1" required maxLength={60} placeholder="Ex. U14 D1" value={f.teamName} onChange={set('teamName')} /></label>
        <label className="block w-36"><span className="eyebrow">Catégorie</span><select className="field mt-1" value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
      </div>
      {needCode && variant.sponsored && <label className="block"><span className="eyebrow">Code adhérent</span><input className="field mt-1" required inputMode="numeric" autoComplete="off" maxLength={40} value={f.memberCode} onChange={set('memberCode')} />
        <span className="mt-1 block text-sm text-mute">Transmis par la personne qui vous invite.</span></label>}
      {error && <ErrorBox>{error}</ErrorBox>}
      <Btn type="submit" big className="w-full" disabled={busy}>{variant.sponsored ? 'Activer mon accès' : 'Créer mon accès'}</Btn>
      <p className="text-center text-sm text-mute">Déjà membre ? <button type="button" className="underline" onClick={() => go('/')}>Connectez-vous</button></p>
      <p className="text-xs text-mute">MANAGy enregistre uniquement des statistiques collectives : aucun nom de joueur, aucune photo. <button type="button" className="underline" onClick={() => go('/confidentialite')}>Confidentialité et conditions</button></p>
    </form>
  </main>;
}
