import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ORIGINS, ORIGIN_LABELS, OUTCOME_LABELS, ZONE_LABELS } from '../../shared/catalog';
import type { Origin, Outcome, Shot, Side, TerritoryState } from '../../shared/types';
import { PITCH, zoneFromPoint } from '../../shared/xg';
import { Btn, Sheet, cx } from '../ui';
import { Engine, derive, minuteAt, ordinal } from './store';

// Terrain aux proportions réelles (68 × 105). L'équipe du parent attaque toujours vers le haut de l'écran.
const W = 340, H = 525;
const OUT: Outcome[] = ['saved', 'off', 'blocked', 'post'];
/** Mots simples pour un parent qui ne connaît pas le football. */
const PLAIN: Record<string, string> = { saved: 'Arrêté par le gardien', off: 'À côté ou au-dessus', blocked: 'Contré par un joueur', post: 'Poteau ou barre', unknown: 'Je n’ai pas bien vu' };
const SET_PIECES: { id: Origin; label: string }[] = [{ id: 'corner', label: 'Corner' }, { id: 'fk_direct', label: 'Coup franc' }, { id: 'penalty', label: 'Penalty' }];
/** Pictogrammes au trait : un dessin par choix, pour décider d'un coup d'œil. Décoratifs : le libellé reste le nom du bouton. */
const ICONS: Record<string, React.ReactNode> = {
  goal: <><path d="M3 19V6h18v13" /><path d="M3 10.500h18M3 15h18M8 6v13M12 6v13M16 6v13" strokeWidth="1" opacity="0.5" /><circle cx="12" cy="14.500" r="3.200" fill="currentColor" stroke="none" /></>,
  saved: <path d="M7 12.500V6.500a1.500 1.500 0 0 1 3 0V11m0-1V5a1.500 1.500 0 0 1 3 0v6m0-.500V6a1.500 1.500 0 0 1 3 0v7.500l1.300-2a1.400 1.400 0 0 1 2.400 1.500l-2.300 4.200c-1 2-2.600 3.300-5.400 3.300-3.200 0-5-2-5-5z" />,
  off: <><path d="M3 20.500V11h11v9.500" /><circle cx="18.500" cy="5.500" r="2.800" fill="currentColor" stroke="none" /><path d="M14.200 9.800l1.600-1.600" strokeDasharray="1.500 1.500" /></>,
  blocked: <><circle cx="15.500" cy="5" r="2.200" /><path d="M15.500 8v7m0 0l-2.500 5.500m2.500-5.500l2.500 5.500M11.500 11h8" /><circle cx="5" cy="12.500" r="2.600" fill="currentColor" stroke="none" /><path d="M8.800 12.500h1.400" /></>,
  post: <><path d="M6 21V7h15" strokeWidth="2.600" /><circle cx="6" cy="7" r="3.200" fill="currentColor" stroke="none" /><path d="M2 2.500l1.200 1.200M6 1v1.600M10 2.500L8.800 3.700" /></>,
  unknown: <><path d="M3 3l18 18" /><path d="M10.600 6.100A9.600 9.600 0 0 1 12 6c6 0 9.500 6 9.500 6a16 16 0 0 1-2.500 3.200M6.400 7.700C4 9.400 2.500 12 2.500 12s3.500 6 9.500 6c1.300 0 2.500-.3 3.500-.7M9.900 10a3 3 0 0 0 4.100 4.100" /></>,
  corner: <><path d="M6 21V3.500" /><path d="M6 4l10 3-10 3z" fill="currentColor" /><path d="M3 21h17M12 21a6 6 0 0 0-6-6" /></>,
  fk_direct: <><circle cx="7.500" cy="5.500" r="1.700" /><circle cx="12" cy="5.500" r="1.700" /><circle cx="16.500" cy="5.500" r="1.700" /><path d="M7.500 8.500v6.500M12 8.500v6.500M16.500 8.500v6.500" strokeWidth="2.800" /><circle cx="12" cy="20" r="2.200" fill="currentColor" stroke="none" /></>,
  penalty: <><path d="M4 11.500V4h16v7.500" /><circle cx="12" cy="18" r="2.800" fill="currentColor" stroke="none" /><path d="M12 14v-2.500" strokeDasharray="1.200 1.400" /></>,
  none: <path d="M6 6l12 12M18 6L6 18" />,
};
const Ico = ({ name, className }: { name: string; className?: string }) => <svg viewBox="0 0 24 24" className={cx('shrink-0', className ?? 'h-6 w-6')} fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[name]}</svg>;
interface Pending { team: Side; px: number | null; py: number | null; cx: number; cy: number; origin: Origin | null }

/** Tracé du terrain, commun à la vue principale et à la vue agrandie. */
function FieldArt({ id }: { id: string }) {
  const s = 'var(--color-pitchline)', bw = PITCH.boxHalfWidth * 2 * W, bh = PITCH.boxDepth * H, gw = PITCH.goalAreaHalfWidth * 2 * W, gh = PITCH.goalAreaDepth * H, goal = PITCH.goalHalfWidth * 2 * W;
  return <g>
    <defs><clipPath id={id}><rect x="0" y="0" width={W} height={H} rx="20" /></clipPath></defs>
    <g clipPath={`url(#${id})`}>
      <rect x="0" y="0" width={W} height={H} fill="var(--color-pitch)" />
      {Array.from({ length: 5 }, (_, i) => <rect key={i} x="0" y={H * (0.1 + i * 0.2)} width={W} height={H * 0.1} fill="var(--color-ink)" opacity="0.035" />)}
    </g>
    <g fill="none" stroke={s} strokeWidth="1.6" strokeLinecap="round">
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} /><circle cx={W / 2} cy={H / 2} r={(9.15 / 68) * W} />
      <rect x={W / 2 - bw / 2} y="0" width={bw} height={bh} rx="3" /><rect x={W / 2 - gw / 2} y="0" width={gw} height={gh} rx="2" />
      <rect x={W / 2 - bw / 2} y={H - bh} width={bw} height={bh} rx="3" /><rect x={W / 2 - gw / 2} y={H - gh} width={gw} height={gh} rx="2" />
    </g>
    <circle cx={W / 2} cy={H / 2} r="2.4" fill={s} /><circle cx={W / 2} cy={PITCH.penaltySpot * H} r="2.4" fill={s} /><circle cx={W / 2} cy={H - PITCH.penaltySpot * H} r="2.4" fill={s} />
    <rect x={W / 2 - goal / 2} y="-5" width={goal} height="7" rx="3" fill="var(--color-ink)" /><rect x={W / 2 - goal / 2} y={H - 2} width={goal} height="7" rx="3" fill="var(--color-ink)" />
    <rect x="0" y="0" width={W} height={H} rx="20" fill="none" stroke={s} strokeWidth="2.5" />
  </g>;
}

export default function Observer({ token }: { token: string }) {
  const engine = useMemo(() => new Engine(token), [token]);
  useSyncExternalStore(engine.subscribe, engine.snapshot);
  useEffect(() => { engine.init(); return () => engine.dispose(); }, [engine]);
  const [sun, setSun] = useState(() => localStorage.getItem('managy-sun') === '1');
  useEffect(() => { document.documentElement.classList.toggle('sun', sun); localStorage.setItem('managy-sun', sun ? '1' : '0'); return () => document.documentElement.classList.remove('sun'); }, [sun]);
  const [, setTick] = useState(0);
  useEffect(() => { const i = setInterval(() => setTick((t) => t + 1), 1000); return () => clearInterval(i); }, []);

  const [pending, setPending] = useState<Pending | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [closeHint, setCloseHint] = useState(false);
  // Saisie lancée par le coach lui-même sur cet appareil : on lui proposera de revenir à son espace.
  const coachMatch = useMemo(() => { try { return localStorage.getItem('managy-self:' + token); } catch { return null; } }, [token]);
  const svg = useRef<SVGSVGElement>(null), zoom = useRef<SVGSVGElement>(null), switched = useRef(0);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2200); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!confirm) return; const t = setTimeout(() => setConfirm(false), 4000); return () => clearTimeout(t); }, [confirm]);

  const b = engine.blob;
  if (!b) {
    return <Shell>{engine.error
      ? <div className="m-auto max-w-sm p-6 text-center"><div className="display text-4xl text-accent">MANAGy.</div><p className="mt-4 text-lg">{engine.error}</p><p className="mt-2 text-mute">Demandez un nouveau lien au coach.</p></div>
      : <div className="m-auto text-mute" role="status">Ouverture du match…</div>}</Shell>;
  }
  const { match, mission } = b.info, d = derive(b), shotsOn = mission !== 'territory', terrOn = mission !== 'shots';
  const name = (s: Side) => (s === 'us' ? match.team : match.opponent), short = (s: Side) => name(s).toUpperCase().slice(0, 16);
  const running = d.phase === 'running';
  // Camp où se trouve le ballon : 'opp' = moitié du haut (camp adverse), 'own' = moitié du bas (notre camp).
  const camp: 'opp' | 'own' | null = running && terrOn && (d.terr === 'opp' || d.terr === 'own') ? d.terr : null;
  const asking = running && terrOn && !camp, paused = running && terrOn && d.terr === 'pause';
  const elapsed = running && d.start ? Math.max(0, Date.now() - d.start) : 0;
  const clock = `${String(Math.floor(elapsed / 60000)).padStart(2, '0')}:${String(Math.floor(elapsed / 1000) % 60).padStart(2, '0')}`;
  const stamp = () => { const ts = Date.now(); return { period: Math.max(1, d.period), clientTs: ts, minute: d.start ? minuteAt(ts, d.period, d.start, match.periodMinutes) : null }; };
  const point = (el: SVGSVGElement | null, e: React.MouseEvent) => {
    const m = el?.getScreenCTM(); if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { px: p.x / W, py: p.y / H };
  };

  const tap = (e: React.MouseEvent) => {
    if (!running) return;
    const p = point(svg.current, e); if (!p || p.px < 0 || p.px > 1 || p.py < 0 || p.py > 1) return;
    const half: 'opp' | 'own' = p.py < 0.5 ? 'opp' : 'own';
    if (terrOn && camp !== half) { // premier toucher : le ballon est dans ce camp
      engine.put('territory', { state: half as TerritoryState, ...stamp() }); switched.current = Date.now(); return;
    }
    if (!shotsOn || Date.now() - switched.current < 450) return; // un double toucher involontaire ne crée pas de tir
    // Toucher dans le camp du ballon : un tir. En haut, notre équipe tire ; en bas, l'adversaire.
    setPending({ team: half === 'opp' ? 'us' : 'them', px: p.px, py: p.py, cx: p.px, cy: p.py, origin: null });
  };
  const refine = (e: React.MouseEvent) => { // vue agrandie : l'endroit exact
    if (!pending || pending.px == null) return;
    const p = point(zoom.current, e); if (!p) return;
    const top = pending.team === 'us';
    setPending({ ...pending, px: Math.min(0.99, Math.max(0.01, p.px)), py: top ? Math.min(0.5, Math.max(0.005, p.py)) : Math.min(0.995, Math.max(0.5, p.py)) });
  };
  const setPiece = (o: Origin) => {
    if (!pending) return;
    const origin = pending.origin === o ? null : o, next = { ...pending, origin };
    if (origin === 'penalty' && pending.px != null) { next.px = 0.5; next.py = pending.team === 'us' ? PITCH.penaltySpot : 1 - PITCH.penaltySpot; next.cx = next.px; next.cy = next.py; } // un penalty part du point de penalty
    setPending(next);
  };
  const record = (outcome: Outcome) => {
    if (!pending) return;
    // Coordonnées vues par le tireur : profondeur depuis le but visé, côté gauche/droite dans son sens d'attaque.
    const top = pending.team === 'us', x = pending.px == null ? null : top ? pending.px : 1 - pending.px, y = pending.py == null ? null : top ? pending.py : 1 - pending.py;
    engine.put('shot', { team: pending.team, x, y, zone: zoneFromPoint(x, y, pending.origin), outcome, origin: pending.origin, shootout: false, ...stamp() });
    setPending(null); setToast(outcome === 'goal' ? 'But enregistré' : 'Tir enregistré');
    if (navigator.vibrate) navigator.vibrate(30);
  };
  const setOrigin = (id: string, origin: Origin | null) => {
    const s = b.events[id]?.data as any; if (!s) return;
    engine.patch(id, { origin, zone: zoneFromPoint(s.x, s.y, origin) });
  };
  const undo = () => {
    const last = [...d.ev.shots.map((s) => ({ id: s.id, ts: s.clientTs })), ...d.ev.ownGoals.map((s) => ({ id: s.id, ts: s.clientTs }))].sort((a, c) => c.ts - a.ts)[0];
    if (!last) return;
    engine.remove(last.id); setToast('Dernier tir annulé');
  };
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
  const clockLabel = d.phase === 'break' ? `Démarrer la ${ordinal(d.period + 1)} période` : confirm ? 'Confirmer ?' : d.period >= match.periods ? 'Fin du match' : d.period === 1 && match.periods === 2 ? 'Mi-temps' : `Fin de la ${ordinal(d.period)} période`;
  const pendingN = b.dirty.length, editing = edit ? (d.ev.shots.find((s) => s.id === edit) ?? null) : null;
  const dot = (s: Shot) => (s.x == null || s.y == null ? null : { cx: (s.team === 'us' ? s.x : 1 - s.x) * W, cy: (s.team === 'us' ? s.y : 1 - s.y) * H });
  const lit = (h: 'opp' | 'own') => camp === h;
  const hint = asking ? (paused ? 'Jeu arrêté. À la reprise, touchez le camp du ballon.' : 'Où est le ballon ? Touchez son camp.') : d.phase === 'break' ? 'Pause. À l’écran, rien ne change de côté.' : null;
  const halfText = (h: 'opp' | 'own') => {
    const shooter: Side = h === 'opp' ? 'us' : 'them';
    if (!terrOn) return [`TIR DE ${short(shooter)}`, 'Touchez l’endroit du tir'];
    if (lit(h)) return ['LE BALLON EST ICI', shotsOn ? `Un tir de ${name(shooter).slice(0, 18)} ? Touchez l’endroit` : ''];
    if (camp) return [h === 'opp' ? `CAMP DE ${short('them')}` : 'NOTRE CAMP', h === 'opp' ? 'Le ballon passe ici ? Touchez' : 'Le ballon revient ici ? Touchez'];
    return [h === 'opp' ? `CAMP DE ${short('them')}` : 'NOTRE CAMP', h === 'opp' ? `${name('us').slice(0, 18)} attaque vers ce but` : `Le but de ${name('us').slice(0, 18)}`];
  };
  // Fenêtre de la vue agrandie, centrée sur le premier toucher et maintenue dans le terrain.
  const ZW = W / 1.75, ZH = ZW * 0.62, zx = pending ? Math.min(W - ZW, Math.max(0, pending.cx * W - ZW / 2)) : 0, zy = pending ? Math.min(H - ZH, Math.max(0, pending.cy * H - ZH / 2)) : 0;

  return <Shell>
    <header className="safe-t flex items-center gap-2 px-3 pb-1.5">
      <button onClick={() => setSun(!sun)} aria-label="Mode plein soleil" aria-pressed={sun} className="neo h-11 w-11 shrink-0 rounded-full">
        <svg viewBox="0 0 24 24" className="mx-auto h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>{sun ? <path d="M20 14.500A8 8 0 0 1 9.500 4a7 7 0 1 0 10.500 10.500z" /> : <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M5 19l1.500-1.500M17.500 6.500 19 5" /></>}</svg></button>
      <div className="min-w-0 flex-1 text-center">
        <div className="flex items-center justify-center gap-2" aria-label="Score">
          <span className="min-w-0 flex-1 truncate text-right font-bold">{match.team}</span>
          <span className="display neo rounded-full px-4 py-1 text-3xl" data-testid="score">{d.score[0]} — {d.score[1]}</span>
          <span className="min-w-0 flex-1 truncate text-left font-bold">{match.opponent}</span>
        </div>
        <div className="mt-1 text-sm text-mute">
          {d.phase === 'before' && 'Match pas encore commencé'}{running && <><b className="text-ink">{ordinal(d.period)} période</b> · {clock}</>}
          {d.phase === 'break' && 'Pause'}{d.phase === 'finished' && 'Match terminé'}
          <span className="mx-1.5">·</span>
          <span data-testid="sync" className={pendingN ? 'text-warn' : 'text-accent'}>{pendingN ? `${pendingN} à envoyer` : '✓ Enregistré'}</span>
        </div>
      </div>
      <button onClick={() => setMenu(true)} aria-label="Plus d’options" className="neo h-11 w-11 shrink-0 rounded-full text-xl leading-none">⋯</button>
    </header>

    {d.phase === 'before' && <div className="m-auto w-full max-w-sm px-5 text-center">
      <div className="display text-5xl text-accent">MANAGy.</div>
      <p className="mt-3 text-xl font-bold">{match.team} — {match.opponent}</p>
      <ol className="neo mx-auto mt-5 space-y-2.5 rounded-3xl p-5 text-left text-lg">
        {terrOn && <li><b className="text-accent">1.</b> Touchez la moitié du terrain <b>où se trouve le ballon</b>. Elle s’allume.</li>}
        {shotsOn && <li><b className="text-accent">{terrOn ? '2.' : '1.'}</b> Un tir ? Touchez <b>l’endroit du tir</b>{terrOn ? ' dans la moitié allumée' : ''}, puis dites ce qui s’est passé.</li>}
        <li className="text-base text-mute">Votre équipe attaque toujours vers le haut de l’écran, même après la mi-temps.</li>
      </ol>
      <button onClick={clockAction} className="glow mt-6 min-h-16 w-full rounded-full bg-accent text-xl font-extrabold text-onaccent active:scale-[0.98]">Démarrer le match</button>
      <p className="mt-3 text-sm text-mute">Appuyez au coup d’envoi. Rien à installer, tout est enregistré sur votre téléphone.</p>
    </div>}

    {hint && <div className="neo mx-3 rounded-full px-4 py-2 text-center font-semibold" role="status" data-testid="hint">{hint}</div>}

    {d.phase !== 'before' && d.phase !== 'finished' && <div className="relative min-h-0 flex-1 px-2 pt-1.5">
      <svg ref={svg} viewBox={`-5 -9 ${W + 10} ${H + 18}`} className={cx('h-full w-full touch-none select-none', !running && 'opacity-45')} onClick={tap} role="img" aria-label="Terrain : touchez le camp du ballon, puis l’endroit d’un tir" data-testid="pitch">
        <FieldArt id="clip-main" />
        {(['opp', 'own'] as const).map((h) => { const y = h === 'opp' ? 0 : H / 2, [title, sub] = halfText(h), on = lit(h), dim = terrOn && !!camp && !on; return <g key={h} data-half={h} data-lit={on ? '1' : '0'} className={asking ? 'pulse-soft' : undefined}>
          {on && <rect x="3" y={y + 3} width={W - 6} height={H / 2 - 6} rx="17" fill="var(--color-accent)" fillOpacity="0.2" stroke="var(--color-accent)" strokeWidth="3.5" />}
          {dim && <path d={h === 'opp' ? `M0 ${H / 2}V20a20 20 0 0 1 20-20h${W - 40}a20 20 0 0 1 20 20v${H / 2 - 20}z` : `M0 ${H / 2}v${H / 2 - 20}a20 20 0 0 0 20 20h${W - 40}a20 20 0 0 0 20-20V${H / 2}z`} fill="var(--color-bg)" fillOpacity="0.55" />}
          <text x={W / 2} y={y + H * 0.27} textAnchor="middle" fill="var(--color-ink)" opacity={dim ? 0.75 : terrOn ? 1 : 0.6} fontSize="23" fontWeight="800" fontFamily="Barlow Condensed, sans-serif" letterSpacing="0.5">{title}</text>
          <text x={W / 2} y={y + H * 0.27 + 19} textAnchor="middle" fill="var(--color-ink)" opacity={dim ? 0.75 : terrOn ? 0.9 : 0.55} fontSize="12.5" fontWeight="600">{sub}</text>
        </g>; })}
        {d.ev.shots.filter((s) => !s.shootout).map((s) => { const p = dot(s); return p && <circle key={s.id} {...p} r={s.outcome === 'goal' ? 9 : 6.5} className="pop"
          fill={s.outcome === 'goal' ? (s.team === 'us' ? 'var(--color-accent)' : 'var(--color-data)') : 'none'} stroke={s.team === 'us' ? 'var(--color-accent)' : 'var(--color-data)'} strokeWidth="3" />; })}
      </svg>
    </div>}

    {d.phase === 'finished' && <div className="min-h-0 flex-1 overflow-y-auto px-4">
      <div className="neo mt-2 rounded-3xl p-5 text-center">
        <div className="display text-4xl text-accent">Merci !</div>
        <p className="mt-2 text-lg">Vos observations vont aider l’équipe à progresser.</p>
        <p className="mt-2 text-mute">{pendingN ? 'Gardez cette page ouverte : l’envoi se terminera dès que le réseau reviendra.' : coachMatch ? 'Tout est bien enregistré. Votre analyse est prête.' : 'Tout est bien enregistré.'}</p>
        {!pendingN && (coachMatch
          ? <button onClick={() => { location.href = '/matchs/' + coachMatch; }} className="glow mt-4 min-h-14 w-full rounded-full bg-accent text-lg font-extrabold text-onaccent active:scale-[0.98]">Voir l’analyse du match</button>
          : <button onClick={() => { window.close(); setTimeout(() => setCloseHint(true), 400); }} className="glow mt-4 min-h-14 w-full rounded-full bg-accent text-lg font-extrabold text-onaccent active:scale-[0.98]">Fermer</button>)}
        {closeHint && <p className="mt-3 text-sm text-mute" role="status">Votre téléphone ne nous laisse pas fermer cette page à votre place : fermez simplement l’onglet ou revenez à votre messagerie.</p>}
      </div>
      {shotsOn && d.ev.shots.length > 0 && <><div className="eyebrow mt-5">Un oubli ? Touchez un tir pour le compléter</div>
        <ShotList shots={d.ev.shots} name={name} onPick={setEdit} /></>}
    </div>}

    {d.phase !== 'before' && d.phase !== 'finished' && <footer className="safe-b flex gap-2 px-3 pt-2">
      {shotsOn && <button onClick={undo} disabled={!d.ev.shots.length && !d.ev.ownGoals.length} className="neo min-h-13 min-w-0 flex-1 rounded-full px-2 text-sm font-semibold leading-tight disabled:opacity-40">Annuler le dernier tir</button>}
      {terrOn && running && <button onClick={() => { if (!paused) engine.put('territory', { state: 'pause', ...stamp() }); }} aria-pressed={paused}
        className={cx('min-h-13 min-w-0 flex-1 rounded-full px-2 font-bold leading-tight', paused ? 'bg-warn text-bg' : 'neo')}>{paused ? 'Jeu arrêté' : 'Arrêt de jeu'}</button>}
      <button onClick={clockAction} className={cx('min-h-13 min-w-0 flex-1 rounded-full px-2 font-extrabold leading-tight', d.phase === 'break' ? 'glow bg-accent text-onaccent' : confirm ? 'border-2 border-bad text-bad' : 'neo')}>{clockLabel}</button>
    </footer>}

    {toast && <div role="status" className="rise pointer-events-none fixed inset-x-0 top-24 z-50 mx-auto w-fit rounded-full bg-ink px-5 py-2 font-extrabold text-bg">{toast}</div>}

    {pending && <Sheet onClose={() => setPending(null)}>
      <div className="space-y-2.5 pb-2" data-testid="shot-sheet">
        <div className="flex items-center justify-between gap-2"><h2 className="display text-2xl">Tir de {name(pending.team)}</h2>
          <button onClick={() => setPending(null)} className="neo flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold"><Ico name="none" className="h-4 w-4" />Ce n’était pas un tir</button></div>
        {pending.px != null && <>
          <p className="text-sm text-mute">Vue agrandie : touchez l’endroit exact du tir, si besoin.</p>
          <svg ref={zoom} viewBox={`${zx} ${zy} ${ZW} ${ZH}`} preserveAspectRatio="xMidYMid slice" onClick={refine} className="h-52 w-full touch-none select-none rounded-3xl border-2 border-accent" role="img" aria-label="Vue agrandie du terrain" data-testid="zoom">
            <FieldArt id="clip-zoom" />
            <circle cx={pending.px * W} cy={pending.py! * H} r="8" fill="var(--color-warn)" fillOpacity="0.3" stroke="var(--color-warn)" strokeWidth="2.6" />
            <circle cx={pending.px * W} cy={pending.py! * H} r="1.6" fill="var(--color-warn)" />
          </svg></>}
        <div><p className="mb-1.5 text-sm text-mute">Coup de pied arrêté ? <span className="opacity-80">(facultatif)</span></p>
          <div className="flex gap-2">{SET_PIECES.map((k) => <button key={k.id} onClick={() => setPiece(k.id)} aria-pressed={pending.origin === k.id}
            className={cx('flex min-h-12 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border-2 px-1 text-sm font-bold', pending.origin === k.id ? 'border-accent bg-accent text-onaccent' : 'border-line bg-card2')}><Ico name={k.id} className={cx('h-5 w-5', pending.origin !== k.id && 'text-accent')} />{k.label}</button>)}</div></div>
        <p className="pt-0.5 text-sm text-mute">Que s’est-il passé ?</p>
        <button onClick={() => record('goal')} className="display glow flex min-h-16 w-full items-center justify-center gap-3 rounded-full bg-accent text-4xl text-onaccent active:scale-[0.98]"><Ico name="goal" className="h-9 w-9" />But !</button>
        <div className="grid grid-cols-2 gap-2">{OUT.map((o) => <button key={o} onClick={() => record(o)} className="flex min-h-14 items-center gap-2 rounded-3xl border-2 border-line bg-card2 px-3 text-left font-bold leading-tight"><Ico name={o} className="h-7 w-7 text-accent" /><span className="min-w-0 flex-1">{PLAIN[o]}</span></button>)}</div>
        <button onClick={() => record('unknown')} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line font-semibold text-mute"><Ico name="unknown" className="h-5 w-5" />{PLAIN.unknown}</button>
      </div>
    </Sheet>}

    {editing && <Sheet onClose={() => setEdit(null)} title={`Tir de ${name(editing.team)}${editing.minute ? ` · ${editing.minute}′` : ''}`}>
      <div className="eyebrow mb-1.5">Résultat</div>
      <div className="grid grid-cols-3 gap-2">{(['goal', ...OUT, 'unknown'] as Outcome[]).map((o) => <button key={o} onClick={() => engine.patch(editing.id, { outcome: o })} aria-pressed={editing.outcome === o}
        className={cx('min-h-12 rounded-2xl border-2 text-sm font-bold', editing.outcome === o ? 'border-accent bg-accent text-onaccent' : 'border-line')}>{OUTCOME_LABELS[o]}</button>)}</div>
      <div className="eyebrow mb-1.5 mt-4">Origine de l’action</div>
      <div className="flex flex-wrap gap-2">{ORIGINS.map((o) => <button key={o} onClick={() => setOrigin(editing.id, editing.origin === o ? null : o)} aria-pressed={editing.origin === o}
        className={cx('min-h-11 rounded-full border-2 px-3 text-sm font-semibold', editing.origin === o ? 'border-accent bg-accent text-onaccent' : 'border-line')}>{ORIGIN_LABELS[o]}</button>)}</div>
      <p className="mt-3 text-sm text-mute">Position : {ZONE_LABELS[editing.zone]}</p>
      <div className="mt-4 flex gap-2 pb-2"><Btn kind="danger" className="flex-1" onClick={() => { engine.remove(editing.id); setEdit(null); }}>Supprimer ce tir</Btn><Btn className="flex-1" onClick={() => setEdit(null)}>Terminé</Btn></div>
    </Sheet>}

    {menu && <Sheet onClose={() => setMenu(false)} title="Options">
      <div className="space-y-2 pb-3">
        {shotsOn && running && <>
          <div className="eyebrow">Tir sans position précise, ou tiré de son propre camp</div>
          <div className="flex gap-2">{(['us', 'them'] as Side[]).map((t) => <Btn key={t} kind="soft" className="flex-1" onClick={() => { setMenu(false); setPending({ team: t, px: null, py: null, cx: 0.5, cy: 0.5, origin: null }); }}>Tir de {name(t)}</Btn>)}</div>
          <div className="eyebrow pt-2">But contre son camp</div>
          <div className="flex gap-2">{(['us', 'them'] as Side[]).map((t) => <Btn key={t} kind="soft" className="flex-1" onClick={() => { engine.put('own_goal', { team: t, ...stamp() }); setMenu(false); setToast(`But pour ${name(t)}`); }}>But pour {name(t)}</Btn>)}</div>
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

const Shell = ({ children }: { children: React.ReactNode }) => <div className="obs mx-auto flex h-dvh max-w-lg flex-col text-ink">{children}</div>;
function ShotList({ shots, name, onPick }: { shots: Shot[]; name: (s: Side) => string; onPick: (id: string) => void }) {
  return <ul className="mt-1.5 space-y-1.5">{[...shots].reverse().map((s) => <li key={s.id}>
    <button onClick={() => onPick(s.id)} className="neo flex min-h-12 w-full items-center gap-2 rounded-full px-4 text-left">
      <span className="w-9 text-mute">{s.shootout ? 'TAB' : s.minute ? s.minute + '′' : '—'}</span><span className="min-w-0 flex-1 truncate font-semibold">{name(s.team)}</span>
      <span className={s.outcome === 'goal' ? 'font-bold text-accent' : s.outcome === 'unknown' ? 'text-warn' : ''}>{s.outcome === 'unknown' ? 'À compléter' : OUTCOME_LABELS[s.outcome]}</span><span className="text-mute">›</span>
    </button></li>)}</ul>;
}
