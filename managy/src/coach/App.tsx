import { Suspense, lazy, useEffect, useState } from 'react';
import { api } from '../api';
import { Btn, ErrorBox, Spinner, cx } from '../ui';
import Home from './Home';
import { AnalyseHub, CoachReviews, ReviewQuiz } from './Review';
import { MatchDetail, Matches } from './Matches';
import Settings from './Settings';
import Trainings from './Trainings';
import type { Go, Session } from './shared';

const Analysis = lazy(() => import('./Analysis'));
const TABS = [{ to: '/', label: 'Accueil', icon: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' }, { to: '/matchs', label: 'Observer', icon: 'M3 5h18v14H3zM12 5v14M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3 9h3v6H3M21 9h-3v6h3' }, { to: '/analyse', label: 'Analyser', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' }, { to: '/seances', label: 'Planifier', icon: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4' }];

export function useSession() {
  const [s, setS] = useState<Session | { user: null } | null>(null), [tick, setTick] = useState(0);
  useEffect(() => { api('/api/me').then(setS).catch(() => setS({ user: null })); }, [tick]);
  return { session: s, reload: () => setTick((t) => t + 1) };
}

export function Login({ onDone, go }: { onDone: () => void; go: Go }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { api('/api/setup/status').then((r) => { if (!r.installed) go('/installer', true); }).catch(() => {}); }, []); // eslint-disable-line
  return <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-8">
    <div className="display text-5xl text-accent">MANAGy.</div><p className="mt-1 text-mute">Observez. Comprenez. Progressez.</p>
    <form className="mt-8 space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(''); try { await api('/api/login', { body: { email, password } }); onDone(); } catch (x: any) { setError(x.message); } setBusy(false); }}>
      <label className="block"><span className="eyebrow">Adresse e-mail</span><input className="field mt-1" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="block"><span className="eyebrow">Mot de passe</span><input className="field mt-1" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Btn type="submit" big className="w-full" disabled={busy}>Se connecter</Btn>
    </form>
    <p className="mt-8 text-center text-sm text-mute">Vous avez reçu une invitation ? Ouvrez son lien pour activer votre accès.</p>
    <Btn kind="ghost" className="mt-3 w-full" onClick={() => go('/decouvrir')}>Découvrir MANAGy</Btn>
  </main>;
}

export default function CoachApp({ path, go }: { path: string; go: Go }) {
  const { session, reload } = useSession();
  const [teamId, setTeamId] = useState(() => localStorage.getItem('managy-team'));
  if (!session) return <Spinner />;
  if (!session.user) return <Login onDone={reload} go={go} />;
  const s = session as Session, team = s.teams.find((t) => t.id === teamId) ?? s.teams[0];
  const pick = (id: string) => { localStorage.setItem('managy-team', id); setTeamId(id); };
  const seg = path.split('/').filter(Boolean), tab = '/' + (seg[0] ?? '');
  if (!team) return <Settings session={s} team={null} go={go} reload={reload} pick={pick} />;
  let page;
  if (seg[0] === 'matchs' && seg[1]) page = <MatchDetail key={seg[1]} id={seg[1]} team={team} go={go} />;
  else if (seg[0] === 'matchs') page = <Matches team={team} go={go} />;
  else if (seg[0] === 'seances') page = <Trainings team={team} go={go} />;
  else if (seg[0] === 'analyse' && seg[1] === 'auto') page = <Suspense fallback={<Spinner />}><Analysis team={team} go={go} /></Suspense>;
  else if (seg[0] === 'analyse' && seg[1] === 'coach' && seg[2]) page = <ReviewQuiz key={seg[2]} id={seg[2]} team={team} go={go} />;
  else if (seg[0] === 'analyse' && seg[1] === 'coach') page = <CoachReviews team={team} go={go} />;
  else if (seg[0] === 'analyse') page = <AnalyseHub go={go} />;
  else if (seg[0] === 'reglages') page = <Settings session={s} team={team} go={go} reload={reload} pick={pick} />;
  else page = <Home team={team} go={go} access={s.access} reload={reload} />;
  const hub = !seg[0]; // à l’accueil, les trois choix tiennent lieu de navigation
  return <div className={cx('mx-auto min-h-dvh max-w-lg', hub ? 'pb-8' : 'pb-24')}>
    <header className="safe-t flex items-center gap-3 px-4 pb-1">
      <div className="min-w-0 flex-1"><div className="display text-lg text-accent">MANAGy.</div>
        <div className="truncate text-xl font-extrabold leading-tight">{team.name}</div><div className="truncate text-sm text-mute">{team.categoryLabel} · Saison {team.season}{team.is_demo ? ' · Démonstration' : ''}</div></div>
      <button onClick={() => go('/reglages')} aria-label="Réglages et équipes" className="h-11 w-11 shrink-0 rounded-full border border-line font-bold">{s.user.name.slice(0, 1).toUpperCase()}</button>
    </header>
    <main key={team.id + path} className="rise px-4 pt-3">{page}</main>
    {!hub && <nav className="safe-b fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur" aria-label="Navigation principale">
      <div className="mx-auto flex max-w-lg">{TABS.map((t) => { const on = t.to === tab || (t.to === '/' && !TABS.some((x) => x.to === tab)); return <button key={t.to} onClick={() => go(t.to)} aria-current={on ? 'page' : undefined}
        className={cx('flex min-h-14 flex-1 flex-col items-center justify-center pt-1.5 text-xs font-semibold', on ? 'text-accent' : 'text-mute')}><svg viewBox="0 0 24 24" className="mb-0.5 h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>{t.label}</button>; })}</div>
    </nav>}
  </div>;
}
