// Moteur statistique xG — modèle V1 simplifié et paramétrable.
// Les coefficients sont des estimations de départ, pas un référentiel validé scientifiquement.
import type { Origin, XgCoefficients, Zone } from './types';

/** Proportions du terrain dessiné (référence 105 × 68 m). Ce que l'observateur voit est ce qui est classé. */
export const PITCH = {
  boxDepth: 16.5 / 105, boxHalfWidth: 20.16 / 68,
  goalAreaDepth: 5.5 / 105, goalAreaHalfWidth: 9.16 / 68,
  closeDepth: 8.5 / 105, closeHalfWidth: 9.16 / 68,
  goodAngleHalfWidth: 10 / 68, penaltySpot: 11 / 105, goalHalfWidth: 3.66 / 68,
};

/** Zone d'un tir d'après ses coordonnées (x latéral, y profondeur depuis le but attaqué). */
export function zoneFromPoint(x: number | null, y: number | null, origin?: Origin | null): Zone {
  if (origin === 'penalty') return 'penalty';
  if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return 'unknown';
  const lat = Math.abs(x - 0.5);
  if (y <= PITCH.closeDepth && lat <= PITCH.closeHalfWidth) return 'close';
  if (y <= PITCH.boxDepth && lat <= PITCH.boxHalfWidth) return lat <= PITCH.goodAngleHalfWidth ? 'box_good' : 'box_tight';
  return 'outside';
}

/** Probabilité estimée de but. `null` quand la position est inconnue : on ne remplace jamais une donnée absente. */
export function xgOf(zone: Zone, c: XgCoefficients): number | null {
  if (zone === 'unknown') return null;
  const v = c[zone];
  return typeof v === 'number' && v >= 0 && v <= 1 ? v : null;
}

export function validCoefficients(c: any): c is XgCoefficients {
  return !!c && ['penalty', 'close', 'box_good', 'box_tight', 'outside'].every((k) => typeof c[k] === 'number' && c[k] >= 0 && c[k] <= 1);
}
