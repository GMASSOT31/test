import { useState } from 'react';
import { CATEGORIES, MODULES } from '../../shared/catalog';
import { api, share } from '../api';
import { Btn, Card, Chip, ErrorBox, Sheet, Toggle, useLoad } from '../ui';
import type { Go, Session, Team } from './shared';

interface Inv { id: string; kind: string; team: string | null; status: string; opened: boolean; expiresAt: number }
const INV_STATUS: Record<string, string> = { pending: 'En attente', used: 'Activée', revoked: 'Annulée', expired: 'Expirée' };

export function TeamForm({ onSubmit, cta }: { onSubmit: (v: { name: string; club: string; category: string }) => Promise<void>; cta: string }) {
  const [name, setName] = useState(''), [club, setClub] = useState(''), [category, setCategory] = useState('U14'), [error, setError] = useState('');
  return <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); try { await onSubmit({ name, club, category }); } catch (x: any) { setError(x.message); } }}>
    <label className="block"><span className="eyebrow">Nom de l’équipe</span><input className="field mt-1" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. U14 D1" /></label>
    <label className="block"><span className="eyebrow">Club (facultatif)</span><input className="field mt-1" maxLength={60} value={club} onChange={(e) => setClub(e.target.value)} /></label>
    <label className="block"><span className="eyebrow">Catégorie</span><select className="field mt-1" value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
    {error && <ErrorBox>{error}</ErrorBox>}
    <Btn type="submit" big className="w-full" disabled={!name.trim()}>{cta}</Btn>
  </form>;
}

export default function Settings({ session, team, go, reload, pick }: { session: Session; team: Team | null; go: Go; reload: () => void; pick: (id: string) => void }) {
  const [newTeam, setNewTeam] = useState(false), [link, setLink] = useState<{ url: string; kind: string } | null>(null), [msg, setMsg] = useState(''), [error, setError] = useState('');
  const [pw, setPw] = useState(false), [del, setDel] = useState(false), [confirm, setConfirm] = useState('');
  const inv = useLoad(() => api<{ invitations: Inv[] }>('/api/invitations'), []);
  const members = useLoad(() => (team ? api<{ members: { id: string; name: string; role: string }[] }>(`/api/teams/${team.id}/members`) : Promise.resolve({ members: [] })), [team?.id]);
  const invite = async (kind: string) => {
    setError('');
    try { const r = await api('/api/invitations', { body: { kind, teamId: team?.id } }); setLink({ url: location.origin + r.path, kind }); inv.reload(); reload(); } catch (e: any) { setError(e.message); }
  };
  const text = link?.kind === 'cocoach' ? `Rejoins-moi sur MANAGy pour suivre ${team?.name} ensemble :` : 'J’utilise MANAGy pour analyser les matchs de mon équipe. Je pense que ça peut t’intéresser. Voici ton invitation personnelle :';
  const exportData = async () => {
    const data = await api(`/api/teams/${team!.id}/export`), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = `managy-${team!.name.replace(/\W+/g, '-')}.json`; a.click();
  };
  return <div className={team ? 'space-y-5' : 'mx-auto max-w-lg space-y-5 px-4 py-6'}>
    {!team && <div><div className="display text-3xl text-accent">MANAGy</div><p className="mt-2 text-lg">Bienvenue {session.user.name}. Créez votre première équipe pour commencer.</p></div>}
    {msg && <p role="status" className="rounded-xl bg-card2 p-3 text-sm">{msg}</p>}
    {error && <ErrorBox>{error}</ErrorBox>}

    <section><div className="eyebrow mb-2">Mes équipes</div>
      {session.teams.map((t) => <Card key={t.id} className="mb-2" glow={t.id === team?.id} onClick={() => { pick(t.id); go('/'); }}>
        <div className="flex items-center justify-between gap-2"><div className="min-w-0"><div className="truncate font-bold">{t.name}</div><div className="text-sm text-mute">{t.categoryLabel} · {t.role === 'coach' ? 'Coach' : 'Co-coach'}</div></div>
          {t.id === team?.id && <Chip tone="accent">Active</Chip>}</div></Card>)}
      {!team ? <Card><TeamForm cta="Créer mon équipe" onSubmit={async (v) => { const r = await api('/api/teams', { body: v }); pick(r.id); reload(); go('/'); }} /></Card>
        : <Btn kind="ghost" className="w-full" onClick={() => setNewTeam(true)}>Ajouter une équipe</Btn>}
    </section>

    {team && <section><div className="eyebrow mb-1">Modules de {team.name}</div>
      <Card><p className="mb-1 text-sm text-mute">Relevé des tirs, buts attendus, historique et diagnostic sont toujours actifs. Le reste s’active à votre rythme.</p>
        {MODULES.map((m) => <div key={m.id} className="border-t border-line first:border-0"><Toggle on={team.modules[m.id]} label={m.label} hint={m.hint}
          onChange={async (v) => { await api('/api/teams/' + team.id, { method: 'PATCH', body: { modules: { [m.id]: v } } }); reload(); }} /></div>)}</Card></section>}

    <section><div className="eyebrow mb-2">Invitations</div>
      <Card className="space-y-2">
        {team?.role === 'coach' && <Btn className="w-full" onClick={() => invite('cocoach')}>Inviter un coach de mon équipe</Btn>}
        <Btn kind={team?.role === 'coach' ? 'ghost' : 'primary'} className="w-full" onClick={() => invite('coach')} disabled={session.invitesLeft <= 0}>{session.user.role === 'superadmin' ? 'Faire découvrir MANAGy' : 'Inviter un autre entraîneur'}</Btn>
        <p className="text-sm text-mute">{session.user.role === 'superadmin' ? 'Le lien ouvre un court questionnaire, puis la présentation de MANAGy.' : `${session.invitesLeft} invitation(s) personnelle(s) disponible(s). MANAGy se découvre uniquement par cooptation.`}</p>
        {inv.data?.invitations.slice(0, 8).map((i) => <div key={i.id} className="flex items-center gap-2 border-t border-line pt-2 text-sm">
          <span className="min-w-0 flex-1 truncate">{i.kind === 'cocoach' ? `Co-coach · ${i.team}` : 'Entraîneur'}{i.status === 'pending' && i.opened ? ' · ouverte' : ''}</span><Chip tone={i.status === 'used' ? 'accent' : 'mute'}>{INV_STATUS[i.status]}</Chip>
          {i.status === 'pending' && <button className="text-bad underline" onClick={async () => { await api('/api/invitations/' + i.id, { method: 'DELETE' }); inv.reload(); reload(); }}>Annuler</button>}</div>)}
      </Card></section>

    {team && members.data && <section><div className="eyebrow mb-2">Coachs de l’équipe</div>
      <Card>{members.data.members.map((m) => <div key={m.id} className="flex justify-between border-t border-line py-2 first:border-0"><span className="font-semibold">{m.name}</span><span className="text-mute">{m.role === 'coach' ? 'Coach' : 'Co-coach'}</span></div>)}</Card></section>}

    <section><div className="eyebrow mb-2">Mon compte</div>
      <Card className="space-y-2">
        <div><div className="font-bold">{session.user.name} {session.user.founder && <Chip tone="accent">Membre fondateur</Chip>}</div><div className="text-sm text-mute">{session.user.email}</div></div>
        {session.user.role === 'superadmin' && <Btn kind="soft" className="w-full" onClick={() => go('/admin')}>Espace administrateur</Btn>}
        <Btn kind="ghost" className="w-full" onClick={() => setPw(true)}>Changer mon mot de passe</Btn>
        {team && <Btn kind="ghost" className="w-full" onClick={exportData}>Exporter les données de l’équipe</Btn>}
        {team?.role === 'coach' && <Btn kind="ghost" className="w-full" onClick={() => setDel(true)}>Supprimer cette équipe</Btn>}
        <Btn kind="ghost" className="w-full" onClick={async () => { await api('/api/logout', { method: 'POST' }); reload(); go('/'); }}>Se déconnecter</Btn>
        <p className="text-xs text-mute">Pour installer MANAGy : menu de votre navigateur, puis « Ajouter à l’écran d’accueil ». MANAGy n’enregistre ni nom de joueur, ni photo, ni donnée médicale.</p>
      </Card></section>

    {newTeam && <Sheet onClose={() => setNewTeam(false)} title="Nouvelle équipe"><div className="pb-3"><TeamForm cta="Créer l’équipe" onSubmit={async (v) => { const r = await api('/api/teams', { body: v }); pick(r.id); setNewTeam(false); reload(); go('/'); }} /></div></Sheet>}
    {link && <Sheet onClose={() => setLink(null)} title="Invitation prête"><div className="space-y-3 pb-3">
      <p className="rounded-xl bg-card2 p-3 text-sm">{text}</p><input readOnly className="field text-sm" value={link.url} aria-label="Lien d’invitation" onFocus={(e) => e.target.select()} />
      <Btn big className="w-full" onClick={async () => { const r = await share('MANAGy', text, link.url); setMsg(r === 'copied' ? 'Invitation copiée : collez-la dans un SMS ou WhatsApp.' : ''); if (r !== 'manual') setLink(null); }}>Envoyer l’invitation</Btn>
      <p className="text-center text-sm text-mute">Lien personnel, valable 14 jours, utilisable une seule fois.</p></div></Sheet>}
    {pw && <PasswordSheet onClose={() => setPw(false)} onDone={() => { setPw(false); setMsg('Mot de passe modifié.'); }} />}
    {del && team && <Sheet onClose={() => setDel(false)} title="Supprimer l’équipe"><div className="space-y-3 pb-3">
      <p>Tous les matchs, tirs, séances et notes de <b>{team.name}</b> seront définitivement supprimés.</p>
      <input className="field" placeholder={`Saisissez « ${team.name} »`} value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Nom de l’équipe" />
      <Btn kind="danger" className="w-full" disabled={confirm !== team.name} onClick={async () => { await api('/api/teams/' + team.id, { method: 'DELETE', body: { confirm } }); setDel(false); reload(); go('/'); }}>Supprimer définitivement</Btn></div></Sheet>}
  </div>;
}
function PasswordSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [error, setError] = useState('');
  return <Sheet onClose={onClose} title="Mot de passe"><form className="space-y-3 pb-3" onSubmit={async (e) => { e.preventDefault(); try { await api('/api/password', { body: { current, next } }); onDone(); } catch (x: any) { setError(x.message); } }}>
    <input className="field" type="password" autoComplete="current-password" placeholder="Mot de passe actuel" required value={current} onChange={(e) => setCurrent(e.target.value)} />
    <input className="field" type="password" autoComplete="new-password" placeholder="Nouveau mot de passe (8 caractères minimum)" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
    {error && <ErrorBox>{error}</ErrorBox>}<Btn type="submit" className="w-full">Enregistrer</Btn></form></Sheet>;
}
