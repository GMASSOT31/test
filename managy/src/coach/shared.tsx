import { useEffect, useRef, useState } from 'react';
import { ORIGIN_LABELS, OUTCOME_LABELS, ZONE_LABELS } from '../../shared/catalog';
import { SOLIDITY_LABELS, type Diagnosis, type Finding } from '../../shared/diagnostic';
import type { Drill } from '../../shared/drills';
import type { MatchStats } from '../../shared/stats';
import { api, share } from '../api';
import { Btn, Card, Chip, ErrorBox, PitchLines, Sheet, Spinner, cx, useLoad } from '../ui';

export interface Team { id: string; name: string; club: string; category: string; categoryLabel: string; season: string; role: string; is_demo: number; modules: Record<string, boolean> }
export interface Access { type: string; state: 'trial' | 'trial_done' | 'active' | 'expired' | 'stopped'; trialCount: number; trialMax: number; endsAt: number | null; sponsored: boolean; sponsor: string | null; requested: boolean; renewed: boolean; expiresSoon: boolean; canCreate: boolean; canSponsor: boolean }
export interface Session { user: { id: string; name: string; email: string; role: string; founder: boolean }; teams: Team[]; invitesLeft: number; access: Access }
export type Go = (to: string, replace?: boolean) => void;
export const KIND_LABELS: Record<string, string> = { official: 'Officiel', friendly: 'Amical', training: 'Opposition' };
export const fr = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? '—' : n.toFixed(d).replace('.', ','));
export const pct = (n: number | null | undefined) => (n == null ? '—' : Math.round(n * 100) + ' %');

const MISSIONS = [
  { id: 'shots', label: 'Les tirs des deux équipes', hint: 'La mission principale.' },
  { id: 'both', label: 'Les tirs et le territoire', hint: 'Pour un observateur à l’aise.' },
  { id: 'territory', label: 'Le territoire seulement', hint: 'Idéal pour un deuxième parent.' },
];
/** Création puis partage d'un lien d'observation. */
export function ObserverInvite({ matchId, team, onClose, onDone }: { matchId: string; team: Team; onClose: () => void; onDone?: () => void }) {
  const [link, setLink] = useState<{ url: string; mission: string } | null>(null), [error, setError] = useState(''), [state, setState] = useState('');
  const create = async (mission: string) => {
    try {
      const r = await api('/api/matches/' + matchId + '/observers', { body: { mission } });
      setLink({ url: location.origin + r.path, mission }); onDone?.();
    } catch (e: any) { setError(e.message); }
  };
  const auto = useRef(false);
  useEffect(() => { if (!team.modules.territory && !auto.current) { auto.current = true; create('shots'); } }, []); // eslint-disable-line
  if (!link && !team.modules.territory && !error) return <Sheet onClose={onClose} title="Inviter un observateur"><Spinner /></Sheet>;
  const text = link?.mission === 'territory'
    ? 'Salut ! Tu peux nous aider à analyser le match d’aujourd’hui ? ⚽\nIl suffit d’indiquer dans quel camp se déroule le jeu, depuis ton téléphone. C’est très simple, aucune application à installer.\nVoici ton accès :'
    : 'Salut ! Tu peux nous aider à analyser le match d’aujourd’hui ? ⚽\nIl suffit de noter les tirs des deux équipes depuis ton téléphone. C’est très simple, aucune application à installer.\nVoici ton accès :';
  return <Sheet onClose={onClose} title="Inviter un observateur">
    {error && <ErrorBox>{error}</ErrorBox>}
    {!link && <div className="space-y-2 pb-3"><p className="text-mute">Que doit relever cette personne ?</p>
      {MISSIONS.map((m) => <Card key={m.id} onClick={() => create(m.id)}><div className="font-bold">{m.label}</div><div className="text-sm text-mute">{m.hint}</div></Card>)}</div>}
    {link && <div className="space-y-3 pb-3">
      <p className="whitespace-pre-line rounded-xl bg-card2 p-3 text-sm">{text}</p>
      <input readOnly className="field text-sm" value={link.url} aria-label="Lien d’observation" onFocus={(e) => e.target.select()} />
      <Btn big className="w-full" onClick={async () => setState(await share('MANAGy', text, link.url))}>Envoyer le lien</Btn>
      {state === 'copied' && <p className="text-center text-accent" role="status">Message copié : collez-le dans un SMS ou WhatsApp.</p>}
      {state === 'manual' && <p className="text-center text-mute">Copiez le lien ci-dessus pour l’envoyer.</p>}
      <p className="text-center text-sm text-mute">Lien valable 48 heures, limité à cette rencontre. Vous pouvez le désactiver à tout moment.</p>
    </div>}
  </Sheet>;
}

/** Rapport XP : ce que le score dit, et ce que les occasions laissaient espérer. Même composant dans l'application et sur la page de présentation. */
export function XpReport({ stats, us, them, demo }: { stats: MatchStats; us: string; them: string; demo?: boolean }) {
  const x = stats.xp, pts = stats.result === 'W' ? [3, 0] : stats.result === 'D' ? [1, 1] : [0, 3];
  if (!x) return null;
  const w = Math.round(x.win * 100), l = Math.round(x.loss * 100), d = 100 - w - l;
  return <div className="rounded-2xl border border-line bg-card p-4" data-testid="xp-report">
    <div className="flex items-center justify-between"><span className="eyebrow">Rapport XP</span>{demo && <span className="rounded-full border border-warn px-2 py-0.5 text-xs font-bold text-warn">Exemple de démonstration</span>}</div>
    <div className="mt-2 flex items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate font-bold">{us}</span><span className="display text-4xl">{stats.us.goals} — {stats.them.goals}</span><span className="min-w-0 flex-1 truncate text-right font-bold">{them}</span></div>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <div className="rounded-xl bg-card2 p-3 text-center"><div className="display text-3xl">{pts[0]}</div><div className="eyebrow mt-1 leading-tight">Points obtenus</div></div>
      <div className="rounded-xl bg-card2 p-3 text-center"><div className="display text-3xl text-accent" data-testid="xp-us">{fr(x.us)}</div><div className="eyebrow mt-1 leading-tight">Points attendus (XP)</div></div>
      <div className="rounded-xl bg-card2 p-3 text-center"><div className="display text-3xl text-accent">{fr(stats.us.xg)}</div><div className="eyebrow mt-1 leading-tight">Buts attendus · {us}</div></div>
      <div className="rounded-xl bg-card2 p-3 text-center"><div className="display text-3xl text-data">{fr(stats.them.xg)}</div><div className="eyebrow mt-1 leading-tight">Buts attendus · adversaire</div></div>
    </div>
    <div className="mt-4"><div className="mb-1.5 text-sm font-semibold">Si ce match était rejoué 100 fois avec les mêmes occasions</div>
      <div className="flex h-8 overflow-hidden rounded-full text-xs font-bold" role="img" aria-label={`${w} victoires, ${d} nuls, ${l} défaites sur 100`}>
        {w > 0 && <div className="flex items-center justify-center bg-accent text-onaccent" style={{ width: `${w}%` }}>{w >= 8 ? w : ''}</div>}
        {d > 0 && <div className="flex items-center justify-center bg-mute text-bg" style={{ width: `${d}%` }}>{d >= 8 ? d : ''}</div>}
        {l > 0 && <div className="flex items-center justify-center bg-bad text-bg" style={{ width: `${l}%` }}>{l >= 8 ? l : ''}</div>}</div>
      <div className="mt-1.5 flex justify-between text-xs text-mute"><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-accent" />{w} victoires</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-mute" />{d} nuls</span><span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-bad" />{l} défaites</span></div></div>
    <p className="mt-3 text-xs text-mute">Simulation fondée sur les tirs relevés et un modèle simplifié : une aide à la lecture du match, à croiser avec le contexte et votre regard. Ce n’est pas une preuve.</p>
  </div>;
}

export interface MapShot { team: 'us' | 'them'; x: number | null; y: number | null; outcome: string; xg: number | null; zone?: string }
/** Carte des occasions sur demi-terrain. La taille du point représente la qualité estimée de l'occasion. */
export function ShotMap({ shots, show = 'both' }: { shots: MapShot[]; show?: 'both' | 'us' | 'them' }) {
  const W = 320, H = 250, list = shots.filter((s) => s.x != null && s.y != null && (show === 'both' || s.team === show));
  const hidden = shots.filter((s) => (show === 'both' || s.team === show) && (s.x == null || s.y == null)).length;
  return <div>
    <svg viewBox={`-4 -8 ${W + 8} ${H + 12}`} className="w-full" role="img" aria-label={`Carte de ${list.length} tirs`}>
      <PitchLines w={W} h={H} half />
      {list.map((s, i) => { const c = s.team === 'us' ? 'var(--color-accent)' : 'var(--color-data)'; return <circle key={i} cx={s.x! * W} cy={Math.min(s.y! * H * 2, H - 4)} r={4 + Math.sqrt(s.xg ?? 0.05) * 13}
        fill={s.outcome === 'goal' ? c : 'none'} fillOpacity="0.85" stroke={c} strokeWidth="2" />; })}
    </svg>
    <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-mute">
      {show !== 'them' && <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-accent" />Nos tirs</span>}
      {show !== 'us' && <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-data" />Tirs adverses</span>}
      <span>● But  ○ Autre tir</span>
    </div>
    {hidden > 0 && <p className="mt-1 text-center text-xs text-warn">{hidden} tir(s) sans position connue : non affiché(s).</p>}
  </div>;
}

export function DiagnosisCard({ d, team, onAxis, compact }: { d: Diagnosis; team: Team; onAxis?: (f: Finding, status: 'active' | 'ignored') => void; compact?: boolean }) {
  const [drills, setDrills] = useState<string | null>(null), [why, setWhy] = useState(false);
  if (!d.enough) return <Card><div className="eyebrow">Analyse</div><p className="mt-1 font-semibold">Pas encore de diagnostic</p><p className="mt-1 text-sm text-mute">{d.reason}</p></Card>;
  const f = d.primary;
  if (!f) return <Card><div className="eyebrow">Analyse · {d.matches} match(s)</div><p className="mt-1 font-semibold">Aucun signal marquant</p>
    <p className="mt-1 text-sm text-mute">Les données relevées ne font ressortir aucune priorité particulière. Fiez-vous à votre regard.</p></Card>;
  return <div className="space-y-3">
    <Card glow>
      <div className="flex items-center justify-between gap-2"><span className="eyebrow">Analyse de l’équipe</span><Chip tone={f.solidity === 'ponctuelle' ? 'mute' : f.solidity === 'emergente' ? 'data' : 'accent'}>{SOLIDITY_LABELS[f.solidity]}</Chip></div>
      <h3 className="mt-2 text-xl font-extrabold leading-tight">{f.title}</h3>
      <p className="mt-1 text-mute">{f.text}</p>
      <div className="mt-3 flex gap-2">{f.metrics.map((m) => <div key={m.label} className="min-w-0 flex-1 rounded-xl bg-card2 px-1 py-2 text-center"><div className="display text-2xl text-accent">{m.value}</div><div className="eyebrow mt-1 leading-tight">{m.label}</div></div>)}</div>
      <div className="mt-4 rounded-xl border border-line p-3">
        <div className="eyebrow">{f.tone === 'strength' ? 'Point fort à entretenir' : 'Axe de travail recommandé'}</div>
        <div className="mt-1 text-lg font-bold text-accent">{f.axisLabel}</div><div className="text-sm text-mute">{f.axisHint}</div>
        {team.modules.drills && <button className="mt-2 font-semibold text-data underline" onClick={() => setDrills(f.axis)}>Voir des idées d’ateliers</button>}
      </div>
      <button className="mt-3 text-sm font-semibold underline" onClick={() => setWhy(!why)} aria-expanded={why}>Pourquoi cette recommandation ?</button>
      {why && <div className="rise mt-2 space-y-1.5 text-sm text-mute"><p>{f.why}</p>{f.hypothesis && <p className="text-ink">{f.hypothesis}</p>}
        <p>{f.solidity === 'ponctuelle' ? 'Signal relevé sur une seule rencontre : à ne pas surinterpréter.' : `Signal relevé sur ${f.fired} des ${f.matches} rencontres analysées.`} Ce libellé décrit le volume d’observations, pas une probabilité.</p></div>}
      {onAxis && <div className="mt-4 flex gap-2"><Btn className="flex-1" onClick={() => onAxis(f, 'active')}>Retenir cet axe</Btn><Btn kind="ghost" onClick={() => onAxis(f, 'ignored')}>Ignorer</Btn></div>}
      <p className="mt-3 text-xs text-mute">MANAGy propose, vous décidez : vous connaissez vos joueurs.</p>
    </Card>
    {!compact && d.secondary.map((s) => <Card key={s.rule}>
      <div className="flex items-center justify-between gap-2"><span className="eyebrow">Autre piste</span><Chip tone="mute">{SOLIDITY_LABELS[s.solidity]}</Chip></div>
      <p className="mt-1 font-bold">{s.title}</p><p className="text-sm text-mute">{s.why}</p>
      <p className="mt-1 text-sm">Axe : <span className="font-semibold text-accent">{s.axisLabel}</span>
        {team.modules.drills && <button className="ml-2 text-data underline" onClick={() => setDrills(s.axis)}>ateliers</button>}</p>
    </Card>)}
    {drills && <DrillsSheet axis={drills} onClose={() => setDrills(null)} />}
  </div>;
}

export function DrillsSheet({ axis, onClose, picked, onPick }: { axis: string; onClose: () => void; picked?: string[]; onPick?: (id: string) => void }) {
  const { data } = useLoad(() => api<{ drills: Drill[] }>('/api/drills?axis=' + axis), [axis]), [open, setOpen] = useState<string | null>(null);
  return <Sheet onClose={onClose} title="Idées d’ateliers">
    <p className="mb-3 text-sm text-mute">Des situations à choisir, adapter ou ignorer. Pas une séance toute faite.</p>
    {!data ? <Spinner /> : <div className="space-y-2 pb-3">{data.drills.map((x) => <div key={x.id} className="rounded-2xl border border-line bg-card2 p-3">
      <button className="w-full text-left" onClick={() => setOpen(open === x.id ? null : x.id)} aria-expanded={open === x.id}>
        <div className="font-bold">{x.title}</div><div className="text-sm text-data">{x.duration} min · {x.players}</div><div className="text-sm text-mute">{x.objective}</div></button>
      {open === x.id && <dl className="rise mt-2 space-y-1 text-sm">{([['Organisation', x.organisation], ['Consigne', x.instruction], ['Réussite', x.success], ['Variante', x.variant], ['Matériel', x.material]] as const)
        .map(([k, v]) => <div key={k}><dt className="inline font-semibold">{k} : </dt><dd className="inline text-mute">{v}</dd></div>)}</dl>}
      {onPick && <button onClick={() => onPick(x.id)} aria-pressed={picked?.includes(x.id)} className={cx('mt-2 min-h-10 rounded-lg px-3 text-sm font-semibold', picked?.includes(x.id) ? 'bg-accent text-onaccent' : 'border border-line')}>{picked?.includes(x.id) ? '✓ Utilisé dans la séance' : 'Ajouter à la séance'}</button>}
    </div>)}</div>}
  </Sheet>;
}
export const labels = { ORIGIN_LABELS, OUTCOME_LABELS, ZONE_LABELS };
