import { useState } from 'react';
import { api } from '../api';
import { Btn, Card, ErrorBox, Spinner, useLoad } from '../ui';

type Go = (to: string, replace?: boolean) => void;
interface Info { kind: string; inviter: string; team: string | null }

/** Invitation d'un co-coach dans une équipe existante. Un autre entraîneur passe par le lien de parrainage (/invitation/…). */
export default function Invite({ token, go }: { token: string; go: Go }) {
  const { data, error } = useLoad<Info>(() => api('/api/invite/' + token), [token]);
  const me = useLoad(() => api('/api/me'), []);
  const [f, setF] = useState({ name: '', email: '', password: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  if (error) return <main className="mx-auto max-w-sm px-5 py-16 text-center"><div className="display text-4xl text-accent">MANAGy.</div><p className="mt-6 text-lg">{error}</p>
    <p className="mt-2 text-mute">Demandez une nouvelle invitation à la personne qui vous l’a transmise.</p><Btn kind="ghost" className="mt-6" onClick={() => go('/')}>J’ai déjà un compte</Btn></main>;
  if (!data) return <Spinner />;
  const logged = me.data?.user ?? null, set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api(`/api/invite/${token}/activate`, { body: f }); if (r.teamId) localStorage.setItem('managy-team', r.teamId); location.href = '/'; } catch (x: any) { setErr(x.message); setBusy(false); }
  };
  return <main className="mx-auto max-w-md px-5 py-8">
    <div className="display text-3xl text-accent">MANAGy.</div>
    <h1 className="title mt-3 text-4xl">Rejoindre {data.team}</h1>
    <p className="mt-2 text-mute">{data.inviter} vous invite à suivre l’équipe avec lui : mêmes matchs, mêmes analyses, cahier partagé.</p>
    <form className="mt-6 space-y-3" onSubmit={submit}>
      {logged ? <Card><p>Connecté en tant que <b>{logged.name}</b>. L’équipe sera ajoutée à votre compte.</p></Card> : <>
        <label className="block"><span className="eyebrow">Votre prénom et nom</span><input className="field mt-1" required maxLength={80} autoComplete="name" value={f.name} onChange={set('name')} /></label>
        <label className="block"><span className="eyebrow">Adresse e-mail</span><input className="field mt-1" type="email" required autoComplete="username" value={f.email} onChange={set('email')} /></label>
        <label className="block"><span className="eyebrow">Mot de passe (8 caractères minimum)</span><input className="field mt-1" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={set('password')} /></label></>}
      {err && <ErrorBox>{err}</ErrorBox>}
      <Btn type="submit" big className="w-full" disabled={busy}>Rejoindre l’équipe</Btn>
      {!logged && <p className="text-center text-sm text-mute">Déjà membre ? <button type="button" className="underline" onClick={() => go('/')}>Connectez-vous</button>, puis rouvrez ce lien.</p>}
    </form>
  </main>;
}
