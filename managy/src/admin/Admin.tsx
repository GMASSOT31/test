import { useState } from 'react';
import { CATEGORIES, MODULES, QUIZ, ZONE_LABELS, categoryOf } from '../../shared/catalog';
import { EVENT_LABELS, OFFER, QUIZ as QUIZ5, priceLabel } from '../../shared/offer';
import { THRESHOLD_LABELS, diagnose, type MatchInput } from '../../shared/diagnostic';
import { matchStats } from '../../shared/stats';
import type { Shot, XgCoefficients, Zone } from '../../shared/types';
import { api, share } from '../api';
import { useSession, Login } from '../coach/App';
import { TeamForm } from '../coach/Settings';
import { Btn, Card, Chip, ErrorBox, Sheet, Spinner, Toggle, cx, useLoad } from '../ui';

const TABS = ['Tableau de bord', 'Coachs', 'Équipes', 'Invitations', 'Modules', 'Modèle xG', 'Diagnostic'] as const;
const fr = (n: number | null | undefined, d = 1) => (n == null ? '—' : n.toFixed(d).replace('.', ','));
const pct = (n: number | null | undefined) => (n == null ? '—' : Math.round(n * 100) + ' %');
const COEF: [keyof XgCoefficients, string][] = [['penalty', 'Penalty'], ['close', 'Très proche, dans l’axe'], ['box_good', 'Surface, angle favorable'], ['box_tight', 'Surface, angle fermé'], ['outside', 'Hors surface']];

export default function Admin({ go }: { go: (to: string, replace?: boolean) => void }) {
  const { session, reload: relog } = useSession();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Tableau de bord'), [msg, setMsg] = useState(''), [error, setError] = useState(''), [sheet, setSheet] = useState<any>(null);
  const { data, error: loadError, reload } = useLoad(() => api<any>('/api/admin/overview'), [session?.user?.id]);
  if (!session) return <Spinner />;
  if (!session.user) return <Login onDone={relog} go={go} />;
  if (session.user.role !== 'superadmin') return <main className="p-8 text-center"><p>Cet espace est réservé à l’administrateur.</p><Btn className="mt-4" onClick={() => go('/')}>Retour</Btn></main>;
  if (loadError) return <ErrorBox>{loadError}</ErrorBox>;
  if (!data) return <Spinner />;
  const act = async (fn: () => Promise<any>, ok = '') => { setError(''); setMsg(''); try { const r = await fn(); if (ok) setMsg(ok); reload(); return r; } catch (e: any) { setError(e.message); } };
  const k = data.kpis;
  return <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-16">
    <header className="safe-t flex items-center justify-between py-2"><div><div className="display text-sm text-accent">MANAGy</div><h1 className="text-xl font-extrabold">Administration</h1></div><Btn kind="ghost" onClick={() => go('/')}>Espace coach</Btn></header>
    <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2" role="tablist">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setMsg(''); setError(''); }}
      className={cx('min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold', tab === t ? 'bg-accent text-onaccent' : 'border border-line text-mute')}>{t}</button>)}</nav>
    {msg && <p role="status" className="my-2 whitespace-pre-line rounded-xl bg-card2 p-3 text-sm">{msg}</p>}{error && <div className="my-2"><ErrorBox>{error}</ErrorBox></div>}
    <div key={tab} className="rise mt-3 space-y-3">

      {tab === 'Tableau de bord' && <>
        <Btn big className="w-full" onClick={async () => { const r = await act(() => api('/api/referrals')); if (r?.path) { const url = location.origin + r.path; const s = await share('MANAGy', 'Je vous invite à découvrir MANAGy, l’analyse de match pour les entraîneurs amateurs :', url); setMsg(s === 'shared' ? 'Invitation partagée.' : 'Votre lien de parrainage' + (s === 'copied' ? ' (copié)' : '') + ' :\n' + url); } }}>Faire découvrir MANAGy</Btn>
        <Funnel data={data} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{[[k.coaches, 'Coachs actifs'], [k.teams, 'Équipes'], [k.matches, 'Matchs analysés'], [k.shots.toLocaleString('fr-FR'), 'Tirs enregistrés'], [pct(k.invitesActivated), 'Invitations activées'], [fr(k.matchesPerTeam), 'Matchs / équipe']]
          .map(([v, l]) => <div key={l} className="rounded-2xl border border-line bg-card p-3 text-center"><div className="display text-3xl text-accent">{v}</div><div className="eyebrow mt-1">{l}</div></div>)}</div>
        <Card><div className="eyebrow mb-1">Fiabilité des observations et synchronisation</div>
          {[['Tirs sans position connue', pct(k.unlocated)], ['Tirs au résultat inconnu', pct(k.unknownOutcome)], ['Liens d’observation créés (30 j)', k.observerLinks], ['Liens réellement ouverts (30 j)', k.observerUsed], ['Matchs en cours', k.liveMatches]]
            .map(([l, v]) => <div key={l} className="flex justify-between border-t border-line py-2 first:border-0"><span>{l}</span><b>{v}</b></div>)}</Card>
        <Card><div className="eyebrow mb-1">Utilisation des modules (équipes)</div>{MODULES.map((m) => <div key={m.id} className="flex justify-between border-t border-line py-1.5 text-sm first:border-0"><span>{m.label}</span><b>{data.moduleUse[m.id]}</b></div>)}</Card>
        <Card><div className="eyebrow mb-1">Environnement de démonstration</div><p className="text-sm text-mute">Une équipe fictive isolée, avec deux coachs, des rencontres, des séances et des diagnostics. Elle n’entre dans aucun indicateur.</p>
          {data.teams.some((t: any) => t.demo) ? <p className="mt-2 text-sm">Déjà créée : supprimez-la dans l’onglet Équipes pour la régénérer.</p>
            : <Btn kind="soft" className="mt-2 w-full" onClick={async () => { const r = await act(() => api('/api/admin/demo', { method: 'POST' })); if (r) setSheet({ demo: r.accounts }); }}>Créer l’équipe de démonstration</Btn>}</Card>
        <Card><div className="eyebrow mb-1">Journal des modifications</div>{data.audit.map((a: any, i: number) => <div key={i} className="flex justify-between gap-2 border-t border-line py-1.5 text-sm first:border-0">
          <span className="min-w-0 truncate">{a.action} <span className="text-mute">{a.detail}</span></span><span className="shrink-0 text-mute">{a.user ?? '—'} · {new Date(a.createdAt).toLocaleDateString('fr-FR')}</span></div>)}</Card>
      </>}

      {tab === 'Coachs' && <>
        <Btn className="w-full" onClick={() => setSheet({ newUser: true })}>Créer un compte coach</Btn>
        {data.users.map((u: any) => <Card key={u.id}>
          <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="truncate font-bold">{u.name}</div><div className="truncate text-sm text-mute">{u.email}</div><div className="text-sm text-mute">{u.teams ?? 'Aucune équipe'}</div></div>
            <div className="flex shrink-0 flex-col items-end gap-1">{u.requested && <Chip tone="warn">Demande d’adhésion</Chip>}{u.role === 'superadmin' && <Chip tone="accent">Admin</Chip>}{u.demo ? <Chip tone="data">Démo</Chip> : null}{u.status === 'suspended' && <Chip tone="warn">Suspendu</Chip>}</div></div>
          {u.role !== 'superadmin' && <p className="mt-1 text-sm" data-testid={'membership-' + u.email}>{membershipLabel(u)}{u.sponsor ? ` · parrainé par ${u.sponsor}` : ''}</p>}
          {u.role !== 'superadmin' && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            {(u.mtype === 'trial' || (u.mends && u.mends < Date.now())) && <Btn kind={u.requested ? 'primary' : 'ghost'} onClick={() => act(() => api('/api/admin/users/' + u.id, { method: 'PATCH', body: { membership: 'paid' } }), `Adhésion d’un an activée pour ${u.name}.`)}>Activer l’adhésion (1 an)</Btn>}
            <Btn kind="ghost" onClick={() => act(() => api('/api/admin/users/' + u.id, { method: 'PATCH', body: { status: u.status === 'active' ? 'suspended' : 'active' } }))}>{u.status === 'active' ? 'Suspendre' : 'Réactiver'}</Btn>
            <Btn kind="ghost" onClick={async () => { const r = await act(() => api('/api/admin/users/' + u.id, { method: 'PATCH', body: { resetPassword: true } })); if (r?.password) setSheet({ password: r.password, name: u.name }); }}>Nouveau mot de passe</Btn>
            <button className="text-bad underline" onClick={() => setSheet({ delUser: u })}>Supprimer</button></div>}
        </Card>)}
      </>}

      {tab === 'Équipes' && <>
        <Btn className="w-full" onClick={() => setSheet({ newTeam: true })}>Créer une équipe</Btn>
        {data.teams.map((t: any) => <Card key={t.id}>
          <div className="flex items-start justify-between gap-2"><div className="min-w-0"><div className="truncate font-bold">{t.name}</div><div className="text-sm text-mute">{categoryOf(t.category).label} · {t.matches} match(s)</div><div className="text-sm text-mute">Coachs : {t.coaches ?? '—'}</div></div>
            <div className="flex flex-col items-end gap-1">{t.demo ? <Chip tone="data">Démo</Chip> : null}{t.archived ? <Chip tone="warn">Archivée</Chip> : null}</div></div>
          <div className="mt-2 flex flex-wrap gap-2 text-sm">
            <Btn kind="ghost" onClick={() => setSheet({ members: t })}>Coachs</Btn>
            <Btn kind="ghost" onClick={() => act(() => api('/api/admin/teams/' + t.id, { method: 'PATCH', body: { archived: !t.archived } }))}>{t.archived ? 'Désarchiver' : 'Archiver'}</Btn>
            <Btn kind="ghost" onClick={() => setSheet({ season: t })}>Nouvelle saison</Btn>
            <button className="text-bad underline" onClick={() => setSheet({ delTeam: t })}>Supprimer</button></div>
        </Card>)}
      </>}

      {tab === 'Invitations' && <ReferralSettings data={data} act={act} />}
      {tab === 'Invitations' && <MemberCode state={data.memberCode} act={act} />}
      {tab === 'Invitations' && (data.invitations.length ? data.invitations.map((i: any) => <Card key={i.id}>
        <div className="flex items-center justify-between gap-2"><div className="min-w-0"><div className="truncate font-semibold">{i.kind === 'coach' ? 'Ancienne invitation' : `Co-coach · ${i.team}`}</div>
          <div className="text-sm text-mute">par {i.inviter} · {new Date(i.createdAt).toLocaleDateString('fr-FR')}{i.opened ? ' · ouverte' : ''}</div></div>
          <Chip tone={i.status === 'used' ? 'accent' : i.status === 'pending' ? 'data' : 'mute'}>{{ pending: 'En attente', used: 'Activée', revoked: 'Révoquée', expired: 'Expirée' }[i.status as string]}</Chip></div>
        {i.quiz && <p className="mt-1 text-sm text-mute">{QUIZ.map((q) => i.quiz[q.id]).filter(Boolean).join(' · ')}</p>}
        {i.status === 'pending' && <button className="mt-1 text-sm text-bad underline" onClick={() => act(() => api('/api/invitations/' + i.id, { method: 'DELETE' }))}>Révoquer</button>}
      </Card>) : <Card><p className="text-mute">Aucune invitation pour le moment.</p></Card>)}

      {tab === 'Modules' && <Card><p className="mb-1 text-sm text-mute">Un module désactivé ici disparaît pour toutes les équipes. Activé, chaque coach choisit de l’utiliser ou non.</p>
        {MODULES.map((m) => <div key={m.id} className="border-t border-line first:border-0"><Toggle on={data.modules[m.id]} label={m.label} hint={m.hint} onChange={(v) => act(() => api('/api/admin/modules', { method: 'PUT', body: { [m.id]: v } }))} /></div>)}</Card>}

      {tab === 'Modèle xG' && <Models data={data} act={act} />}
      {tab === 'Diagnostic' && <Rules data={data} act={act} />}
    </div>

    {sheet?.demo && <Sheet onClose={() => setSheet(null)} title="Comptes de démonstration"><div className="space-y-2 pb-3"><p className="text-sm text-mute">Notez ces accès maintenant : ils ne seront plus affichés. L’équipe est aussi visible depuis votre espace coach.</p>
      {sheet.demo.map((a: any) => <Card key={a.email}><div className="font-bold">{a.name}</div><div className="select-all text-sm">{a.email}</div><div className="select-all font-mono text-sm text-accent">{a.password}</div></Card>)}</div></Sheet>}
    {sheet?.password && <Sheet onClose={() => setSheet(null)} title="Mot de passe provisoire"><div className="pb-3"><p>Transmettez-le à {sheet.name}, qui pourra le changer dans ses réglages.</p><p className="mt-3 select-all rounded-xl bg-card2 p-3 text-center font-mono text-xl text-accent">{sheet.password}</p></div></Sheet>}
    {sheet?.newUser && <Sheet onClose={() => setSheet(null)} title="Nouveau coach"><NewUser onDone={async (b) => { const r = await act(() => api('/api/admin/users', { body: b })); setSheet(r ? { password: r.password, name: b.name } : null); }} /></Sheet>}
    {sheet?.newTeam && <Sheet onClose={() => setSheet(null)} title="Nouvelle équipe"><NewTeam users={data.users} onDone={async (b) => { await act(() => api('/api/admin/teams', { body: b }), 'Équipe créée.'); setSheet(null); }} /></Sheet>}
    {sheet?.members && <Sheet onClose={() => setSheet(null)} title={`Coachs · ${sheet.members.name}`}><div className="space-y-2 pb-3">
      {data.users.filter((u: any) => !u.demo || sheet.members.demo).map((u: any) => { const inTeam = (u.teams ?? '').split(', ').includes(sheet.members.name); return <div key={u.id} className="flex items-center justify-between gap-2 border-t border-line py-2 first:border-0">
        <span className="min-w-0 truncate">{u.name}</span>{inTeam ? <Btn kind="ghost" onClick={() => act(() => api('/api/admin/teams/' + sheet.members.id, { method: 'PATCH', body: { removeCoach: u.id } }))}>Retirer</Btn>
          : <Btn kind="soft" onClick={() => act(() => api('/api/admin/teams/' + sheet.members.id, { method: 'PATCH', body: { addCoach: u.id } }))}>Associer</Btn>}</div>; })}</div></Sheet>}
    {sheet?.season && <Sheet onClose={() => setSheet(null)} title="Changer de saison"><SeasonForm onDone={async (label) => { await act(() => api('/api/admin/teams/' + sheet.season.id, { method: 'PATCH', body: { newSeason: label } }), 'Nouvelle saison ouverte. L’historique précédent est conservé.'); setSheet(null); }} /></Sheet>}
    {sheet?.delUser && <Sheet onClose={() => setSheet(null)} title="Supprimer le compte"><div className="space-y-3 pb-3"><p>Supprimer définitivement le compte de <b>{sheet.delUser.name}</b> ? Ses équipes restent accessibles à leurs autres coachs.</p>
      <Btn kind="danger" className="w-full" onClick={async () => { await act(() => api('/api/admin/users/' + sheet.delUser.id, { method: 'DELETE' })); setSheet(null); }}>Supprimer définitivement</Btn></div></Sheet>}
    {sheet?.delTeam && <Sheet onClose={() => setSheet(null)} title="Supprimer l’équipe"><DelTeam team={sheet.delTeam} onDone={async (confirm) => { await act(() => api('/api/admin/teams/' + sheet.delTeam.id, { method: 'DELETE', body: { confirm } }), 'Équipe supprimée.'); setSheet(null); }} /></Sheet>}
  </div>;
}

const membershipLabel = (u: any) => u.mstatus === 'stopped' ? 'A arrêté son expérimentation' : u.mtype === 'trial' ? `Expérimentation : ${u.trial} match(s) sur ${OFFER.trialMatches}`
  : u.mtype === 'guest' ? 'Co-coach' : u.mends ? `${u.mtype === 'sponsored' ? 'Adhésion offerte (parrainage)' : 'Adhésion annuelle'} ${u.mends < Date.now() ? 'échue le' : 'jusqu’au'} ${new Date(u.mends).toLocaleDateString('fr-FR')}` : 'Adhérent';

/** Pilotage du parcours d'acquisition : comptages anonymes sur 30 jours. La valeur réelle se lit en bas, dans l'usage. */
function Funnel({ data }: { data: any }) {
  const n = (name: string, variant?: string) => data.funnel.filter((e: any) => e.name === name && (!variant || e.variant === variant)).reduce((a: number, e: any) => a + e.n, 0);
  const rows = Object.keys(EVENT_LABELS), top = (qid: string) => data.answers.filter((a: any) => a.detail.startsWith(qid + ':')).map((a: any) => ({ id: a.detail.split(':')[1], n: a.n }));
  return <Card data-testid="funnel"><div className="eyebrow mb-1">Parcours d’acquisition · 30 jours</div>
    <div className="flex border-b border-line pb-1 text-xs text-mute"><span className="flex-1">Étape</span><span className="w-16 text-right">Parrainé</span><span className="w-16 text-right">Public</span></div>
    {rows.map((r) => <div key={r} className="flex border-t border-line py-1.5 text-sm first:border-0"><span className="min-w-0 flex-1 truncate">{EVENT_LABELS[r]}</span>
      <b className="w-16 text-right">{n(r, 'sponsored') || (['first_match_completed', 'fifth_match_completed', 'sponsorship_renewed', 'invitation_shared'].includes(r) ? n(r) : 0)}</b><b className="w-16 text-right">{['first_match_completed', 'fifth_match_completed', 'sponsorship_renewed', 'invitation_shared'].includes(r) ? '—' : n(r, 'public')}</b></div>)}
    <details className="mt-2"><summary className="text-sm font-semibold">Réponses au questionnaire</summary>
      {QUIZ5.map((q) => <div key={q.id} className="mt-2 text-sm"><div className="text-mute">{q.q}</div>{q.a.map((a) => <div key={a.id} className="flex justify-between"><span>{a.label}</span><b>{top(q.id).find((x: any) => x.id === a.id)?.n ?? 0}</b></div>)}</div>)}</details>
    <p className="mt-2 text-xs text-mute">Aucun identifiant de personne n’est enregistré. L’indicateur qui compte : le passage du premier au cinquième match, puis la confirmation.</p></Card>;
}
function ReferralSettings({ data, act }: { data: any; act: (fn: () => Promise<any>, ok?: string) => Promise<any> }) {
  const [limit, setLimit] = useState(String(data.settings.referralLimit || ''));
  return <Card><div className="eyebrow mb-1">Règles du parrainage</div>
    <p className="text-sm text-mute">Tarif grand public : {priceLabel} par an · expérimentation : {OFFER.trialMatches} matchs · adhésion : {OFFER.membershipDays} jours. Ces valeurs se modifient dans le fichier de configuration de l’offre.</p>
    <label className="mt-3 flex items-center justify-between gap-3"><span>Nombre maximal de filleuls par adhérent <span className="text-mute">(vide : sans limite)</span></span>
      <input className="field w-20 text-right" inputMode="numeric" value={limit} aria-label="Nombre maximal de filleuls" onChange={(e) => setLimit(e.target.value.replace(/\D/g, ''))} onBlur={() => Number(limit || 0) !== data.settings.referralLimit && act(() => api('/api/admin/settings', { method: 'PUT', body: { referralLimit: Number(limit || 0) } }), 'Limite enregistrée.')} /></label>
    <div className="border-t border-line"><Toggle on={data.settings.requireCode} label="Exiger le code adhérent à l’inscription parrainée" hint="En plus du lien d’invitation. Désactivé : le lien suffit." onChange={(v) => act(() => api('/api/admin/settings', { method: 'PUT', body: { requireCode: v } }))} /></div></Card>;
}
function MemberCode({ state, act }: { state: string; act: (fn: () => Promise<any>, ok?: string) => Promise<any> }) {
  const [code, setCode] = useState('');
  return <Card><div className="eyebrow mb-1">Code adhérent</div>
    <p className="text-sm text-mute">Utilisé seulement si vous l’exigez ci-dessus pour les inscriptions parrainées. {state === 'none' ? <b className="text-warn">Aucun code défini.</b> : state === 'admin' ? 'Un code est en vigueur (défini ici).' : 'Un code est en vigueur (défini à la mise en ligne).'} Il n’est jamais affiché.</p>
    <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); await act(() => api('/api/admin/member-code', { method: 'PUT', body: { code } }), 'Code adhérent modifié.'); setCode(''); }}>
      <input className="field flex-1" type="password" autoComplete="off" placeholder="Nouveau code" aria-label="Nouveau code adhérent" value={code} onChange={(e) => setCode(e.target.value)} /><Btn type="submit" disabled={code.replace(/[^0-9a-z]/gi, '').length < 6}>Modifier</Btn></form></Card>;
}
function NewUser({ onDone }: { onDone: (b: { name: string; email: string }) => void }) {
  const [name, setName] = useState(''), [email, setEmail] = useState('');
  return <form className="space-y-3 pb-3" onSubmit={(e) => { e.preventDefault(); onDone({ name, email }); }}>
    <input className="field" placeholder="Nom" required value={name} onChange={(e) => setName(e.target.value)} /><input className="field" type="email" placeholder="Adresse e-mail" required value={email} onChange={(e) => setEmail(e.target.value)} />
    <p className="text-sm text-mute">Un mot de passe provisoire sera affiché une seule fois.</p><Btn type="submit" className="w-full">Créer le compte</Btn></form>;
}
function NewTeam({ users, onDone }: { users: any[]; onDone: (b: any) => void }) {
  const [coachId, setCoach] = useState(users[0]?.id ?? '');
  return <div className="space-y-3 pb-3"><label className="block"><span className="eyebrow">Coach principal</span><select className="field mt-1" value={coachId} onChange={(e) => setCoach(e.target.value)}>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
    <TeamForm cta="Créer l’équipe" onSubmit={async (v) => onDone({ ...v, coachId })} /></div>;
}
function SeasonForm({ onDone }: { onDone: (label: string) => void }) {
  const y = new Date().getFullYear(), [label, setLabel] = useState(`${y}/${y + 1}`);
  return <div className="space-y-3 pb-3"><p className="text-sm text-mute">Les analyses repartent de zéro pour la nouvelle saison. Les rencontres précédentes restent enregistrées.</p>
    <input className="field" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Libellé de la saison" /><Btn className="w-full" onClick={() => onDone(label)}>Ouvrir cette saison</Btn></div>;
}
function DelTeam({ team, onDone }: { team: any; onDone: (confirm: string) => void }) {
  const [c, setC] = useState('');
  return <div className="space-y-3 pb-3"><p>Tous les matchs, tirs, séances et notes de <b>{team.name}</b> seront définitivement supprimés.</p>
    {!team.demo && <input className="field" placeholder={`Saisissez « ${team.name} »`} value={c} onChange={(e) => setC(e.target.value)} aria-label="Nom de l’équipe" />}
    <Btn kind="danger" className="w-full" disabled={!team.demo && c !== team.name} onClick={() => onDone(c)}>Supprimer définitivement</Btn></div>;
}

function Models({ data, act }: { data: any; act: (fn: () => Promise<any>, ok?: string) => Promise<any> }) {
  const [category, setCategory] = useState(''), current = data.models.find((m: any) => m.active && (m.category ?? '') === category) ?? data.models.find((m: any) => m.active && !m.category);
  const [coef, setCoef] = useState<Record<string, string>>({}), [note, setNote] = useState('');
  const val = (k: string) => coef[k] ?? String(current?.coefficients[k] ?? '').replace('.', ',');
  const parsed = Object.fromEntries(COEF.map(([k]) => [k, Number(val(k).replace(',', '.'))]));
  const valid = COEF.every(([k]) => Number.isFinite(parsed[k]) && parsed[k] >= 0 && parsed[k] <= 1);
  const agg = (cat: string) => data.aggregates.filter((a: any) => a.category === cat);
  return <>
    <Card><p className="text-sm text-mute">Ces coefficients sont des estimations de départ, pas un référentiel validé. Chaque modification crée une <b className="text-ink">nouvelle version</b> : les tirs déjà enregistrés conservent leur valeur et la version utilisée.</p>
      <label className="mt-3 block"><span className="eyebrow">Modèle</span><select className="field mt-1" value={category} onChange={(e) => { setCategory(e.target.value); setCoef({}); }}><option value="">Général (toutes catégories)</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>Propre à : {c.label}</option>)}</select></label>
      <p className="mt-2 text-sm">Version en vigueur : <b>{current ? `${current.category ? categoryOf(current.category).label : 'Général'} v${current.version}` : '—'}</b></p>
      {COEF.map(([k, l]) => <label key={k} className="mt-2 flex items-center justify-between gap-3"><span>{l}</span><input className="field w-24 text-right" inputMode="decimal" value={val(k)} onChange={(e) => setCoef({ ...coef, [k]: e.target.value })} aria-label={l} /></label>)}
      <input className="field mt-3" placeholder="Motif de la modification (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} />
      <Btn className="mt-3 w-full" disabled={!valid} onClick={async () => { await act(() => api('/api/admin/models', { body: { category: category || null, coefficients: parsed, note } }), 'Nouvelle version enregistrée. Elle s’applique aux prochains tirs.'); setCoef({}); setNote(''); }}>Publier une nouvelle version</Btn>
      {!valid && <p className="mt-1 text-sm text-bad">Chaque coefficient doit être compris entre 0 et 1.</p>}</Card>
    <Card><div className="eyebrow mb-1">Historique des versions</div>{data.models.map((m: any) => <div key={m.id} className="border-t border-line py-2 text-sm first:border-0">
      <div className="flex justify-between"><b>{m.category ? categoryOf(m.category).label : 'Général'} · v{m.version}</b>{m.active ? <Chip tone="accent">En vigueur</Chip> : <span className="text-mute">Remplacée</span>}</div>
      <div className="text-mute">{COEF.map(([k]) => fr(m.coefficients[k], 2)).join(' · ')}{m.note ? ` — ${m.note}` : ''} · {new Date(m.createdAt).toLocaleDateString('fr-FR')}</div></div>)}</Card>
    <Card><div className="eyebrow mb-1">Données agrégées anonymisées</div><p className="mb-2 text-sm text-mute">Part de buts observée par zone, toutes équipes confondues (hors démonstration). À comparer aux coefficients quand le volume sera suffisant.</p>
      {CATEGORIES.filter((c) => agg(c.id).length).map((c) => <div key={c.id} className="mb-2"><div className="font-semibold">{c.label}</div>
        {agg(c.id).map((a: any) => <div key={a.zone} className="flex justify-between text-sm"><span className="text-mute">{ZONE_LABELS[a.zone as Zone]}</span><span>{a.goals} but(s) / {a.shots} tirs · <b>{pct(a.goals / a.shots)}</b>{a.shots < 100 && <span className="text-warn"> · volume faible</span>}</span></div>)}</div>)}
      {!data.aggregates.length && <p className="text-sm text-mute">Aucun tir réel enregistré pour le moment.</p>}</Card>
  </>;
}

function Rules({ data, act }: { data: any; act: (fn: () => Promise<any>, ok?: string) => Promise<any> }) {
  const [t, setT] = useState<Record<string, string>>({}), [sim, setSim] = useState({ shots: 12, zone: 'outside', goals: 0, oppShots: 4, oppZone: 'outside', oppGoals: 1 });
  const val = (k: string) => t[k] ?? String(data.thresholds[k]).replace('.', ',');
  const merged = Object.fromEntries(Object.keys(data.thresholds).map((k) => [k, Number(val(k).replace(',', '.'))])) as any;
  // Simulation : un match fictif passé dans le moteur avec les seuils affichés (enregistrés ou non).
  const mk = (team: 'us' | 'them', n: number, zone: string, goals: number): Shot[] => Array.from({ length: n }, (_, i) => ({ id: team + i, team, x: 0.5, y: 0.1, zone: zone as Zone, outcome: i < goals ? 'goal' : 'off', origin: null, period: 1, minute: 1, clientTs: i, shootout: false, xg: (data.models.find((m: any) => m.active && !m.category)?.coefficients ?? {})[zone] ?? null }));
  const input: MatchInput = { id: 's', date: '2026-01-01', kind: 'official', opponent: 'Simulation', refMinutes: 80, playedMinutes: 80, stats: matchStats({ shots: [...mk('us', sim.shots, sim.zone, sim.goals), ...mk('them', sim.oppShots, sim.oppZone, sim.oppGoals)], ownGoals: [], territory: [], clock: [] }) };
  const d = diagnose([input], 'last', merged, data.rules.filter((r: any) => !r.enabled).map((r: any) => r.id));
  const num = (k: keyof typeof sim, label: string) => <label className="flex items-center justify-between gap-2 text-sm"><span>{label}</span><input className="field w-20 px-2 py-1.5 text-right" inputMode="numeric" value={sim[k]} onChange={(e) => setSim({ ...sim, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 })} aria-label={label} /></label>;
  const zone = (k: 'zone' | 'oppZone', label: string) => <label className="flex items-center justify-between gap-2 text-sm"><span>{label}</span><select className="field w-44 px-2 py-1.5" value={sim[k]} onChange={(e) => setSim({ ...sim, [k]: e.target.value })} aria-label={label}>{(['close', 'box_good', 'box_tight', 'outside'] as Zone[]).map((z) => <option key={z} value={z}>{ZONE_LABELS[z]}</option>)}</select></label>;
  return <>
    <Card><div className="eyebrow mb-1">Règles d’analyse</div>{data.rules.map((r: any) => <div key={r.id} className="border-t border-line first:border-0"><Toggle on={r.enabled} label={r.title} onChange={(v) => act(() => api('/api/admin/rules', { method: 'PUT', body: { rules: { [r.id]: v } } }))} /></div>)}</Card>
    <Card><div className="eyebrow mb-1">Seuils</div><p className="mb-2 text-sm text-mute">Valeurs par match, ramenées à la durée de référence de la catégorie.</p>
      {Object.keys(data.thresholds).map((k) => <label key={k} className="flex items-center justify-between gap-3 border-t border-line py-1.5 text-sm first:border-0"><span>{(THRESHOLD_LABELS as any)[k]}{data.thresholds[k] !== data.defaults[k] && <span className="text-warn"> · modifié</span>}</span>
        <input className="field w-20 px-2 py-1.5 text-right" inputMode="decimal" value={val(k)} onChange={(e) => setT({ ...t, [k]: e.target.value })} aria-label={(THRESHOLD_LABELS as any)[k]} /></label>)}
      <div className="mt-3 flex gap-2"><Btn className="flex-1" onClick={async () => { await act(() => api('/api/admin/rules', { method: 'PUT', body: { thresholds: merged } }), 'Seuils enregistrés.'); setT({}); }}>Enregistrer les seuils</Btn>
        <Btn kind="ghost" onClick={async () => { await act(() => api('/api/admin/rules', { method: 'PUT', body: { thresholds: {} } }), 'Seuils par défaut rétablis.'); setT({}); }}>Par défaut</Btn></div></Card>
    <Card><div className="eyebrow mb-1">Simulation</div><p className="mb-2 text-sm text-mute">Testez les seuils ci-dessus sur un match fictif avant de les enregistrer.</p>
      <div className="space-y-1.5">{num('shots', 'Nos tirs')}{zone('zone', 'Depuis')}{num('goals', 'Nos buts')}{num('oppShots', 'Tirs adverses')}{zone('oppZone', 'Depuis')}{num('oppGoals', 'Buts adverses')}</div>
      <div className="mt-3 rounded-xl bg-card2 p-3 text-sm" data-testid="simulation">{!d.enough ? d.reason : d.primary ? <><b>{d.primary.title}</b><br />Axe : {d.primary.axisLabel}{d.secondary.length > 0 && <><br /><span className="text-mute">Puis : {d.secondary.map((s) => s.title).join(' ')}</span></>}</> : 'Aucun signal marquant.'}</div></Card>
  </>;
}
