// B0.1: isolated A/B candidate for the lob/cup shot only.
// The original B0 remains intact. No game code imports this module.
// Not a camera correction, a spin model, nor a measured human calibration.
import { GRAVITY, NET_X, ROOM_H, UNITS_PER_M } from './ball-physics.js';
import { solveHumanReturn } from './return-law.js';

// Prototype product choices: a weaker scoop lands shorter rather than being
// sent so high that a lower horizontal speed still reaches the deep target.
// A strong scoop is higher AND deeper; a high incoming ball must still rise.
export const LOB_CANDIDATE = Object.freeze({
  lowApexM: 3.2, highApexM: 3.9, minRiseM: .65,
  lowDepthM: 6.25, highDepthM: 10, maxLongitudinalMps: 15,
});

export function solveHumanReturnCandidate(ball, slot, intent, options) {
  // For every other profile, preserve the original solver bit for bit.
  const legacy = solveHumanReturn(ball, slot, intent, options);
  if (intent !== 'lob' || legacy === null) return legacy;

  const { aim, power } = options, p = LOB_CANDIDATE, U = UNITS_PER_M;
  const dir = slot === 0 ? 1 : -1;
  const apex = Math.max(ball.z + p.minRiseM * U,
    (p.lowApexM + (p.highApexM - p.lowApexM) * power) * U);
  const vz = Math.sqrt(2 * GRAVITY * (apex - ball.z));
  const t = (vz + Math.sqrt(vz * vz + 2 * GRAVITY * ball.z)) / GRAVITY;
  const depth = (p.lowDepthM + (p.highDepthM - p.lowDepthM) * power) * U;
  const targetX = NET_X + dir * depth, targetY = ROOM_H / 2 + aim * 172;
  // A bounded longitudinal speed can intentionally fall short of the chosen
  // target; the real referee decides net/ground/out. No forced net clearance.
  const vx = dir * Math.min(p.maxLongitudinalMps * U, dir * (targetX - ball.x) / t);
  const vy = (targetY - ball.y) / t;
  return [vx, vy, vz].every(Number.isFinite) && dir * vx > 0 ? { vx, vy, vz } : null;
}
