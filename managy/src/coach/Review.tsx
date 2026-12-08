import { useState } from 'react';
import type { Drill } from '../../shared/drills';
import { OBSERVATIONS, POSITIONS, positionDrill, type PosId, type PositionWork, type Review } from '../../shared/positions';
import { api, dateFr } from '../api';
import { Btn, Card, Chip, Empty, ErrorBox, Spinner, cx, useLoad } from '../ui';
import type { Go, Team } from './shared';

/** Petit terrain où la zone du poste est allumée. */
export function PosIcon({ pos, className }: { pos: PosId; className?: string }) {
  const zone: Record<PosId, [number, number, number, number][]> = {
    gk: [[9, 18.500, 6, 3]], dc: [[7, 14, 10, 3.500]], lat: [[3, 12.500, 3.500, 6], [17.500, 12.500, 3.500, 6]],
    mil: [[6, 9.500, 12, 3.500]], ail: [[3, 4, 3.500, 6], [17.500, 4, 3.500, 6]], att: [[8, 3.500, 8, 3.500]],
  };
  return <svg viewBox="0 0 24 24" className={className ?? 'h-9 w-9'} fill="none" stroke="currentColor" strokeWidth="1.300" aria-hidden>
    <rect x="2" y="2" width="20" height="20" rx="3" opacity="0.55" /><path d="M2 12h20" opacity="0.4" />
    {zone[pos].map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx="1.200" fill="var(--color-accent)" stroke="none" />)}
  </svg>;
}

/** Entrée de « Analyser » : deux lectures du même match. */
export function AnalyseHub({ go }: { go: Go }) {
  const tiles = [
    { id: 'auto', to: '/analyse/auto', title: 'Analyse automatique', text: 'L’algorithme MANAGy seul : points attendus, occasions, occupation du terrain.', icon: 'M4 20V11M10 20V4M16 20v-6M21 20H3M19 7l-3-3-3 3' },
    { id: 'coach', to: '/analyse/coach', title: 'Affinée par le coach', text: 'Ajoutez votre regard, poste par poste, pour obtenir des ateliers ciblés.', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0M17 9l1.500 1.500L21 8' },
  ];
  return <div className="flex flex-col gap-3.5 pt-1" data-testid="analyse-hub">
    {tiles.map((t) => <button key={t.id} data-choice={t.id} onClick={() => go(t.to)} className="neo flex min-h-32 w-full items-center gap-4 rounded-[2rem] px-5 py-5 text-left transition active:scale-[0.985]">
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-card2"><svg viewBox="0 0 24 24" className="h-8 w-8 text-accent" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg></span>
      <span className="min-w-0 flex-1"><span className="display block text-3xl">{t.title}</span><span className="mt-1.5 block leading-snug text-mute">{t.text}</span></span>
      <span aria-hidden className="text-3xl opacity-60">›</span>
    </button>)}
  </div>;
}

interface Row { id: string; demo: boolean; opponent: string; date: string; status: string; score: number[]; reviewed: number | null }
/** Liste des rencontres à apprécier. */
export function CoachReviews({ team, go }: { team: Team; go: Go }) {
  const { data, error } = useLoad(() => api<{ matches: Row[] }>(`/api/teams/${team.id}/matches`), [team.id]);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Spinner />;
  const list = data.matches.filter((m) => m.status === 'finished' && !m.demo);
  return <div className="space-y-3" data-testid="reviews">
    <button onClick={() => go('/analyse')} className="text-sm font-semibold text-mute">‹ Analyser</button>
    <h1 className="display text-3xl">Votre regard, match par match</h1>
    <p className="text-mute">Choisissez une rencontre. Deux minutes, des questions fermées, et vos ateliers par poste apparaissent dans « Planifier ».</p>
    {!list.length ? <Empty>Aucune rencontre terminée pour le moment.</Empty> : list.map((m) => <Card key={m.id} onClick={() => go('/analyse/coach/' + m.id)}>
      <div className="flex items-center justify-between gap-2 text-sm text-mute"><span>{dateFr(m.date)}</span>{m.reviewed != null ? <Chip tone="accent">Complété · {m.reviewed} poste{m.reviewed > 1 ? 's' : ''}</Chip> : <Chip tone="data">À compléter</Chip>}</div>
      <div className="mt-1 flex items-center gap-2"><span className="min-w-0 flex-1 truncate font-bold">{m.opponent}</span><span className="display text-2xl">{m.score[0]} — {m.score[1]}</span></div>
    </Card>)}
  </div>;
}

/** Parcours d'appréciation d'une rencontre : les postes concernés, puis des questions fermées pour chacun. */
export function ReviewQuiz({ id, team, go }: { id: string; team: Team; go: Go }) {
  const { data, error } = useLoad(() => api<{ match: { opponent: string; date: string; review: Review | null }; stats: { us: { goals: number }; them: { goals: number } } }>('/api/matches/' + id), [id]);
  const [picked, setPicked] = useState<PosId[] | null>(null), [answers, setAnswers] = useState<Review>({}), [step, setStep] = useState(0), [done, setDone] = useState(false), [err, setErr] = useState('');
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Spinner />;
  const sel = picked ?? (data.match.review ? (Object.keys(data.match.review) as PosId[]) : []), ans = picked ? answers : (data.match.review ?? {});
  const start = () => { if (!picked) { setPicked(sel); setAnswers(ans); } };
  const togglePos = (p: PosId) => { start(); const base = picked ?? sel; setPicked(base.includes(p) ? base.filter((x) => x !== p) : POSITIONS.map((x) => x.id).filter((x) => base.includes(x) || x === p)); };
  const toggleObs = (p: PosId, o: string) => { const cur = ans[p] ?? []; setAnswers({ ...ans, [p]: cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o] }); };
  const save = async () => {
    setErr('');
    try { await api('/api/matches/' + id, { method: 'PATCH', body: { review: Object.fromEntries(sel.map((p) => [p, ans[p] ?? []])) } }); setDone(true); scrollTo(0, 0); } catch (e: any) { setErr(e.message); }
  };
  const head = <><button onClick={() => go('/analyse/coach')} className="text-sm font-semibold text-mute">‹ Toutes les rencontres</button>
    <p className="text-sm text-mute">{team.name} {data.stats.us.goals} — {data.stats.them.goals} {data.match.opponent} · {dateFr(data.match.date)}</p></>;

  if (done) {
    const n = sel.reduce((a, p) => a + (ans[p] ?? []).filter((o) => o.includes('_') && OBSERVATIONS.find((x) => x.id === o)?.tone === 'minus').length, 0);
    return <div className="space-y-4" data-testid="review-done">{head}
      <Card glow><div className="display text-3xl text-accent">C’est noté.</div>
        <p className="mt-2 text-lg">{n ? `${n} atelier${n > 1 ? 's' : ''} ciblé${n > 1 ? 's' : ''} vous attend${n > 1 ? 'ent' : ''} dans « Planifier ».` : 'Aucun point à travailler relevé : vos points d’appui sont enregistrés.'}</p>
        <Btn big className="mt-4 w-full" onClick={() => go('/seances')}>Voir mes ateliers par poste</Btn>
        <Btn kind="ghost" className="mt-2 w-full" onClick={() => go('/analyse/coach')}>Apprécier un autre match</Btn></Card></div>;
  }
  if (step === 0) return <div className="space-y-4" data-testid="review-positions">{head}
    <h1 className="display text-3xl">Sur quels postes avez-vous une observation ?</h1>
    <p className="text-mute">Cochez seulement ceux où vous avez vu quelque chose d’utile. Les autres, on les laisse.</p>
    <div className="grid grid-cols-2 gap-3">{POSITIONS.map((p) => { const on = sel.includes(p.id); return <button key={p.id} onClick={() => togglePos(p.id)} aria-pressed={on}
      className={cx('flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-3xl border-2 px-2 font-bold', on ? 'border-accent bg-card' : 'border-line bg-card2 text-mute')}>
      <PosIcon pos={p.id} />{p.label}</button>; })}</div>
    <Btn big className="w-full" disabled={!sel.length} onClick={() => { start(); setStep(1); scrollTo(0, 0); }}>Continuer</Btn>
  </div>;

  const pos = POSITIONS.find((p) => p.id === sel[step - 1])!, mine = ans[pos.id] ?? [], last = step === sel.length;
  const group = (tone: 'minus' | 'plus', title: string) => <div><div className="eyebrow mb-2">{title}</div>
    <div className="flex flex-col gap-2">{OBSERVATIONS.filter((o) => o.pos === pos.id && o.tone === tone).map((o) => { const on = mine.includes(o.id); return <button key={o.id} onClick={() => toggleObs(pos.id, o.id)} aria-pressed={on}
      className={cx('flex min-h-13 items-center gap-3 rounded-full border-2 px-4 text-left font-semibold', on ? (tone === 'minus' ? 'border-warn bg-card' : 'border-accent bg-card') : 'border-line bg-card2')}>
      <span aria-hidden className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-sm', on ? (tone === 'minus' ? 'border-warn bg-warn text-bg' : 'border-accent bg-accent text-onaccent') : 'border-line')}>{on ? '✓' : ''}</span>{o.label}</button>; })}</div></div>;
  return <div className="space-y-4" data-testid="review-questions">{head}
    <div className="flex items-center gap-3"><span className="text-accent"><PosIcon pos={pos.id} className="h-11 w-11" /></span><div><div className="eyebrow">Poste {step} sur {sel.length}</div><h1 className="display text-3xl">{pos.label}</h1></div></div>
    {group('minus', 'Ce qui a péché')}
    {group('plus', 'Ce qui a été bon')}
    {err && <ErrorBox>{err}</ErrorBox>}
    <div className="flex gap-2"><Btn kind="ghost" onClick={() => { setStep(step - 1); scrollTo(0, 0); }}>Retour</Btn>
      <Btn big className="flex-1" onClick={() => (last ? save() : (setStep(step + 1), scrollTo(0, 0)))}>{last ? 'Valider mon appréciation' : 'Poste suivant'}</Btn></div>
  </div>;
}

function DrillCard({ d: x }: { d: Drill }) {
  const [open, setOpen] = useState(false);
  return <div className="rounded-2xl bg-card2 p-3"><button className="w-full text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
    <div className="font-bold">{x.title}</div><div className="text-sm text-data">{x.duration} min · {x.players}</div><div className="text-sm text-mute">{x.objective}</div></button>
    {open && <dl className="rise mt-2 space-y-1 text-sm">{([['Organisation', x.organisation], ['Consigne', x.instruction], ['Réussite', x.success], ['Variante', x.variant], ['Matériel', x.material]] as const)
      .map(([k, v]) => <div key={k}><dt className="inline font-semibold">{k} : </dt><dd className="inline text-mute">{v}</dd></div>)}</dl>}</div>;
}
/** Dans « Planifier » : les ateliers par poste issus de l'appréciation du coach. */
export function PositionPlan({ positions, matches, go }: { positions: PositionWork[]; matches: number; go: Go }) {
  if (!matches) return <Card onClick={() => go('/analyse/coach')}><div className="eyebrow">Ateliers par poste</div><p className="mt-1 font-bold">Ajoutez votre regard sur un match</p>
    <p className="mt-1 text-sm text-mute">Deux minutes de questions fermées, poste par poste, et MANAGy vous propose ici des ateliers ciblés.</p><span className="mt-2 inline-block font-semibold text-data underline">Apprécier un match</span></Card>;
  return <section data-testid="position-plan"><div className="eyebrow mb-2">Ateliers par poste · d’après votre appréciation ({matches} match{matches > 1 ? 's' : ''})</div>
    {positions.map((p) => <Card key={p.pos} className="mb-2">
      <div className="flex items-center gap-3"><span className="text-mute"><PosIcon pos={p.pos} /></span><div className="display text-2xl">{p.label}</div></div>
      {p.work.map((w) => { const dr = positionDrill(w.obs); return <div key={w.obs} className="mt-3"><div className="flex items-center justify-between gap-2"><span className="font-semibold">{w.label}</span>{w.count > 1 && <Chip tone="warn">{w.count} matchs</Chip>}</div>
        {dr && <div className="mt-1.5"><DrillCard d={dr} /></div>}</div>; })}
      {p.strengths.length > 0 && <p className="mt-3 text-sm text-mute">Points d’appui : <span className="text-ink">{p.strengths.map((s) => s.label).join(' · ')}</span></p>}
    </Card>)}
    <button className="w-full py-1 text-sm text-mute underline" onClick={() => go('/analyse/coach')}>Apprécier un autre match</button>
  </section>;
}
