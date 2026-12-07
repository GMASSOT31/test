import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { PITCH } from '../shared/xg';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

export function Card({ children, className, glow, onClick }: { children: ReactNode; className?: string; glow?: boolean; onClick?: () => void }) {
  const C: any = onClick ? 'button' : 'div';
  return <C onClick={onClick} className={cx('block w-full rounded-2xl border border-line bg-card p-4 text-left', glow && 'glow', className)}>{children}</C>;
}
export function Btn({ children, onClick, kind = 'primary', className, disabled, type, big }: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'soft' | 'danger'; className?: string; disabled?: boolean; type?: 'submit' | 'button'; big?: boolean;
}) {
  const k = { primary: 'bg-accent text-onaccent font-bold', ghost: 'border border-line text-ink', soft: 'bg-card2 text-ink', danger: 'border border-bad text-bad' }[kind];
  return <button type={type ?? 'button'} disabled={disabled} onClick={onClick}
    className={cx('rounded-xl px-4 text-center transition active:scale-[0.98] disabled:opacity-40', big ? 'min-h-14 text-lg' : 'min-h-12', k, className)}>{children}</button>;
}
export function Stat({ value, label, tone }: { value: ReactNode; label: string; tone?: 'accent' | 'data' | 'ink' }) {
  return <div className="min-w-0 flex-1 rounded-xl bg-card2 px-2 py-3 text-center">
    <div className={cx('display text-3xl leading-none', tone === 'data' ? 'text-data' : tone === 'ink' ? 'text-ink' : 'text-accent')}>{value}</div>
    <div className="eyebrow mt-1.5 leading-tight">{label}</div>
  </div>;
}
export function Chip({ children, tone }: { children: ReactNode; tone?: 'accent' | 'data' | 'warn' | 'mute' }) {
  const t = { accent: 'bg-accent text-onaccent', data: 'border border-data text-data', warn: 'border border-warn text-warn', mute: 'border border-line text-mute' }[tone ?? 'mute'];
  return <span className={cx('inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold', t)}>{children}</span>;
}
export function Sheet({ children, onClose, title }: { children: ReactNode; onClose: () => void; title?: string }) {
  return <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
    <div className="sheet safe-b max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] border-t border-line bg-card px-4 pt-4" onClick={(e) => e.stopPropagation()}>
      {title && <div className="mb-3 flex items-center justify-between"><h2 className="display text-xl">{title}</h2>
        <button onClick={onClose} aria-label="Fermer" className="h-11 w-11 rounded-full bg-card2 text-xl">✕</button></div>}
      {children}
    </div>
  </div>;
}
export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 py-3 text-left">
    <span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span>{hint && <span className="block text-sm text-mute">{hint}</span>}</span>
    <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', on ? 'bg-accent' : 'bg-line')}>
      <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-bg transition-all', on ? 'left-[1.4rem]' : 'left-0.5')} /></span>
  </button>;
}
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return <div className="flex rounded-xl bg-card2 p-1" role="tablist">
    {options.map((o) => <button key={o.id} role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
      className={cx('min-h-10 flex-1 rounded-lg px-2 text-sm font-semibold', value === o.id ? 'bg-accent text-onaccent' : 'text-mute')}>{o.label}</button>)}
  </div>;
}
export const Empty = ({ children }: { children: ReactNode }) => <div className="rounded-2xl border border-dashed border-line p-6 text-center text-mute">{children}</div>;
export const Spinner = () => <div className="p-10 text-center text-mute" role="status">Chargement…</div>;
export const ErrorBox = ({ children }: { children: ReactNode }) => <div role="alert" className="rounded-xl border border-bad p-3 text-sm text-bad">{children}</div>;

/** Chargement d'une ressource avec rechargement manuel. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<string | null>(null), [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true; setError(null);
    fn().then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [...deps, tick]); // eslint-disable-line
  return { data, error, reload: useCallback(() => setTick((t) => t + 1), []) };
}

/** Navigation minimale par l'historique du navigateur. */
export function usePath(): [string, (to: string, replace?: boolean) => void] {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => { const f = () => setPath(location.pathname); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  return [path, useCallback((to: string, replace?: boolean) => {
    if (replace) history.replaceState(null, '', to); else history.pushState(null, '', to);
    setPath(to); scrollTo(0, 0);
  }, [])];
}

/** Lignes d'un terrain. `half` : demi-terrain offensif (but en haut) ; sinon terrain entier vertical. */
export function PitchLines({ w, h, half }: { w: number; h: number; half?: boolean }) {
  const L = half ? h * 2 : h, s = 'var(--color-pitchline)';
  const box = (top: boolean, depth: number, halfW: number) => {
    const bw = halfW * 2 * w, bh = depth * L;
    return <rect x={w / 2 - bw / 2} y={top ? 0 : h - bh} width={bw} height={bh} fill="none" stroke={s} strokeWidth="1.5" />;
  };
  const goal = (top: boolean) => <rect x={w / 2 - PITCH.goalHalfWidth * w} y={top ? -5 : h - 1} width={PITCH.goalHalfWidth * 2 * w} height="6" fill={s} />;
  return <g>
    <rect x="0" y="0" width={w} height={h} fill="var(--color-pitch)" stroke={s} strokeWidth="2" rx="2" />
    {box(true, PITCH.boxDepth, PITCH.boxHalfWidth)}{box(true, PITCH.goalAreaDepth, PITCH.goalAreaHalfWidth)}{goal(true)}
    <circle cx={w / 2} cy={PITCH.penaltySpot * L} r="2" fill={s} />
    {half
      ? <path d={`M ${w / 2 - 0.134 * w} ${h} A ${0.134 * w} ${0.134 * w} 0 0 1 ${w / 2 + 0.134 * w} ${h}`} fill="none" stroke={s} strokeWidth="1.5" />
      : <>
        <line x1="0" y1={h / 2} x2={w} y2={h / 2} stroke={s} strokeWidth="1.5" /><circle cx={w / 2} cy={h / 2} r={0.134 * w} fill="none" stroke={s} strokeWidth="1.5" />
        {box(false, PITCH.boxDepth, PITCH.boxHalfWidth)}{box(false, PITCH.goalAreaDepth, PITCH.goalAreaHalfWidth)}{goal(false)}
        <circle cx={w / 2} cy={h - PITCH.penaltySpot * L} r="2" fill={s} />
      </>}
  </g>;
}
