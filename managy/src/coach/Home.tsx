import { useState } from 'react';
import { api } from '../api';
import { ErrorBox, Spinner, useLoad } from '../ui';
import { NewMatch } from './Matches';
import { MembershipGate, Notices, TrialBanner, Welcome } from './Membership';
import type { Access, Go, Team } from './shared';

interface HomeData { next: { id: string; opponent: string; status: string } | null }
const ICONS = {
  observe: 'M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7-10-7-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  analyse: 'M4 20V11M10 20V4M16 20v-6M21 20H3M19 7l-3-3-3 3',
  plan: 'M8 4h8v3H8zM6 5.500H5a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6.500a1 1 0 0 0-1-1h-1M8 13l2.500 2.500L16 10',
};

/** Accueil : trois choix, rien d'autre. Les chiffres vivent dans « Analyser ». */
export default function Home({ team, go, access, reload: reloadSession }: { team: Team; go: Go; access: Access; reload: () => void }) {
  const { data, error } = useLoad(() => api<HomeData>(`/api/teams/${team.id}/home`), [team.id]);
  const [create, setCreate] = useState(false);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Spinner />;
  const observe = () => (data.next ? go('/matchs/' + data.next.id) : access.canCreate ? setCreate(true) : go('/matchs'));
  const choices = [
    { id: 'observe', title: 'Observer', text: 'Un match officiel, amical ou une opposition d’entraînement.', note: data.next ? `${data.next.status === 'live' ? 'En cours' : 'Prêt'} : ${team.name} — ${data.next.opponent}` : null, act: observe, main: true },
    { id: 'analyse', title: 'Analyser', text: 'Votre dernier match, et la dynamique des derniers.', note: null, act: () => go('/analyse'), main: false },
    { id: 'plan', title: 'Planifier', text: 'Vos objectifs et vos exercices d’entraînement.', note: null, act: () => go('/seances'), main: false },
  ] as const;
  return <div className="flex flex-col gap-4" data-testid="home">
    <Notices access={access} reload={reloadSession} />
    <MembershipGate access={access} reload={reloadSession} />
    <Welcome team={team} go={go} onCreate={() => setCreate(true)} />
    <div className="flex flex-col gap-3.5 pt-1">
      {choices.map((c) => <button key={c.id} onClick={c.act} data-choice={c.id}
        className={'flex min-h-32 w-full items-center gap-4 rounded-[2rem] px-5 py-5 text-left transition active:scale-[0.985] ' + (c.main ? 'neo border-accent' : 'neo')}>
        <span className={'flex h-16 w-16 shrink-0 items-center justify-center rounded-full ' + (c.main ? 'bg-accent text-onaccent' : 'bg-card2')}>
          <svg viewBox="0 0 24 24" className={'h-8 w-8 ' + (c.main ? '' : 'text-accent')} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[c.id]} /></svg></span>
        <span className="min-w-0 flex-1">
          <span className="display block text-4xl">{c.title}</span>
          <span className="mt-1.5 block leading-snug text-mute">{c.text}</span>
          {c.note && <span className="mt-2 block truncate text-sm font-bold text-accent">{c.note}</span>}
        </span>
        <span aria-hidden className="text-3xl opacity-60">›</span>
      </button>)}
    </div>
    <TrialBanner access={access} />
    {create && <NewMatch team={team} onClose={() => setCreate(false)} onCreated={(id) => { setCreate(false); go('/matchs/' + id); }} />}
  </div>;
}
