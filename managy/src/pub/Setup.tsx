import { useEffect, useState } from 'react';
import { api } from '../api';
import { Btn, ErrorBox } from '../ui';

export default function Setup({ go }: { go: (to: string, replace?: boolean) => void }) {
  const [f, setF] = useState({ code: '', name: '', email: '', password: '' }), [error, setError] = useState('');
  useEffect(() => { api('/api/setup/status').then((r) => { if (r.installed) go('/', true); }).catch(() => {}); }, []); // eslint-disable-line
  const field = (k: keyof typeof f, label: string, type = 'text', auto = 'off') => <label className="block"><span className="eyebrow">{label}</span>
    <input className="field mt-1" type={type} autoComplete={auto} required value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return <main className="mx-auto max-w-sm px-5 py-10">
    <div className="display text-3xl text-accent">MANAGy</div><h1 className="mt-2 text-xl font-bold">Installation</h1>
    <p className="mt-1 text-mute">Création du compte super-administrateur. Le code d’installation est celui défini sur le serveur.</p>
    <form className="mt-6 space-y-3" onSubmit={async (e) => { e.preventDefault(); setError(''); try { await api('/api/setup', { body: f }); go('/admin', true); } catch (x: any) { setError(x.message); } }}>
      {field('code', 'Code d’installation', 'password')}{field('name', 'Votre nom', 'text', 'name')}{field('email', 'Adresse e-mail', 'email', 'username')}{field('password', 'Mot de passe (8 caractères minimum)', 'password', 'new-password')}
      {error && <ErrorBox>{error}</ErrorBox>}<Btn type="submit" big className="w-full">Installer MANAGy</Btn>
    </form>
  </main>;
}
