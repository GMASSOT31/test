import { useState } from 'react';
import { ORIGINS, ORIGIN_LABELS, OUTCOMES, OUTCOME_LABELS, ZONES, ZONE_LABELS, categoryOf } from '../../shared/catalog';
import type { Diagnosis, Finding } from '../../shared/diagnostic';
import type { MatchStats, SideStats } from '../../shared/stats';
import type { MatchEvents, Shot } from '../../shared/types';
import { api, dateFr, share, today } from '../api';
import { Btn, Card, Chip, Empty, ErrorBox, Segmented, Sheet, Spinner, cx, useLoad } from '../ui';
import { DiagnosisCard, KIND_LABELS, ObserverInvite, ShotMap, XpReport, fr, pct, type Go, type Team } from './shared';

interface Row { demo: boolean; id: string; opponent: string; kind: string; date: string; status: string; score: number[]; xg: number[]; shots: number }
const STATUS: Record<string, string> = { planned: 'À venir', live: 'En cours', finished: 'Terminé' };

export function Matches({ team, go }: { team: Team; go: Go }) {
  const { data, error } = useLoad(() => api<{ matches: Row[] }>(`/api/teams/${team.id}/matches`), [team.id]);
  const [create, setCreate] = useState(false);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  return <div className="space-y-3">
    <Btn big className="w-full" onClick={() => setCreate(true)}>Nouveau match</Btn>
    {!data ? <Spinner /> : !data.matches.length ? <Empty>Aucune rencontre pour le moment.<br />Créez votre premier match, puis invitez un parent à l’observer.</Empty>
      : data.matches.map((m) => <Card key={m.id} onClick={() => go('/matchs/' + m.id)}>
        <div className="flex items-center justify-between gap-2 text-sm text-mute"><span>{dateFr(m.date)} · {KIND_LABELS[m.kind]}</span>
          {m.demo ? <Chip tone="warn">Exemple</Chip> : m.status !== 'finished' && <Chip tone={m.status === 'live' ? 'accent' : 'mute'}>{STATUS[m.status]}</Chip>}</div>
        <div className="mt-1 flex items-center gap-2"><span className="min-w-0 flex-1 truncate font-bold">{m.opponent}</span>
          {m.status !== 'planned' && <span className="display text-2xl">{m.score[0]} — {m.score[1]}</span>}</div>
        {m.status === 'finished' && <div className="text-sm text-mute">{m.shots ? <>Score attendu <span className="text-data">{fr(m.xg[0])} — {fr(m.xg[1])}</span> · {m.shots} tirs</> : 'Aucun tir relevé'}</div>}
      </Card>)}
    {create && <NewMatch team={team} onClose={() => setCreate(false)} onCreated={(id) => go('/matchs/' + id)} />}
  </div>;
}

export function NewMatch({ team, onClose, onCreated }: { team: Team; onClose: () => void; onCreated: (id: string) => void }) {
  const cat = categoryOf(team.category);
  const [opponent, setOpponent] = useState(''), [kind, setKind] = useState('official'), [venue, setVenue] = useState(''), [periods, setPeriods] = useState(cat.periods), [minutes, setMinutes] = useState(cat.minutes);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const step = (v: number, set: (n: number) => void, d: number, min: number, max: number) => set(Math.min(max, Math.max(min, v + d)));
  return <Sheet onClose={onClose} title="Nouveau match">
    <form className="space-y-4 pb-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError('');
      try { const r = await api(`/api/teams/${team.id}/matches`, { body: { opponent, kind, venue: venue || null, periods, periodMinutes: minutes, date: today() } }); onCreated(r.id); } catch (x: any) { setError(x.message); setBusy(false); }
    }}>
      <label className="block"><span className="eyebrow">Adversaire</span><input className="field mt-1" required maxLength={60} autoFocus value={opponent} onChange={(e) => setOpponent(e.target.value)} placeholder="Nom de l’adversaire" /></label>
      <Segmented value={kind} onChange={setKind} options={[{ id: 'official', label: 'Officiel' }, { id: 'friendly', label: 'Amical' }, { id: 'training', label: 'Opposition' }]} />
      <div className="flex items-center justify-between gap-3">
        <div><div className="eyebrow">Périodes</div><div className="mt-1 flex items-center gap-2"><Step onClick={() => step(periods, setPeriods, -1, 1, 6)}>−</Step><b className="w-6 text-center text-lg">{periods}</b><Step onClick={() => step(periods, setPeriods, 1, 1, 6)}>+</Step></div></div>
        <div><div className="eyebrow">Minutes par période</div><div className="mt-1 flex items-center gap-2"><Step onClick={() => step(minutes, setMinutes, -5, 5, 60)}>−</Step><b className="w-8 text-center text-lg">{minutes}</b><Step onClick={() => step(minutes, setMinutes, 5, 5, 60)}>+</Step></div></div>
      </div>
      <div><div className="eyebrow mb-1">Lieu (facultatif)</div>
        <Segmented value={venue} onChange={setVenue} options={[{ id: '', label: 'Non précisé' }, { id: 'home', label: 'Domicile' }, { id: 'away', label: 'Extérieur' }]} /></div>
      <p className="text-sm text-mute">{team.name} · aujourd’hui · durées préremplies pour la catégorie {cat.label}.</p>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Btn type="submit" big className="w-full" disabled={busy || !opponent.trim()}>Créer le match</Btn>
    </form>
  </Sheet>;
}
const Step = ({ children, onClick }: { children: string; onClick: () => void }) => <button type="button" onClick={onClick} className="h-11 w-11 rounded-full border border-line text-xl">{children}</button>;

interface Detail {
  match: { demo: boolean; id: string; opponent: string; kind: string; date: string; status: string; periods: number; periodMinutes: number; opponentLevel: string | null; feeling: any };
  events: MatchEvents; stats: MatchStats; diagnosis: Diagnosis | null;
  feelingLines: { question: string; feeling: string; data: string; agree: boolean | null }[] | null;
  observers: { id: string; mission: string; active: boolean; lastSeen: number | null; expiresAt: number }[]; models: number[];
}
const MISSION: Record<string, string> = { shots: 'Tirs', territory: 'Territoire', both: 'Tirs et territoire' };

export function MatchDetail({ id, team, go }: { id: string; team: Team; go: Go }) {
  const { data, error, reload } = useLoad(() => api<Detail>('/api/matches/' + id), [id]);
  const [invite, setInvite] = useState(false), [edit, setEdit] = useState<Shot | 'new' | null>(null), [more, setMore] = useState(false), [skipFeel, setSkipFeel] = useState(false), [msg, setMsg] = useState('');
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Spinner />;
  const { match: m, stats: s } = data, done = m.status === 'finished';
  const patch = async (body: unknown) => { await api('/api/matches/' + id, { method: 'PATCH', body }); reload(); };
  const self = async () => { const r = await api(`/api/matches/${id}/observers`, { body: { mission: team.modules.territory ? 'both' : 'shots' } });
    try { localStorage.setItem('managy-self:' + r.token, id); } catch { /* stockage indisponible */ } // la saisie saura revenir à l'espace coach
    location.href = r.path; };
  const axis = async (f: Finding, status: 'active' | 'ignored') => {
    await api(`/api/teams/${team.id}/objectives`, { body: { kind: 'axis', ref: f.axis, status, source: 'diagnostic' } });
    setMsg(status === 'active' ? `Axe retenu : ${f.axisLabel}. Retrouvez-le dans l’onglet Séances.` : 'Axe écarté. Vous restez seul juge.');
  };
  const askFeeling = done && team.modules.feeling && !m.feeling && !skipFeel && s.shotsTotal > 0;
  const report = () => share('Bilan MANAGy', [
    `${team.name} ${s.us.goals} — ${s.them.goals} ${m.opponent} (${dateFr(m.date)})`,
    `Buts attendus (estimation simplifiée) : ${fr(s.us.xg)} — ${fr(s.them.xg)}`, `Tirs : ${s.us.shots} — ${s.them.shots}`,
    s.territory.pctOpp != null ? `Temps dans le camp adverse : ${pct(s.territory.pctOpp)}` : '', data.diagnosis?.primary ? `Piste de travail : ${data.diagnosis.primary.axisLabel}` : '',
  ].filter(Boolean).join('\n'), location.origin).then((r) => setMsg(r === 'copied' ? 'Bilan copié.' : ''));

  return <div className="space-y-4">
    <button onClick={() => go('/matchs')} className="text-sm font-semibold text-mute">‹ Tous les matchs</button>
    <Card glow>
      <div className="flex items-center justify-between text-sm text-mute"><span>{dateFr(m.date, true)} · {KIND_LABELS[m.kind]}</span><Chip tone={m.status === 'live' ? 'accent' : 'mute'}>{STATUS[m.status]}</Chip></div>
      <div className="mt-2 flex items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate font-bold">{team.name}</span>
        <span className="display text-4xl" data-testid="match-score">{s.us.goals} — {s.them.goals}</span><span className="min-w-0 flex-1 truncate text-right font-bold">{m.opponent}</span></div>
      {s.shotsTotal > 0 && !askFeeling && <div className="mt-1 text-center text-sm text-mute">Score attendu <b className="text-data" data-testid="match-xg">{fr(s.us.xg)} — {fr(s.them.xg)}</b></div>}
      {s.shootout && <div className="mt-1 text-center text-sm">Tirs au but : {s.shootout.us} — {s.shootout.them} <span className="text-mute">(hors statistiques)</span></div>}
    </Card>
    {m.demo && <p className="rounded-xl border border-warn p-3 text-sm">Match d’exemple, avec des données fictives : il vous montre ce que vous obtiendrez. Il ne compte ni dans vos analyses ni dans vos matchs d’essai. Vous pouvez le supprimer dans les options, en bas de page.</p>}
    {msg && <p role="status" className="rounded-xl bg-card2 p-3 text-sm">{msg}</p>}

    {!done && <Card>
      <div className="eyebrow mb-2">Observation du match</div>
      <div className="flex flex-col gap-2"><Btn big onClick={() => setInvite(true)}>Inviter un observateur</Btn><Btn kind="ghost" onClick={self}>Saisir moi-même</Btn></div>
      {m.status === 'live' && <Btn kind="soft" className="mt-2 w-full" onClick={() => patch({ status: 'finished' })}>Marquer le match comme terminé</Btn>}
    </Card>}
    {data.observers.length > 0 && <Card>
      <div className="eyebrow mb-1">Liens d’observation</div>
      {data.observers.map((o) => <div key={o.id} className="flex items-center gap-2 border-t border-line py-2 first:border-0">
        <div className="min-w-0 flex-1"><div className="font-semibold">{MISSION[o.mission]}</div>
          <div className="text-sm text-mute">{!o.active ? 'Désactivé ou expiré' : o.lastSeen ? 'Ouvert par l’observateur' : 'Pas encore ouvert'}</div></div>
        {o.active && <Btn kind="ghost" onClick={async () => { await api('/api/observers/' + o.id, { method: 'DELETE' }); reload(); }}>Désactiver</Btn>}
      </div>)}
      {done && <Btn kind="ghost" className="mt-2 w-full" onClick={() => setInvite(true)}>Nouveau lien</Btn>}
    </Card>}

    {askFeeling && <FeelingForm onSave={(f) => patch({ feeling: f })} onSkip={() => setSkipFeel(true)} />}

    {done && !askFeeling && (s.shotsTotal === 0
      ? <Empty>Aucun tir n’a été relevé pour cette rencontre : pas de statistiques ni de diagnostic.<br />Vous pouvez ajouter les tirs ci-dessous.</Empty>
      : <>
        {data.feelingLines && <Card><div className="eyebrow mb-1">Votre ressenti et les données</div>
          {data.feelingLines.map((l) => <div key={l.question} className="border-t border-line py-2 first:border-0">
            <div className="flex items-center justify-between gap-2"><span className="font-semibold">{l.question}</span><Chip tone={l.agree == null ? 'mute' : l.agree ? 'accent' : 'data'}>{l.agree == null ? 'Sans donnée' : l.agree ? 'Concordant' : 'À regarder'}</Chip></div>
            <div className="text-sm text-mute">Vous : {l.feeling} · {l.data}</div></div>)}
          <p className="mt-1 text-xs text-mute">Un écart n’est pas une erreur : c’est une invitation à revoir le match sous un autre angle.</p></Card>}
        <XpReport stats={s} us={team.name} them={m.opponent} demo={m.demo} />
        <Card>
          <div className="eyebrow mb-2">Chiffres du match</div>
          <Compare label="Tirs" a={s.us.shots} b={s.them.shots} />
          <Compare label="Buts attendus" a={fr(s.us.xg)} b={fr(s.them.xg)} />
          {(s.us.byZone.penalty > 0 || s.them.byZone.penalty > 0) && <Compare label="Attendus hors penalty" a={fr(s.us.xgNoPen)} b={fr(s.them.xgNoPen)} />}
          <Compare label="Qualité par tir" a={fr(s.us.xgPerShot)} b={fr(s.them.xgPerShot)} />
          <Compare label="Tirs cadrés" a={pct(s.us.onTargetRate)} b={pct(s.them.onTargetRate)} />
          <Compare label="Concrétisation" a={pct(s.us.conversion)} b={pct(s.them.conversion)} />
          {s.territory.pctOpp != null && <div className="mt-3"><div className="mb-1 flex justify-between text-sm"><span>Dans notre camp</span><span className="eyebrow">Territoire</span><span>Camp adverse</span></div>
            <div className="flex h-7 overflow-hidden rounded-full text-xs font-bold"><div className="flex items-center justify-center bg-data text-bg" style={{ width: `${100 - s.territory.pctOpp * 100}%` }}>{pct(1 - s.territory.pctOpp)}</div>
              <div className="flex flex-1 items-center justify-center bg-accent text-onaccent">{pct(s.territory.pctOpp)}</div></div>
            <p className="mt-1 text-xs text-mute">Sur {Math.round((s.territory.own + s.territory.opp) / 60)} min renseignées. Le temps non renseigné n’est attribué à aucun camp.</p></div>}
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-card2 p-2"><div className="eyebrow">Efficacité offensive</div><b className="text-lg">{s.finishing > 0 ? '+' : ''}{fr(s.finishing)}</b><div className="text-mute">buts marqués − attendus</div></div>
            <div className="rounded-xl bg-card2 p-2"><div className="eyebrow">Rendement défensif</div><b className="text-lg">{s.defense > 0 ? '+' : ''}{fr(s.defense)}</b><div className="text-mute">attendus concédés − encaissés</div></div>
          </div>
          <p className="mt-3 text-xs text-mute">Buts attendus (xG) estimés selon un modèle simplifié{data.models.length ? ` (version ${data.models.join(', ')})` : ''} : un repère, pas une mesure scientifique.
            {s.us.unlocated + s.them.unlocated > 0 && ` ${s.us.unlocated + s.them.unlocated} tir(s) sans position connue ne sont pas comptés dans les buts attendus.`}</p>
        </Card>
        <Card><div className="eyebrow mb-2">Carte des occasions</div><ShotMap shots={data.events.shots.filter((x) => !x.shootout)} /></Card>
        {data.diagnosis && <DiagnosisCard d={data.diagnosis} team={team} onAxis={axis} />}
        {!m.demo && <Btn kind="soft" className="w-full" onClick={() => go('/analyse/coach/' + id)}>Ajouter mon regard, poste par poste</Btn>}
        {team.modules.report && <Btn kind="soft" className="w-full" onClick={report}>Partager le bilan du match</Btn>}
      </>)}

    <Card>
      <div className="flex items-center justify-between"><span className="eyebrow">Tirs relevés ({data.events.shots.length})</span><button className="font-semibold text-data underline" onClick={() => setEdit('new')}>Ajouter un tir</button></div>
      {data.events.shots.map((x) => <button key={x.id} onClick={() => setEdit(x)} className="flex min-h-11 w-full items-center gap-2 border-t border-line text-left text-sm first:border-0">
        <span className="w-9 text-mute">{x.shootout ? 'TAB' : x.minute ? x.minute + '′' : '—'}</span><span className={cx('w-20 truncate font-semibold', x.team === 'us' ? 'text-accent' : 'text-data')}>{x.team === 'us' ? team.name : m.opponent}</span>
        <span className="min-w-0 flex-1 truncate">{OUTCOME_LABELS[x.outcome]} · {ZONE_LABELS[x.zone]}</span><span className="text-mute">{x.xg == null ? '—' : fr(x.xg)}</span></button>)}
      {data.events.ownGoals.map((g) => <div key={g.id} className="flex min-h-11 items-center gap-2 border-t border-line text-sm"><span className="w-9 text-mute">{g.minute ? g.minute + '′' : '—'}</span>
        <span className="flex-1">But contre son camp, pour {g.team === 'us' ? team.name : m.opponent}</span>
        <button className="text-bad underline" onClick={async () => { await api(`/api/matches/${id}/events`, { body: { events: [{ id: g.id, type: 'own_goal', deleted: true, updatedAt: Date.now(), data: g }] } }); reload(); }}>Retirer</button></div>)}
    </Card>

    <button className="w-full py-2 text-sm font-semibold text-mute underline" onClick={() => setMore(!more)} aria-expanded={more}>Options de la rencontre</button>
    {more && <Card className="rise space-y-3">
      <div><div className="eyebrow mb-1">Niveau de l’adversaire (facultatif)</div>
        <Segmented value={m.opponentLevel ?? ''} onChange={(v) => patch({ opponentLevel: v || null })} options={[{ id: '', label: '—' }, { id: 'weaker', label: 'Plus faible' }, { id: 'equal', label: 'Équivalent' }, { id: 'stronger', label: 'Plus fort' }]} /></div>
      <div><div className="eyebrow mb-1">Type de rencontre</div>
        <Segmented value={m.kind} onChange={(v) => patch({ kind: v })} options={[{ id: 'official', label: 'Officiel' }, { id: 'friendly', label: 'Amical' }, { id: 'training', label: 'Opposition' }]} /></div>
      {done ? <Btn kind="ghost" className="w-full" onClick={() => patch({ status: 'live' })}>Rouvrir la saisie</Btn> : <Btn kind="ghost" className="w-full" onClick={() => patch({ status: 'finished' })}>Clore la rencontre</Btn>}
      <DeleteMatch onDelete={async () => { await api('/api/matches/' + id, { method: 'DELETE' }); go('/matchs'); }} />
    </Card>}

    {invite && <ObserverInvite matchId={id} team={team} onClose={() => { setInvite(false); reload(); }} />}
    {edit && <ShotEditor shot={edit === 'new' ? null : edit} match={m} team={team} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
  </div>;
}
function Compare({ label, a, b }: { label: string; a: string | number; b: string | number }) {
  return <div className="flex items-center border-t border-line py-2 first:border-0"><b className="w-16 text-lg text-accent">{a}</b><span className="flex-1 text-center text-sm text-mute">{label}</span><b className="w-16 text-right text-lg text-data">{b}</b></div>;
}
function DeleteMatch({ onDelete }: { onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  return sure ? <div className="flex gap-2"><Btn kind="danger" className="flex-1" onClick={onDelete}>Supprimer définitivement</Btn><Btn kind="ghost" onClick={() => setSure(false)}>Annuler</Btn></div>
    : <Btn kind="danger" className="w-full" onClick={() => setSure(true)}>Supprimer la rencontre</Btn>;
}
function FeelingForm({ onSave, onSkip }: { onSave: (f: Record<string, string>) => void; onSkip: () => void }) {
  const [f, setF] = useState<Record<string, string>>({});
  const Q = [['dominated', 'Avez-vous dominé ?'], ['chances', 'Avez-vous créé suffisamment d’occasions ?'], ['deserved', 'Votre équipe a-t-elle mérité ce résultat ?']];
  return <Card glow><div className="eyebrow">Avant de voir les chiffres</div><p className="mt-1 text-lg font-bold">Quel est votre ressenti ?</p>
    {Q.map(([k, q]) => <div key={k} className="mt-3"><div className="mb-1 font-semibold">{q}</div>
      <Segmented value={f[k] ?? ''} onChange={(v) => setF({ ...f, [k]: v })} options={[{ id: 'yes', label: 'Oui' }, { id: 'no', label: 'Non' }]} /></div>)}
    <div className="mt-4 flex gap-2"><Btn className="flex-1" disabled={Q.some(([k]) => !f[k])} onClick={() => onSave(f)}>Découvrir l’analyse</Btn><Btn kind="ghost" onClick={onSkip}>Passer</Btn></div></Card>;
}
function ShotEditor({ shot, match, team, onClose, onSaved }: { shot: Shot | null; match: Detail['match']; team: Team; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<any>(shot ?? { team: 'us', zone: 'box_good', outcome: 'off', origin: null, period: 1, x: null, y: null, minute: null, shootout: false, clientTs: Date.now() });
  const [error, setError] = useState('');
  const send = async (deleted = false) => {
    const { id: _id, xg: _xg, modelId: _m, modelVersion: _v, ...data } = d;
    // Zone choisie à la main : la position pointée n'est plus valable.
    if (shot && d.zone !== shot.zone) { data.x = null; data.y = null; }
    try { await api(`/api/matches/${match.id}/events`, { body: { events: [{ id: shot?.id ?? crypto.randomUUID(), type: 'shot', deleted, updatedAt: Date.now(), data }] } }); onSaved(); } catch (e: any) { setError(e.message); }
  };
  const Pick = ({ k, opts }: { k: string; opts: [string | number | null, string][] }) => <div className="flex flex-wrap gap-1.5">{opts.map(([v, l]) => <button key={String(v)} onClick={() => setD({ ...d, [k]: d[k] === v && k === 'origin' ? null : v })} aria-pressed={d[k] === v}
    className={cx('min-h-10 rounded-full border px-3 text-sm font-semibold', d[k] === v ? 'border-accent bg-accent text-onaccent' : 'border-line')}>{l}</button>)}</div>;
  return <Sheet onClose={onClose} title={shot ? 'Corriger le tir' : 'Ajouter un tir'}>
    <div className="space-y-3 pb-3">
      <div><div className="eyebrow mb-1">Équipe</div><Pick k="team" opts={[['us', team.name], ['them', match.opponent]]} /></div>
      <div><div className="eyebrow mb-1">Résultat</div><Pick k="outcome" opts={OUTCOMES.map((o) => [o, OUTCOME_LABELS[o]])} /></div>
      <div><div className="eyebrow mb-1">Position</div><Pick k="zone" opts={ZONES.map((z) => [z, ZONE_LABELS[z]])} /></div>
      <div><div className="eyebrow mb-1">Origine (facultatif)</div><Pick k="origin" opts={ORIGINS.map((o) => [o, ORIGIN_LABELS[o]])} /></div>
      <div><div className="eyebrow mb-1">Période</div><Pick k="period" opts={Array.from({ length: match.periods }, (_, i) => [i + 1, String(i + 1)])} /></div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="flex gap-2">{shot && <Btn kind="danger" onClick={() => send(true)}>Supprimer</Btn>}<Btn className="flex-1" onClick={() => send()}>Enregistrer</Btn></div>
      <p className="text-xs text-mute">Le score et les buts attendus sont recalculés aussitôt.</p>
    </div>
  </Sheet>;
}
export type { SideStats };
