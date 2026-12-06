import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ORIGINS, ORIGIN_LABELS, OUTCOME_LABELS, ZONE_LABELS } from '../../shared/catalog';
import type { Origin, Outcome, Shot, Side, TerritoryState } from '../../shared/types';
import { zoneFromPoint } from '../../shared/xg';
import { Btn, PitchLines, Sheet, cx } from '../ui';
import { Engine, derive, minuteAt, ordinal } from './store';

const W = 340, H = 480;
const OUT: Outcome[] = ['saved', 'off', 'blocked', 'post', 'unknown'];

export default function Observer({ token }: { token: string }) {
  const engine = useMemo(() => new Engine(token), [token]);
  useSyncExternalStore(engine.subscribe, engine.snapshot);
  useEffect(() => { engine.init(); return () => engine.dispose(); }, [engine]);
  const [sun, setSun] = useState(() => localStorage.getItem('managy-sun') === '1');
  useEffect(() => { document.documentElement.classList.toggle('sun', sun); localStorage.setItem('managy-sun', sun ? '1' : '0'); return () => document.documentElement.classList.remove('sun'); }, [sun]);
  const [, setTick] = useState(0);
  useEffect(() => { const i = setInterval(() => setTick((t) => t + 1), 1000); return () => clearInterval(i); }, []);

  const [pending, setPending] = useState<{ team: Side; x: number | null; y: number | null; px?: number; py?: number } | null>(null);
  const [originFor, setOriginFor] = useState<string | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => { if (!originFor) return; const t = setTimeout(() => setOriginFor(null), 12000); return () => clearTimeout(t); }, [originFor]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!confirm) return; const t = setTimeout(() => setConfirm(false), 4000); return () => clearTimeout(t); }, [confirm]);

  const b = engine.blob;
  if (!b) {
    return <Shell>{engine.error
      ? <div className="m-auto max-w-sm p-6 text-center"><div className="display text-2xl text-accent">MANAGy</div><p className="mt-4 text-lg">{engine.error}</p>
        <p className="mt-2 text-mute">Demandez un nouveau lien au coach.</p></div>
      : <div className="m-auto text-mute" role="status">Ouverture du match…</div>}</Shell>;
  }
  const { match, mission } = b.info, d = derive(b), shotsOn = mission !== 'territory', terrOn = mission !== 'shots';
  const name = (s: Side) => (s === 'us' ? match.team : match.opponent);
  const top: Side = d.usUp ? 'us' : 'them', bottom: Side = d.usUp ? 'them' : 'us';
  const running = d.phase === 'running';
  const elapsed = running && d.start ? Math.max(0, Date.now() - d.start) : 0;
  const clock = `${String(Math.floor(elapsed / 60000)).padStart(2, '0')}:${String(Math.floor(elapsed / 1000) % 60).padStart(2, '0')}`;
  const stamp = () => { const ts = Date.now(); return { period: Math.max(1, d.period), clientTs: ts, minute: d.start ? minuteAt(ts, d.period, d.start, match.periodMinutes) : null }; };

  const tap = (e: React.MouseEvent) => {
    if (!running || !shotsOn || !svg.current) return;
    const m = svg.current.getScreenCTM(); if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const px = p.x / W, py = p.y / H;
    if (px < 0 || px > 1 || py < 0 || py > 1) return;
    const isTop = py < 0.5;
    // Coordonnées vues par le tireur : profondeur depuis le but visé, côté gauche/droite dans son sens d'attaque.
    setPending({ team: isTop ? top : bottom, x: isTop ? px : 1 - px, y: isTop ? py : 1 - py, px, py });
    setOriginFor(null);
  };
  const record = (outcome: Outcome) => {
    if (!pending) return;
    const id = engine.put('shot', { team: pending.team, x: pending.x, y: pending.y, zone: zoneFromPoint(pending.x, pending.y), outcome, origin: null, shootout: false, ...stamp() });
    setPending(null); setOriginFor(id);
    if (navigator.vibrate) navigator.vibrate(30);
  };
  const setOrigin = (id: string, origin: Origin | null) => {
    const s = b.events[id]?.data as any; if (!s) return;
    engine.patch(id, { origin, zone: zoneFromPoint(s.x, s.y, origin) });
  };
  const undo = () => {
    const last = [...d.ev.shots.map((s) => ({ id: s.id, ts: s.clientTs })), ...d.ev.ownGoals.map((s) => ({ id: s.id, ts: s.clientTs }))].sort((a, c) => c.ts - a.ts)[0];
    if (!last) return;
    engine.remove(last.id); setOriginFor(null); setToast('Dernier tir annulé');
  };
  const territory = (state: TerritoryState) => { if (running && d.terr !== state) engine.put('territory', { state, ...stamp() }); };
  const clockAction = () => {
    const ts = Date.now();
    if (d.phase === 'before') engine.put('clock', { kind: 'period_start', period: 1, clientTs: ts });
    else if (d.phase === 'break') engine.put('clock', { kind: 'period_start', period: d.period + 1, clientTs: ts });
    else if (d.phase === 'running') {
      if (!confirm) return setConfirm(true);
      const final = d.period >= match.periods;
      engine.put('clock', { kind: 'period_end', period: d.period, clientTs: ts, final });
      if (final) engine.setLocal({ finished: true });
      setConfirm(false); setPending(null);
    }
  };
  const clockLabel = d.phase === 'before' ? 'Démarrer le match' : d.phase === 'break' ? `Démarrer la ${ordinal(d.period + 1)} période`
    : confirm ? 'Touchez encore pour confirmer' : d.period >= match.periods ? 'Terminer le match' : `Fin de la ${ordinal(d.period)} période`;
  const pendingN = b.dirty.length, editing = edit ? (d.ev.shots.find((s) => s.id === edit) ?? null) : null;
  const dot = (s: Shot) => { const up = s.team === top; return s.x == null || s.y == null ? null : { cx: (up ? s.x : 1 - s.x) * W, cy: (up ? s.y : 1 - s.y) * H }; };

  return <Shell>
    <header className="safe-t flex items-center gap-2 px-3 pb-2">
      <button onClick={() => setSun(!sun)} aria-label="Mode plein soleil" aria-pressed={sun} className="h-12 w-12 shrink-0 rounded-full border border-line text-xl">{sun ? '🌙' : '☀️'}</button>
      <div className="min-w-0 flex-1 text-center">
        <div className="flex items-center justify-center gap-2" aria-label="Score">
          <span className="min-w-0 flex-1 truncate text-right font-bold">{match.team}</span>
          <span className="display rounded-lg bg-card2 px-3 py-1 text-2xl" data-testid="score">{d.score[0]} — {d.score[1]}</span>
          <span className="min-w-0 flex-1 truncate text-left font-bold">{match.opponent}</span>
        </div>
        <div className="mt-0.5 text-sm text-mute">
          {d.phase === 'before' && 'Match pas encore commencé'}{running && <><b className="text-ink">{ordinal(d.period)} période</b> · {clock}</>}
          {d.phase === 'break' && 'Pause'}{d.phase === 'finished' && 'Match terminé'}
          <span className="mx-1.5">·</span>
          <span data-testid="sync" className={pendingN ? 'text-warn' : 'text-accent'}>{pendingN ? `${pendingN} à envoyer` : '✓ Enregistré'}</span>
        </div>
      </div>
      <button onClick={() => setMenu(true)} aria-label="Plus d’options" className="h-12 w-12 shrink-0 rounded-full border border-line text-xl">⋯</button>
    </header>

    {d.phase === 'before' && <div className="m-auto w-full max-w-sm px-5 text-center">
      <div className="display text-3xl text-accent">MANAGy</div>
      <p className="mt-3 text-xl font-bold">{match.team} — {match.opponent}</p>
      <ol className="mx-auto mt-5 space-y-2 text-left text-lg">
        {shotsOn && <><li>1. À chaque tir, touchez le terrain <b>là où le joueur a tiré</b>.</li><li>2. Choisissez le résultat. C’est tout.</li></>}
        {terrOn && <li>{shotsOn ? '3. ' : ''}Indiquez dans quel camp se déroule le jeu, quand il change.</li>}
      </ol>
      <Btn big className="mt-6 w-full" onClick={clockAction}>Démarrer le match</Btn>
      <p className="mt-3 text-sm text-mute">Appuyez au coup d’envoi. Rien à installer, tout est enregistré sur votre téléphone.</p>
    </div>}

    {d.phase !== 'before' && shotsOn && d.phase !== 'finished' && <div className="relative min-h-0 flex-1 px-2">
      <svg ref={svg} viewBox={`-4 -8 ${W + 8} ${H + 16}`} className={cx('h-full w-full touch-none select-none', !running && 'opacity-40')} onClick={tap} role="img" aria-label="Terrain : touchez l’endroit du tir" data-testid="pitch">
        <PitchLines w={W} h={H} />
        <text x={W / 2} y={H * 0.3} textAnchor="middle" fill="var(--color-ink)" opacity="0.5" fontSize="17" fontWeight="800">↑ TIR DE {name(top).toUpperCase().slice(0, 18)}</text>
        <text x={W / 2} y={H * 0.72} textAnchor="middle" fill="var(--color-ink)" opacity="0.5" fontSize="17" fontWeight="800">TIR DE {name(bottom).toUpperCase().slice(0, 18)} ↓</text>
        {d.ev.shots.filter((s) => !s.shootout).map((s) => { const p = dot(s); return p && <circle key={s.id} {...p} r={s.outcome === 'goal' ? 9 : 6} className="pop"
          fill={s.outcome === 'goal' ? (s.team === 'us' ? 'var(--color-accent)' : 'var(--color-data)') : 'none'} stroke={s.team === 'us' ? 'var(--color-accent)' : 'var(--color-data)'} strokeWidth="3" />; })}
        {pending?.px != null && <circle cx={pending.px * W} cy={pending.py! * H} r="13" fill="none" stroke="var(--color-warn)" strokeWidth="4" className="pop" />}
      </svg>
      {d.phase === 'break' && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="rounded-xl bg-bg px-4 py-2 text-lg font-bold">Pause — les équipes changent de côté</span></div>}
    </div>}

    {d.phase !== 'before' && d.phase !== 'finished' && terrOn && <div className={cx('px-3', shotsOn ? 'pt-2' : 'flex min-h-0 flex-1 flex-col justify-center gap-3 py-3')}>
      <div className="eyebrow mb-1.5 text-center">Où se déroule le jeu ?</div>
      <div className={cx('grid gap-2', shotsOn ? 'grid-cols-[1fr_auto_1fr]' : 'flex-1 grid-cols-1')}>
        <TerrBtn on={d.terr === 'own'} disabled={!running} onClick={() => territory('own')} tall={!shotsOn}>Dans notre camp</TerrBtn>
        <TerrBtn on={d.terr === 'pause'} disabled={!running} onClick={() => territory('pause')} tall={false}>{shotsOn ? '⏸' : '⏸ Arrêt de jeu / je ne regarde plus'}</TerrBtn>
        <TerrBtn on={d.terr === 'opp'} disabled={!running} onClick={() => territory('opp')} tall={!shotsOn}>Dans le camp adverse</TerrBtn>
      </div>
    </div>}

    {d.phase === 'finished' && <div className="min-h-0 flex-1 overflow-y-auto px-4">
      <div className="mt-2 rounded-2xl border border-line bg-card p-5 text-center">
        <div className="display text-2xl text-accent">Merci !</div>
        <p className="mt-2 text-lg">Vos observations vont aider l’équipe à progresser.</p>
        <p className="mt-2 text-mute">{pendingN ? 'Gardez cette page ouverte : l’envoi se terminera dès que le réseau reviendra.' : 'Tout est bien enregistré. Vous pouvez fermer cette page.'}</p>
      </div>
      {shotsOn && d.ev.shots.length > 0 && <><div className="eyebrow mt-5">Un oubli ? Touchez un tir pour le compléter</div>
        <ShotList shots={d.ev.shots} name={name} onPick={setEdit} /></>}
    </div>}

    {originFor && b.events[originFor] && !b.events[originFor].deleted && <div className="rise mx-3 mt-2 rounded-2xl border border-line bg-card p-2.5" data-testid="origin-bar">
      <div className="flex items-center justify-between"><span className="text-sm font-bold">✓ Tir enregistré — préciser l’action ? <span className="font-normal text-mute">(facultatif)</span></span>
        <button onClick={() => setOriginFor(null)} aria-label="Fermer" className="h-9 w-9 text-lg">✕</button></div>
      <div className="mt-1 flex gap-2 overflow-x-auto pb-1">{ORIGINS.map((o) => <button key={o} onClick={() => { setOrigin(originFor, o); setOriginFor(null); }}
        className="min-h-11 shrink-0 rounded-full border border-line px-3.5 font-semibold">{ORIGIN_LABELS[o]}</button>)}</div>
    </div>}

    {d.phase !== 'before' && d.phase !== 'finished' && <footer className="safe-b flex gap-2 px-3 pt-2">
      {shotsOn && <Btn kind="ghost" className="flex-1 text-sm leading-tight" onClick={undo} disabled={!d.ev.shots.length && !d.ev.ownGoals.length}>↩ Annuler le dernier tir</Btn>}
      <Btn kind={d.phase === 'break' ? 'primary' : confirm ? 'danger' : 'soft'} className="flex-1 text-sm leading-tight" onClick={clockAction}>{clockLabel}</Btn>
    </footer>}

    {toast && <div role="status" className="rise fixed inset-x-0 top-24 z-50 mx-auto w-fit rounded-full bg-ink px-4 py-2 font-bold text-bg">{toast}</div>}

    {pending && <Sheet onClose={() => setPending(null)} title={`Tir de ${name(pending.team)}`}>
      <div className="grid grid-cols-2 gap-2.5 pb-2">
        <button onClick={() => record('goal')} className="display col-span-2 min-h-20 rounded-2xl bg-accent text-3xl text-onaccent">⚽ But</button>
        {OUT.map((o) => <button key={o} onClick={() => record(o)} className={cx('min-h-16 rounded-2xl border-2 border-line bg-card2 text-lg font-bold', o === 'unknown' && 'col-span-2 min-h-12 text-base font-semibold text-mute')}>{OUTCOME_LABELS[o]}</button>)}
      </div>
    </Sheet>}

    {editing && <Sheet onClose={() => setEdit(null)} title={`Tir de ${name(editing.team)}${editing.minute ? ` · ${editing.minute}′` : ''}`}>
      <div className="eyebrow mb-1.5">Résultat</div>
      <div className="grid grid-cols-3 gap-2">{(['goal', ...OUT] as Outcome[]).map((o) => <button key={o} onClick={() => engine.patch(editing.id, { outcome: o })} aria-pressed={editing.outcome === o}
        className={cx('min-h-12 rounded-xl border-2 text-sm font-bold', editing.outcome === o ? 'border-accent bg-accent text-onaccent' : 'border-line')}>{OUTCOME_LABELS[o]}</button>)}</div>
      <div className="eyebrow mb-1.5 mt-4">Origine de l’action</div>
      <div className="flex flex-wrap gap-2">{ORIGINS.map((o) => <button key={o} onClick={() => setOrigin(editing.id, editing.origin === o ? null : o)} aria-pressed={editing.origin === o}
        className={cx('min-h-11 rounded-full border-2 px-3 text-sm font-semibold', editing.origin === o ? 'border-accent bg-accent text-onaccent' : 'border-line')}>{ORIGIN_LABELS[o]}</button>)}</div>
      <p className="mt-3 text-sm text-mute">Position : {ZONE_LABELS[editing.zone]}</p>
      <div className="mt-4 flex gap-2 pb-2"><Btn kind="danger" className="flex-1" onClick={() => { engine.remove(editing.id); setEdit(null); }}>Supprimer ce tir</Btn><Btn className="flex-1" onClick={() => setEdit(null)}>Terminé</Btn></div>
    </Sheet>}

    {menu && <Sheet onClose={() => setMenu(false)} title="Options">
      <div className="space-y-2 pb-3">
        {shotsOn && running && <>
          <div className="eyebrow">Tir dont vous n’avez pas vu la position</div>
          <div className="flex gap-2">{(['us', 'them'] as Side[]).map((t) => <Btn key={t} kind="soft" className="flex-1" onClick={() => { setMenu(false); setPending({ team: t, x: null, y: null }); }}>Tir de {name(t)}</Btn>)}</div>
          <div className="eyebrow pt-2">But contre son camp</div>
          <div className="flex gap-2">{(['us', 'them'] as Side[]).map((t) => <Btn key={t} kind="soft" className="flex-1" onClick={() => { engine.put('own_goal', { team: t, ...stamp() }); setMenu(false); setToast(`But pour ${name(t)}`); }}>But pour {name(t)}</Btn>)}</div>
          <Btn kind="ghost" className="mt-2 w-full" onClick={() => { engine.setLocal({ flip: !b.flip }); setMenu(false); }}>⇅ Les équipes attaquent dans l’autre sens</Btn>
        </>}
        {shotsOn && d.ev.shots.length > 0 && <><div className="eyebrow pt-2">Tirs enregistrés ({d.ev.shots.length})</div>
          <ShotList shots={d.ev.shots} name={name} onPick={(id) => { setMenu(false); setEdit(id); }} /></>}
        {shotsOn && d.phase === 'finished' && <><div className="eyebrow pt-2">Séance de tirs au but (hors statistiques)</div>
          {(['us', 'them'] as Side[]).map((t) => <div key={t} className="flex gap-2">
            <Btn kind="soft" className="flex-1" onClick={() => engine.put('shot', { team: t, x: null, y: null, zone: 'penalty', origin: 'penalty', outcome: 'goal', shootout: true, period: match.periods + 1, minute: null, clientTs: Date.now() })}>{name(t)} : marqué</Btn>
            <Btn kind="ghost" className="flex-1" onClick={() => engine.put('shot', { team: t, x: null, y: null, zone: 'penalty', origin: 'penalty', outcome: 'off', shootout: true, period: match.periods + 1, minute: null, clientTs: Date.now() })}>manqué</Btn></div>)}
          {d.stats.shootout && <p className="text-center font-bold">Tirs au but : {d.stats.shootout.us} — {d.stats.shootout.them}</p>}</>}
        <p className="pt-2 text-center text-sm text-mute">Lien valable jusqu’au {new Date(b.info.expiresAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.</p>
      </div>
    </Sheet>}
  </Shell>;
}

const Shell = ({ children }: { children: React.ReactNode }) => <div className="mx-auto flex h-dvh max-w-lg flex-col bg-bg text-ink">{children}</div>;
function TerrBtn({ children, on, onClick, disabled, tall }: { children: React.ReactNode; on: boolean; onClick: () => void; disabled: boolean; tall: boolean }) {
  return <button onClick={onClick} disabled={disabled} aria-pressed={on}
    className={cx('rounded-2xl border-2 px-3 font-bold disabled:opacity-40', tall ? 'min-h-32 text-2xl' : 'min-h-14', on ? 'border-accent bg-accent text-onaccent' : 'border-line bg-card2')}>{children}</button>;
}
function ShotList({ shots, name, onPick }: { shots: Shot[]; name: (s: Side) => string; onPick: (id: string) => void }) {
  return <ul className="mt-1.5 space-y-1.5">{[...shots].reverse().map((s) => <li key={s.id}>
    <button onClick={() => onPick(s.id)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-line bg-card px-3 text-left">
      <span className="w-9 text-mute">{s.shootout ? 'TAB' : s.minute ? s.minute + '′' : '—'}</span><span className="min-w-0 flex-1 truncate font-semibold">{name(s.team)}</span>
      <span className={s.outcome === 'goal' ? 'font-bold text-accent' : s.outcome === 'unknown' ? 'text-warn' : ''}>{s.outcome === 'unknown' ? 'À compléter' : OUTCOME_LABELS[s.outcome]}</span><span className="text-mute">›</span>
    </button></li>)}</ul>;
}
