import { useState } from 'react';
import { AXES, axisOf } from '../../shared/catalog';
import type { Progress } from '../../shared/diagnostic';
import { DRILLS } from '../../shared/drills';
import { api, dateFr, today } from '../api';
import { Btn, Card, Chip, Empty, ErrorBox, Segmented, Sheet, Spinner, cx, useLoad } from '../ui';
import { PositionPlan } from './Review';
import type { PositionWork } from '../../shared/positions';
import { DrillsSheet, fr, type Go, type Team } from './shared';

interface Training { id: string; date: string; duration: number | null; axes: string[]; drills: string[]; note: string; author: string }
interface Plan { id: string; kind: string; ref: string; label: string }
interface Note { id: string; title: string; body: string; axis: string | null; author: string; mine: boolean; createdAt: number }

export default function Trainings({ team, go }: { team: Team; go: Go }) {
  const [tab, setTab] = useState<'sessions' | 'notes'>('sessions');
  if (!team.modules.trainings && !team.modules.notebook) return <Empty>Le suivi des entraînements n’est pas activé pour cette équipe.<br />
    <button className="mt-2 font-semibold text-accent underline" onClick={() => go('/reglages')}>Activer dans les réglages</button></Empty>;
  const both = team.modules.trainings && team.modules.notebook, show = both ? tab : team.modules.trainings ? 'sessions' : 'notes';
  return <div className="space-y-4">
    {both && <Segmented value={tab} onChange={setTab} options={[{ id: 'sessions', label: 'Séances' }, { id: 'notes', label: 'Cahier du coach' }]} />}
    {show === 'sessions' ? <Sessions team={team} go={go} /> : <Notebook team={team} />}
  </div>;
}

function Sessions({ team, go }: { team: Team; go: Go }) {
  const { data, error, reload } = useLoad(() => api<{ trainings: Training[]; plan: Plan[]; positions: PositionWork[]; reviewedMatches: number }>(`/api/teams/${team.id}/trainings`), [team.id]);
  const prog = useLoad(() => api<{ progress: Progress[] }>(`/api/teams/${team.id}/analysis`), [team.id]);
  const [create, setCreate] = useState<string[] | null>(null), [drills, setDrills] = useState<string | null>(null);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Spinner />;
  const axes = data.plan.filter((p) => p.kind === 'axis');
  return <div className="space-y-4">
    {axes.length > 0 && <section><div className="eyebrow mb-2">À travailler</div>
      {axes.map((p) => <Card key={p.id} className="mb-2" glow>
        <div className="text-lg font-bold text-accent">{p.label}</div><div className="text-sm text-mute">{axisOf(p.ref)?.hint}</div>
        <div className="mt-3 flex flex-wrap gap-2"><Btn onClick={() => setCreate([p.ref])}>Séance réalisée</Btn>
          {team.modules.drills && <Btn kind="ghost" onClick={() => setDrills(p.ref)}>Idées d’ateliers</Btn>}
          <Btn kind="ghost" onClick={async () => { await api('/api/objectives/' + p.id, { method: 'PATCH', body: { status: 'done' } }); reload(); }}>Retirer</Btn></div>
      </Card>)}</section>}
    <PositionPlan positions={data.positions} matches={data.reviewedMatches} go={go} />
    <Btn big className="w-full" onClick={() => setCreate([])}>Enregistrer une séance</Btn>

    {prog.data && prog.data.progress.length > 0 && <section><div className="eyebrow mb-2">Boucle de progression</div>
      {prog.data.progress.map((p) => <Card key={p.axis} className="mb-2">
        <div className="flex items-center justify-between gap-2"><span className="font-bold">{p.axisLabel}</span>
          <Chip tone={p.trend === 'better' ? 'accent' : p.trend === 'unknown' ? 'mute' : 'data'}>{p.trend === 'better' ? 'Encourageant' : p.trend === 'worse' ? 'À suivre' : p.trend === 'stable' ? 'Stable' : 'En attente'}</Chip></div>
        <div className="text-sm text-mute">{p.sessions} séance(s) depuis le {dateFr(p.since)}</div>
        {p.before != null && p.after != null && <div className="mt-2 flex items-center gap-3"><div className="flex-1 rounded-xl bg-card2 p-2 text-center"><div className="display text-2xl">{fr(p.before)}</div><div className="eyebrow">Avant · {p.matchesBefore} match(s)</div></div>
          <span className="text-xl text-mute">→</span><div className="flex-1 rounded-xl bg-card2 p-2 text-center"><div className="display text-2xl text-accent">{fr(p.after)}</div><div className="eyebrow">Depuis · {p.matchesAfter} match(s)</div></div></div>}
        <p className="mt-2 text-sm">{p.message}</p><p className="mt-1 text-xs text-mute">Indicateur suivi : {p.indicatorLabel}.</p>
      </Card>)}</section>}

    <section><div className="eyebrow mb-2">Historique des séances</div>
      {!data.trainings.length ? <Empty>Aucune séance enregistrée.<br />Notez la date et les axes travaillés : MANAGy observera l’évolution des indicateurs associés.</Empty>
        : data.trainings.map((t) => <Card key={t.id} className="mb-2">
          <div className="flex items-center justify-between text-sm text-mute"><span>{dateFr(t.date, true)}{t.duration ? ` · ${t.duration} min` : ''}</span><span>{t.author}</span></div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">{t.axes.map((a) => <Chip key={a} tone="accent">{axisOf(a)?.label ?? a}</Chip>)}</div>
          {t.drills.length > 0 && <p className="mt-1.5 text-sm text-mute">Ateliers : {t.drills.map((d) => DRILLS.find((x) => x.id === d)?.title).filter(Boolean).join(', ')}</p>}
          {t.note && <p className="mt-1.5 whitespace-pre-line text-sm">{t.note}</p>}
          <button className="mt-2 text-sm text-mute underline" onClick={async () => { await api('/api/trainings/' + t.id, { method: 'DELETE' }); reload(); prog.reload(); }}>Supprimer</button>
        </Card>)}</section>
    {create && <NewTraining team={team} axes={create} onClose={() => setCreate(null)} onSaved={() => { setCreate(null); reload(); prog.reload(); }} />}
    {drills && <DrillsSheet axis={drills} onClose={() => setDrills(null)} />}
  </div>;
}

function NewTraining({ team, axes: init, onClose, onSaved }: { team: Team; axes: string[]; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(today()), [axes, setAxes] = useState(init), [duration, setDuration] = useState(''), [note, setNote] = useState(''), [drills, setDrills] = useState<string[]>([]);
  const [sheet, setSheet] = useState<string | null>(null), [error, setError] = useState('');
  const toggle = (a: string) => setAxes(axes.includes(a) ? axes.filter((x) => x !== a) : [...axes, a]);
  return <Sheet onClose={onClose} title="Séance d’entraînement">
    <form className="space-y-4 pb-3" onSubmit={async (e) => { e.preventDefault(); try { await api(`/api/teams/${team.id}/trainings`, { body: { date, axes, duration: duration || null, note, drills } }); onSaved(); } catch (x: any) { setError(x.message); } }}>
      <label className="block"><span className="eyebrow">Date</span><input type="date" className="field mt-1" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
      <div><div className="eyebrow mb-1.5">Axes travaillés</div><div className="flex flex-wrap gap-2">{AXES.map((a) => <button type="button" key={a.id} onClick={() => toggle(a.id)} aria-pressed={axes.includes(a.id)}
        className={cx('min-h-11 rounded-full border px-3 text-sm font-semibold', axes.includes(a.id) ? 'border-accent bg-accent text-onaccent' : 'border-line')}>{a.label}</button>)}</div></div>
      <details className="rounded-xl border border-line p-3"><summary className="font-semibold">Ajouter des précisions (facultatif)</summary>
        <label className="mt-3 block"><span className="eyebrow">Durée en minutes</span><input className="field mt-1" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value.replace(/\D/g, ''))} /></label>
        <label className="mt-3 block"><span className="eyebrow">Note libre</span><textarea className="field mt-1" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {team.modules.drills && axes.length > 0 && <div className="mt-3"><div className="eyebrow mb-1.5">Ateliers utilisés {drills.length > 0 && `(${drills.length})`}</div>
          <div className="flex flex-wrap gap-2">{axes.map((a) => <Btn key={a} kind="ghost" onClick={() => setSheet(a)}>{axisOf(a)?.label}</Btn>)}</div></div>}
        <p className="mt-3 text-sm text-mute">Une opposition mesurée ? Créez un match de type « Opposition » depuis l’onglet Matchs.</p>
      </details>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Btn type="submit" big className="w-full" disabled={!axes.length}>Enregistrer la séance</Btn>
    </form>
    {sheet && <DrillsSheet axis={sheet} onClose={() => setSheet(null)} picked={drills} onPick={(id) => setDrills(drills.includes(id) ? drills.filter((x) => x !== id) : [...drills, id])} />}
  </Sheet>;
}

function Notebook({ team }: { team: Team }) {
  const { data, error, reload } = useLoad(() => api<{ notes: Note[] }>(`/api/teams/${team.id}/notes`), [team.id]);
  const [title, setTitle] = useState(''), [body, setBody] = useState(''), [axis, setAxis] = useState(''), [msg, setMsg] = useState('');
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Spinner />;
  const plan = async (n: Note) => { if (!n.axis) return; await api(`/api/teams/${team.id}/objectives`, { body: { kind: 'axis', ref: n.axis, source: 'note' } }); setMsg(`« ${axisOf(n.axis)?.label} » ajouté aux axes à travailler.`); };
  return <div className="space-y-3">
    <Card>
      <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); await api(`/api/teams/${team.id}/notes`, { body: { title, body, axis: axis || null } }); setTitle(''); setBody(''); setAxis(''); reload(); }}>
        <input className="field" placeholder="Titre (facultatif)" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Titre de la note" />
        <textarea className="field" rows={3} placeholder="Votre observation…" maxLength={4000} required value={body} onChange={(e) => setBody(e.target.value)} aria-label="Note" />
        <select className="field" value={axis} onChange={(e) => setAxis(e.target.value)} aria-label="Axe pédagogique"><option value="">Sans axe pédagogique</option>{AXES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
        <Btn type="submit" className="w-full" disabled={!body.trim()}>Ajouter la note</Btn>
      </form>
      <p className="mt-2 text-xs text-mute">Visible uniquement par les coachs de l’équipe. Pas de note individuelle sur les joueurs.</p>
    </Card>
    {msg && <p role="status" className="rounded-xl bg-card2 p-3 text-sm">{msg}</p>}
    {!data.notes.length ? <Empty>Le cahier est vide.</Empty> : data.notes.map((n) => <Card key={n.id}>
      <div className="text-sm text-mute">{new Date(n.createdAt).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} · {n.author}</div>
      {n.title && <div className="mt-1 font-bold">{n.title}</div>}<p className="mt-1 whitespace-pre-line">{n.body}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">{n.axis && <Chip tone="data">{axisOf(n.axis)?.label}</Chip>}
        {n.axis && team.modules.trainings && <button className="text-sm font-semibold text-accent underline" onClick={() => plan(n)}>Ajouter à la prochaine séance</button>}
        {n.mine && <button className="ml-auto text-sm text-mute underline" onClick={async () => { await api('/api/notes/' + n.id, { method: 'DELETE' }); reload(); }}>Supprimer</button>}</div>
    </Card>)}
  </div>;
}
