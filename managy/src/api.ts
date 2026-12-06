export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'), credentials: 'same-origin',
      headers: opts.method || opts.body ? { 'content-type': 'application/json' } : undefined,
      body: opts.method || opts.body ? JSON.stringify(opts.body ?? {}) : undefined,
    });
  } catch { throw new ApiError(0, 'Connexion impossible. Vérifiez votre réseau.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as any).error ?? 'Une erreur est survenue.');
  return data as T;
}
/** Partage natif du téléphone ; copie du lien en secours. Renvoie ce qui s'est passé. */
export async function share(title: string, text: string, url: string): Promise<'shared' | 'copied' | 'manual'> {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return 'shared'; } catch (e: any) { if (e?.name === 'AbortError') return 'shared'; }
  }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); return 'copied'; } catch { return 'manual'; }
}
export const dateFr = (iso: string, long = false) =>
  new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('fr-FR', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
