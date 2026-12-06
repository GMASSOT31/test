export type Side = 'us' | 'them';
export type Zone = 'close' | 'box_good' | 'box_tight' | 'outside' | 'penalty' | 'unknown';
export type Outcome = 'goal' | 'saved' | 'off' | 'blocked' | 'post' | 'unknown';
export type Origin = 'placed' | 'counter' | 'corner' | 'fk_direct' | 'fk_indirect' | 'penalty' | 'throw' | 'high_recovery';
export type TerritoryState = 'own' | 'opp' | 'pause';
export type MatchKind = 'official' | 'friendly' | 'training';

export interface Shot {
  id: string; team: Side;
  /** x : position latérale (0 = gauche, 1 = droite) ; y : profondeur depuis la ligne de but attaquée (0) jusqu'à l'autre but (1). */
  x: number | null; y: number | null;
  zone: Zone; outcome: Outcome; origin: Origin | null;
  period: number; minute: number | null; clientTs: number;
  shootout: boolean; xg: number | null; modelVersion?: number | null; modelId?: string | null;
}
export interface OwnGoal { id: string; team: Side; period: number; minute: number | null; clientTs: number }
export interface TerritoryEvt { id: string; state: TerritoryState; period: number; clientTs: number }
export interface ClockEvt { id: string; kind: 'period_start' | 'period_end'; period: number; clientTs: number }

export interface XgCoefficients { penalty: number; close: number; box_good: number; box_tight: number; outside: number }
export interface XgModel { id: string; version: number; category: string | null; coefficients: XgCoefficients }

export interface MatchEvents { shots: Shot[]; ownGoals: OwnGoal[]; territory: TerritoryEvt[]; clock: ClockEvt[] }

/** Événement tel qu'il circule entre le téléphone de l'observateur et le serveur. */
export interface SyncEvent {
  id: string; type: 'shot' | 'own_goal' | 'territory' | 'clock';
  deleted?: boolean; updatedAt: number; data: Record<string, unknown>;
}
