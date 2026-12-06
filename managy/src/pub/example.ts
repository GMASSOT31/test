import { DEFAULT_COEFFICIENTS } from '../../shared/catalog';
import { EXAMPLE_MATCH } from '../../shared/offer';
import { matchStats } from '../../shared/stats';
import type { Outcome, Shot, Side, Zone } from '../../shared/types';
import { xgOf } from '../../shared/xg';

/** Statistiques du match d'exemple, calculées par le vrai moteur de MANAGy. */
export function exampleStats() {
  const mk = (team: Side, list: readonly (readonly [string, string])[]): Shot[] => list.map(([z, o], i) => ({
    id: team + i, team, x: 0.5, y: 0.1, zone: z as Zone, outcome: o as Outcome, origin: null, period: 1, minute: 1, clientTs: i, shootout: false, xg: xgOf(z as Zone, DEFAULT_COEFFICIENTS),
  }));
  return matchStats({ shots: [...mk('us', EXAMPLE_MATCH.us), ...mk('them', EXAMPLE_MATCH.them)], ownGoals: [], territory: [], clock: [] });
}
