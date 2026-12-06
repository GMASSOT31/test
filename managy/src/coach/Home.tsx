import { useState } from 'react';
import type { Diagnosis } from '../../shared/diagnostic';
import { api, dateFr } from '../api';
import { Btn, Card, ErrorBox, Spinner, Stat, useLoad } from '../ui';
import { NewMatch } from './Matches';
import { MembershipGate, Notices, TrialBanner, Welcome } from './Membership';
import { KIND_LABELS, ObserverInvite, fr, pct, type Access, type Go, type Team } from './shared';

interface HomeData {
  form: { matches: number; xg: number | null; xgAg: number | null; territory: number | null };
  diagnosis: Diagnosis; axis: { ref: string; label: string } | null;
  last: { id: string; opponent: string; date: string; score: number[]; xg: number[]; xp: { us: number; them: number } | null } | null;
  next: { id: string; opponent: string; date: string; status: string; kind: string } | null;
}
export default function Home({ team, go, access, reload: reloadSession }: { team: Team; go: Go; access: Access; reload: () => void }) {
  const { data, error, reload } = useLoad(() => api<HomeData>(`/api/teams/${team.id}/home`), [team.id]);
  const [create, setCreate] = useState(false), [invite, setInvite] = useState(false);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Spinner />;
  const f = data.diagnosis.primary;
  return <div className="space-y-5">
    <Notices access={access} reload={reloadSession} />
    <MembershipGate access={access} reload={reloadSession} />
    <TrialBanner access={access} />
    <Welcome team={team} go={go} onCreate={() => setCreate(true)} />
    <section>
      <div className="eyebrow mb-2">Prochaine rencontre</div>
      {data.next ? <Card glow>
        <button className="w-full text-left" onClick={() => go('/matchs/' + data.next!.id)}>
          <div className="text-lg font-extrabold">{team.name} — {data.next.opponent}</div>
          <div className="text-sm text-mute">{dateFr(data.next.date, true)} · {KIND_LABELS[data.next.kind]}{data.next.status === 'live' ? ' · en cours' : ''}</div></button>
        <div className="mt-3 flex flex-col gap-2"><Btn big onClick={() => setInvite(true)}>Inviter un parent observateur</Btn>
          <Btn kind="ghost" onClick={() => go('/matchs/' + data.next!.id)}>Ouvrir la rencontre</Btn></div>
      </Card> : <Card glow><p className="text-mute">Aucune rencontre à venir.</p>{access.canCreate ? <Btn big className="mt-3 w-full" onClick={() => setCreate(true)}>Enregistrer un match</Btn>
        : <p className="mt-2 text-sm">Vos matchs restent consultables. Pour en enregistrer de nouveaux, voyez les choix proposés ci-dessus.</p>}</Card>}
    </section>

    <section>
      <div className="eyebrow mb-2">Performances · {data.form.matches > 1 ? `${data.form.matches} derniers matchs` : data.form.matches === 1 ? 'dernier match' : '5 derniers matchs'}</div>
      {data.form.matches ? <><div className="flex gap-2">
        <Stat value={fr(data.form.xg, 1)} label="xG créés" /><Stat value={fr(data.form.xgAg, 1)} label="xG subis" tone="data" />
        {team.modules.territory && <Stat value={pct(data.form.territory)} label="Territoire" tone="ink" />}</div>
        <p className="mt-1.5 text-xs text-mute">xG : buts attendus par match, estimés selon un modèle simplifié.</p></>
        : <Card><p className="text-mute">Vos chiffres apparaîtront après la première rencontre observée.</p></Card>}
    </section>

    <section>
      <div className="eyebrow mb-2">Priorité d’entraînement</div>
      {f ? <Card onClick={() => go('/analyse')}>
        <div className="text-xl font-extrabold text-accent">{f.axisLabel}</div><p className="mt-1">{f.text}</p>
        <span className="mt-2 inline-block font-semibold text-data underline">Comprendre le diagnostic</span>
      </Card> : <Card onClick={data.diagnosis.enough ? () => go('/analyse') : undefined}>
        <p className="font-semibold">{data.diagnosis.enough ? 'Aucun signal marquant pour le moment' : 'Pas encore de diagnostic'}</p>
        <p className="mt-1 text-sm text-mute">{data.diagnosis.reason ?? 'Les données relevées ne font ressortir aucune priorité particulière.'}</p></Card>}
      {data.axis && <p className="mt-2 text-sm text-mute">Axe retenu : <b className="text-ink">{data.axis.label}</b></p>}
    </section>

    {data.last && <section>
      <div className="eyebrow mb-2">Dernière rencontre</div>
      <Card onClick={() => go('/matchs/' + data.last!.id)}>
        <div className="flex items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate font-bold">{team.name}</span>
          <span className="display text-3xl">{data.last.score[0]} — {data.last.score[1]}</span><span className="min-w-0 flex-1 truncate text-right font-bold">{data.last.opponent}</span></div>
        <div className="mt-2 text-center text-sm text-mute">Score attendu <b className="text-data">{fr(data.last.xg[0])} — {fr(data.last.xg[1])}</b>{data.last.xp && <> · Points attendus <b className="text-accent">{fr(data.last.xp.us)}</b></>}</div>
      </Card>
    </section>}

    {data.next && access.canCreate && <Btn kind="soft" className="w-full" onClick={() => setCreate(true)}>Enregistrer un autre match</Btn>}
    {create && <NewMatch team={team} onClose={() => setCreate(false)} onCreated={(id) => { setCreate(false); go('/matchs/' + id); }} />}
    {invite && data.next && <ObserverInvite matchId={data.next.id} team={team} onClose={() => { setInvite(false); reload(); }} />}
  </div>;
}
