// Saisie de l'observateur : tout est d'abord écrit sur le téléphone, puis envoyé quand le réseau le permet.
import { ApiError, api } from '../api';
import { matchStats, minuteAt } from '../../shared/stats';
import type { ClockEvt, MatchEvents, OwnGoal, Shot, SyncEvent, TerritoryEvt, TerritoryState } from '../../shared/types';

export interface ObsInfo {
  match: { id: string; team: string; opponent: string; periods: number; periodMinutes: number; status: string; date: string };
  mission: 'shots' | 'territory' | 'both'; expiresAt: number;
}
export interface Blob { info: ObsInfo; events: Record<string, SyncEvent>; dirty: string[]; flip: boolean; finished: boolean }

// --- Petit stockage clé/valeur : IndexedDB, avec repli sur localStorage ---
let dbp: Promise<IDBDatabase> | null = null;
const idb = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('managy', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
}));
export async function kvGet<T>(key: string): Promise<T | null> {
  try {
    const db = await idb();
    return await new Promise((res, rej) => { const r = db.transaction('kv').objectStore('kv').get(key); r.onsuccess = () => res(r.result ?? null); r.onerror = () => rej(r.error); });
  } catch { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } }
}
export async function kvSet(key: string, value: unknown) {
  try {
    const db = await idb();
    await new Promise<void>((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(value, key); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  } catch { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* stockage indisponible */ } }
}

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12));

export function toEvents(b: Blob): MatchEvents {
  const ev: MatchEvents = { shots: [], ownGoals: [], territory: [], clock: [] };
  for (const e of Object.values(b.events)) {
    if (e.deleted) continue;
    const d = e.data as any;
    if (e.type === 'shot') ev.shots.push({ ...d, id: e.id } as Shot);
    else if (e.type === 'own_goal') ev.ownGoals.push({ ...d, id: e.id } as OwnGoal);
    else if (e.type === 'territory') ev.territory.push({ ...d, id: e.id } as TerritoryEvt);
    else ev.clock.push({ ...d, id: e.id } as ClockEvt);
  }
  for (const k of ['shots', 'ownGoals', 'territory', 'clock'] as const) (ev[k] as { clientTs: number }[]).sort((a, b) => a.clientTs - b.clientTs);
  return ev;
}

export type Phase = 'before' | 'running' | 'break' | 'finished';
export function derive(b: Blob) {
  const ev = toEvents(b), n = b.info.match.periods;
  let period = 0, start: number | null = null, ended = false;
  for (let p = 1; p <= 12; p++) {
    const s = ev.clock.filter((c) => c.period === p && c.kind === 'period_start').map((c) => c.clientTs);
    if (!s.length) break;
    period = p; start = Math.min(...s);
    ended = ev.clock.some((c) => c.period === p && c.kind === 'period_end' && c.clientTs >= start!);
  }
  const done = b.finished || b.info.match.status === 'finished' || (ended && period >= n);
  const phase: Phase = done ? 'finished' : !period ? 'before' : ended ? 'break' : 'running';
  const stats = matchStats(ev, n);
  const terr = phase === 'running' ? ev.territory.filter((t) => t.period === period).pop()?.state ?? null : null;
  // Sens d'attaque : notre équipe attaque vers le haut aux périodes impaires, inversé automatiquement ensuite.
  const livePeriod = phase === 'break' ? period + 1 : Math.max(1, period);
  const usUp = (livePeriod % 2 === 1) !== b.flip;
  return { ev, phase, period, start, stats, terr: terr as TerritoryState | null, usUp, score: [stats.us.goals, stats.them.goals] as const };
}
export const ordinal = (p: number) => (p === 1 ? '1re' : p + 'e');

type Listener = () => void;
export class Engine {
  blob: Blob | null = null; error: string | null = null; gone = false; syncing = false; lastSync = 0; version = 0;
  private listeners = new Set<Listener>(); private timer: any; private poll: any; private writing: Promise<void> = Promise.resolve();
  constructor(public token: string) {}
  private key() { return 'obs:' + this.token; }
  subscribe = (l: Listener) => { this.listeners.add(l); return () => this.listeners.delete(l); };
  snapshot = () => this.version;
  private emit() { this.version++; this.listeners.forEach((l) => l()); }
  private save() { const copy = JSON.parse(JSON.stringify(this.blob)); this.writing = this.writing.then(() => kvSet(this.key(), copy)); }

  async init() {
    const local = await kvGet<Blob>(this.key());
    if (local) { this.blob = local; this.emit(); }
    await this.refresh();
    if (!this.blob && !this.error) this.error = 'Une connexion est nécessaire pour ouvrir le match la première fois.';
    this.emit();
    addEventListener('online', this.wake); document.addEventListener('visibilitychange', this.wake);
    this.poll = setInterval(() => { if (this.blob?.dirty.length) this.flush(); else this.refresh(); }, 20000);
    if (this.blob?.dirty.length) this.flush();
  }
  dispose() { removeEventListener('online', this.wake); document.removeEventListener('visibilitychange', this.wake); clearInterval(this.poll); clearTimeout(this.timer); }
  private wake = () => { if (document.visibilityState === 'visible') this.flush(); };

  /** Récupère l'état du serveur et le fusionne : ce qui n'est pas encore envoyé reste prioritaire. */
  async refresh() {
    try {
      const r = await api<any>('/api/observe/' + this.token);
      const events: Record<string, SyncEvent> = {}, prev = this.blob, dirty = new Set(prev?.dirty ?? []);
      const add = (type: SyncEvent['type'], list: any[]) => { for (const { id, ...data } of list) events[id] = { id, type, updatedAt: 0, data }; };
      add('shot', r.events.shots); add('own_goal', r.events.ownGoals); add('territory', r.events.territory); add('clock', r.events.clock);
      for (const id of dirty) if (prev?.events[id]) events[id] = prev.events[id];
      this.blob = { info: { match: r.match, mission: r.mission, expiresAt: r.expiresAt }, events, dirty: [...dirty], flip: prev?.flip ?? false, finished: (prev?.finished ?? false) || r.match.status === 'finished' };
      this.error = null; this.lastSync = Date.now(); this.save(); this.emit();
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) { this.gone = true; this.error = e.message; this.emit(); }
      // sinon : hors connexion, on continue avec les données du téléphone
    }
  }
  put(type: SyncEvent['type'], data: Record<string, unknown>, id = newId(), deleted = false) {
    if (!this.blob) return id;
    this.blob.events[id] = { id, type, updatedAt: Date.now(), data, ...(deleted ? { deleted: true } : {}) };
    if (!this.blob.dirty.includes(id)) this.blob.dirty.push(id);
    this.save(); this.emit();
    clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 400);
    return id;
  }
  patch(id: string, data: Record<string, unknown>) { const e = this.blob?.events[id]; if (e) this.put(e.type, { ...e.data, ...data }, id); }
  remove(id: string) { const e = this.blob?.events[id]; if (e) this.put(e.type, e.data, id, true); }
  setLocal(p: Partial<Pick<Blob, 'flip' | 'finished'>>) { if (this.blob) { Object.assign(this.blob, p); this.save(); this.emit(); } }

  async flush() {
    const b = this.blob;
    if (!b || !b.dirty.length || this.syncing || this.gone) return;
    this.syncing = true; this.emit();
    try {
      const batch = b.dirty.slice(0, 200).map((id) => b.events[id]).filter(Boolean);
      const sent = new Map(batch.map((e) => [e.id, e.updatedAt]));
      const r = await api<{ acked: string[]; rejected: string[] }>('/api/observe/' + this.token + '/events', { body: { events: batch } });
      const done = new Set([...r.acked, ...r.rejected]);
      // Un événement modifié pendant l'envoi reste en attente : sa nouvelle version partira au prochain passage.
      b.dirty = b.dirty.filter((id) => !(done.has(id) && b.events[id]?.updatedAt === sent.get(id)));
      for (const id of r.rejected) delete b.events[id];
      this.lastSync = Date.now(); this.save();
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) { this.gone = true; this.error = e.message; }
    } finally {
      this.syncing = false; this.emit();
      if (this.blob?.dirty.length && navigator.onLine !== false && !this.gone) { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 5000); }
    }
  }
}
export { minuteAt };
