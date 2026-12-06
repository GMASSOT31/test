import { useEffect, useState } from 'react';
import { OFFER, SHARE_MESSAGE, priceLabel } from '../../shared/offer';
import { api, share } from '../api';
import { Btn, Card, Chip, ErrorBox, Sheet, Toggle, cx, useLoad } from '../ui';
import type { Access, Go, Team } from './shared';

const day = (ts: number | null) => (ts ? new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/** Compteur discret de l'expérimentation. */
export function TrialBanner({ access }: { access: Access }) {
  if (access.state !== 'trial') return null;
  return <div className="flex items-center gap-3 rounded-2xl border border-line bg-card2 px-4 py-2.5" data-testid="trial-counter">
    <span className="min-w-0 flex-1 text-sm">Votre expérimentation : <b>{access.trialCount} match{access.trialCount > 1 ? 's' : ''} sur {access.trialMax}</b></span>
    <span className="flex gap-1" aria-hidden>{Array.from({ length: access.trialMax }, (_, i) => <i key={i} className={cx('h-2.5 w-2.5 rounded-full', i < access.trialCount ? 'bg-accent' : 'bg-line')} />)}</span>
  </div>;
}

/** Messages liés au parrainage : reconduction obtenue, échéance proche. */
export function Notices({ access, reload }: { access: Access; reload: () => void }) {
  if (access.renewed) return <Card glow><p className="font-bold text-accent">Bonne nouvelle !</p><p className="mt-1">Votre parrain a reconduit votre invitation. Une nouvelle année MANAGy vous est offerte{access.endsAt ? `, jusqu’au ${day(access.endsAt)}` : ''}.</p>
    <Btn kind="soft" className="mt-3 w-full" onClick={async () => { await api('/api/membership/seen', { method: 'POST' }); reload(); }}>Merci</Btn></Card>;
  if (access.state === 'active' && access.expiresSoon) return <Card><p className="font-bold">Votre accès arrive à échéance le {day(access.endsAt)}.</p>
    <p className="mt-1 text-sm text-mute">{access.sponsored ? 'Votre parrain peut reconduire votre parrainage : une nouvelle année vous serait alors offerte. ' : ''}Rien ne sera prélevé automatiquement. Sans reconduction, vos données resteront consultables et exportables.</p></Card>;
  return null;
}

interface Review { matches: number; shots: number; trainings: number; trends: string[]; axes: string[] }
/** Fin de l'expérimentation, arrêt ou échéance : bilan réel et choix explicites. Jamais de paiement ici. */
export function MembershipGate({ access, reload }: { access: Access; reload: () => void }) {
  const { data } = useLoad(() => api<Review>('/api/membership/review'), [access.state]);
  const [error, setError] = useState(''), [ref, setRef] = useState(false), [link, setLink] = useState(''), [sure, setSure] = useState(false);
  if (!['trial_done', 'stopped', 'expired'].includes(access.state)) return null;
  const act = async (path: string, body?: unknown) => { setError(''); try { await api(path, { method: 'POST', body }); reload(); } catch (e: any) { setError(e.message); } };
  const canConfirm = access.sponsored && access.state !== 'expired';
  return <Card glow className="space-y-4" >
    <div data-testid="gate">
      <div className="eyebrow text-accent">{access.state === 'expired' ? 'Adhésion arrivée à échéance' : access.state === 'stopped' ? 'Expérimentation arrêtée' : `Vos ${OFFER.trialMatches} matchs sont analysés`}</div>
      <h2 className="title mt-2 text-3xl">{access.state === 'expired' ? `Votre accès a pris fin le ${day(access.endsAt)}.`
        : canConfirm ? 'Vous avez expérimenté la boucle XP. Poursuivez maintenant votre progression.' : 'Souhaitez-vous poursuivre votre progression avec MANAGy ?'}</h2>
    </div>
    {data && data.matches > 0 && <div data-testid="review">
      <div className="flex gap-2">{[[data.matches, 'Matchs analysés'], [data.shots, 'Tirs relevés'], [data.trainings, 'Séances notées']].map(([v, l]) => <div key={l} className="flex-1 rounded-xl bg-card2 px-1 py-3 text-center"><div className="display text-3xl text-accent">{v}</div><div className="eyebrow mt-1 leading-tight">{l}</div></div>)}</div>
      {data.trends.length > 0 && <div className="mt-3"><div className="eyebrow">Tendances relevées</div><ul className="mt-1 space-y-1">{data.trends.map((t) => <li key={t} className="flex gap-2"><span className="text-accent">▸</span>{t}</li>)}</ul></div>}
      {data.axes.length > 0 && <p className="mt-2 text-sm text-mute">Axes de réflexion identifiés : {data.axes.join(', ')}.</p>}
      <p className="mt-2 text-xs text-mute">Bilan établi uniquement à partir de vos relevés. Ce sont des pistes, pas des conclusions.</p>
    </div>}
    {error && <ErrorBox>{error}</ErrorBox>}
    {canConfirm ? <>
      <p className="text-lg">Grâce à votre parrainage{access.sponsor && access.sponsor !== 'votre parrain' ? ` (${access.sponsor})` : ''}, votre année MANAGy vous est offerte. <span className="text-mute">Au lieu de {priceLabel}. Aucune carte bancaire, aucun prélèvement.</span></p>
      <Btn big className="w-full" onClick={() => act('/api/membership/confirm')}>Confirmer mon adhésion gratuite</Btn>
    </> : <>
      <div className="rounded-2xl bg-card2 p-4 text-center"><div className="eyebrow">Adhésion annuelle</div><div className="display mt-1 text-5xl">{priceLabel}</div></div>
      {access.state === 'expired' && access.sponsored && <p className="text-sm text-mute">Votre parrain peut encore reconduire votre parrainage : votre accès serait alors rétabli pour une année, sans frais.</p>}
      {access.requested ? <p className="rounded-xl border border-accent p-3" role="status">Votre demande d’adhésion est enregistrée. Vous serez recontacté pour la finaliser. Rien n’est prélevé.</p>
        : <Btn big className="w-full" onClick={() => act('/api/membership/request')}>Demander mon adhésion annuelle</Btn>}
      {!access.requested && <p className="text-center text-xs text-mute">Aucun paiement en ligne : votre demande est transmise à MANAGy, qui vous recontacte.</p>}
      {!ref ? <Btn kind="ghost" className="w-full" onClick={() => setRef(true)}>J’ai une invitation d’un adhérent</Btn>
        : <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); act('/api/membership/referral', { link }); }}>
          <input className="field" placeholder="Collez ici le lien d’invitation reçu" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Lien d’invitation" /><Btn type="submit" className="w-full" disabled={!link.trim()}>Valider mon parrainage</Btn></form>}
    </>}
    {access.state === 'trial_done' && (sure ? <div className="flex gap-2"><Btn kind="danger" className="flex-1" onClick={() => act('/api/membership/stop')}>Oui, arrêter</Btn><Btn kind="ghost" onClick={() => setSure(false)}>Annuler</Btn></div>
      : <button className="w-full py-2 text-sm text-mute underline" onClick={() => setSure(true)}>Arrêter mon expérimentation</button>)}
    <p className="text-xs text-mute">Dans tous les cas, vos matchs et vos analyses restent consultables, et exportables depuis vos réglages.</p>
  </Card>;
}

/** Accueil après l'inscription : court, et on entre dans l'application. */
export function Welcome({ team, onCreate, go }: { team: Team; onCreate: () => void; go: Go }) {
  const [example, setExample] = useState<string | null>(null);
  useEffect(() => { setExample(localStorage.getItem('managy-welcome')); }, []);
  if (!example) return null;
  const close = () => { localStorage.removeItem('managy-welcome'); setExample(null); };
  return <Sheet onClose={close} title="Bienvenue dans MANAGy.">
    <div className="space-y-4 pb-3" data-testid="welcome">
      <p className="text-lg">Votre premier match est prêt à être analysé.</p>
      <ol className="space-y-2 text-mute"><li><b className="text-ink">1.</b> Créez votre match et envoyez un lien à un parent, ou saisissez vous-même.</li><li><b className="text-ink">2.</b> À chaque tir : un toucher sur le terrain, puis le résultat.</li><li><b className="text-ink">3.</b> Au coup de sifflet final, votre analyse est prête.</li></ol>
      <Btn big className="w-full" onClick={() => { close(); onCreate(); }}>Créer mon premier match</Btn>
      <Btn kind="ghost" className="w-full" onClick={() => { close(); go('/matchs/' + example); }}>Voir d’abord un match d’exemple</Btn>
      <p className="text-center text-sm text-mute">{team.name} · {OFFER.trialMatches} matchs d’essai, sans carte bancaire.</p>
    </div>
  </Sheet>;
}

interface Refs { canSponsor: boolean; path: string | null; shareName: boolean; filleuls: { id: string; firstName: string; joinedAt: number; endsAt: number | null; status: string; renewable: boolean }[] }
const F_STATUS: Record<string, string> = { trial: 'En expérimentation', active: 'Adhérent', expired: 'Échu', stopped: 'A arrêté' };
/** Réglages : inviter un entraîneur et suivre ses filleuls. Aucune donnée sportive des filleuls n'est visible ici. */
export function Referrals({ access }: { access: Access }) {
  const { data, reload } = useLoad(() => api<Refs>('/api/referrals'), []);
  const [open, setOpen] = useState(false), [text, setText] = useState(SHARE_MESSAGE), [msg, setMsg] = useState(''), [error, setError] = useState('');
  if (!data) return null;
  const url = data.path ? location.origin + data.path : '', full = `${text} ${url}`;
  const sent = (how: string) => { api('/api/track', { body: { name: 'invitation_shared', variant: 'sponsored', detail: how } }).catch(() => {}); };
  const due = data.filleuls.filter((f) => f.renewable);
  return <section><div className="eyebrow mb-2">Parrainage</div>
    <Card className="space-y-3">
      {data.canSponsor ? <>
        <Btn big className="w-full" onClick={() => setOpen(true)}>Inviter un entraîneur</Btn>
        <p className="text-sm text-mute">Votre lien personnel offre à un entraîneur {OFFER.trialMatches} matchs d’essai, puis une année d’adhésion s’il souhaite continuer. Ni commission ni rémunération : vous recommandez un outil que vous trouvez utile.</p>
      </> : <p className="text-mute">{access.state === 'trial' || access.state === 'trial_done' ? 'Vous pourrez inviter d’autres entraîneurs une fois votre adhésion confirmée.' : 'Le parrainage est réservé aux adhérents dont l’adhésion est en cours.'}</p>}
      {msg && <p role="status" className="rounded-xl bg-card2 p-3 text-sm">{msg}</p>}{error && <ErrorBox>{error}</ErrorBox>}
      {data.canSponsor && <div data-testid="filleuls">
        <div className="flex items-center justify-between"><span className="eyebrow">Mes filleuls</span><span className="text-sm text-mute">{data.filleuls.length} inscrit(s) · {data.filleuls.filter((f) => f.status === 'active').length} adhérent(s)</span></div>
        {due.length > 0 && <p className="mt-2 rounded-xl border border-warn p-3 text-sm">{due.length === 1 ? `Le parrainage de ${due[0].firstName} arrive à échéance` : `${due.length} parrainages arrivent à échéance`} : vous pouvez le reconduire pour une nouvelle année offerte.</p>}
        {!data.filleuls.length ? <p className="mt-2 text-sm text-mute">Aucun filleul pour le moment.</p> : data.filleuls.map((f) => <div key={f.id} className="flex items-center gap-2 border-t border-line py-2.5 first:border-0">
          <div className="min-w-0 flex-1"><div className="font-semibold">{f.firstName}</div><div className="text-sm text-mute">Inscrit le {day(f.joinedAt)}{f.endsAt ? ` · ${f.status === 'expired' ? 'échu le' : 'jusqu’au'} ${day(f.endsAt)}` : ''}</div></div>
          {f.renewable ? <Btn onClick={async () => { setError(''); try { await api(`/api/sponsorships/${f.id}/renew`, { method: 'POST' }); setMsg(`Parrainage de ${f.firstName} reconduit pour un an.`); reload(); } catch (e: any) { setError(e.message); } }}>Reconduire son parrainage</Btn>
            : <Chip tone={f.status === 'active' ? 'accent' : 'mute'}>{F_STATUS[f.status]}</Chip>}
        </div>)}
      </div>}
    </Card>
    {open && <Sheet onClose={() => setOpen(false)} title="Inviter un entraîneur"><div className="space-y-3 pb-3">
      <label className="block"><span className="eyebrow">Votre message (modifiable)</span><textarea className="field mt-1" rows={5} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <input readOnly className="field text-sm" value={url} aria-label="Lien personnel d’invitation" onFocus={(e) => e.target.select()} />
      <div className="grid grid-cols-2 gap-2">
        <a className="flex min-h-12 items-center justify-center rounded-xl bg-accent font-bold text-onaccent" href={`https://wa.me/?text=${encodeURIComponent(full)}`} target="_blank" rel="noreferrer" onClick={() => sent('whatsapp')}>WhatsApp</a>
        <a className="flex min-h-12 items-center justify-center rounded-xl bg-card2 font-bold" href={`sms:?&body=${encodeURIComponent(full)}`} onClick={() => sent('sms')}>SMS</a>
        <Btn kind="soft" onClick={async () => { try { await navigator.clipboard.writeText(full); setMsg('Invitation copiée.'); sent('copy'); } catch { setMsg('Copiez le lien affiché ci-dessus.'); } }}>Copier</Btn>
        <Btn kind="soft" onClick={async () => { const r = await share('MANAGy', text, url); sent('native'); if (r === 'copied') setMsg('Invitation copiée.'); }}>Partager…</Btn>
      </div>
      <Toggle on={data.shareName} label="Afficher mon prénom dans l’invitation" hint="« Thomas vous invite à rejoindre MANAGy. » Sinon : « Un adhérent vous invite. »" onChange={async (v) => { await api('/api/me', { method: 'PATCH', body: { shareName: v } }); reload(); }} />
      <p className="text-xs text-mute">Vous ne verrez de vos filleuls que leur prénom, leurs dates et le statut de leur parrainage : jamais leurs matchs ni leurs analyses.</p>
    </div></Sheet>}
  </section>;
}
