// B0 — isolated research prototype, not imported by the game.
// No pose detection, contact gate, score, service, AI or training changes.
// Existing units, existing integrator, existing net and court limits.
import { GRAVITY, NET_X, ROOM_H, ROOM_X_MIN, ROOM_X_MAX, UNITS_PER_M } from './ball-physics.js';

// Candidate constants, NOT measured player thresholds. "drive" is a flat
// ballistic shot, not a spin model. Speeds are longitudinal (not total speed).
export const RETURN_PROFILES = Object.freeze({
  lob: Object.freeze({ targetDepth: 400, minSpeed: 8, maxSpeed: 11, minHeight: 0 }),
  drive: Object.freeze({ targetDepth: 400, minSpeed: 16, maxSpeed: 22, minHeight: 0 }),
  smash: Object.freeze({ targetDepth: 370, minSpeed: 24, maxSpeed: 32, minHeight: 2.2 }),
});

/**
 * Candidate velocity for an already adjudicated human return.
 * `intent` is injected by the synthetic test, NOT inferred from the phone.
 * aim retains the existing absolute court-y convention; power is normalized.
 * Unknown/invalid/impossible input => null, never invent a different shot.
 * The caller alone owns the unchanged historical fallback.
 * No net correction: a shot that hits the net is a real fault.
 */
export function solveHumanReturn(ball, slot, intent, options) {
  if (!options || typeof options !== 'object') return null;
  const { aim, power } = options;
  if (slot !== 0 && slot !== 1) return null;
  if (typeof intent !== 'string' || !Object.hasOwn(RETURN_PROFILES, intent)) return null;
  if (!ball || ![ball.x, ball.y, ball.z, aim, power].every(Number.isFinite)) return null;
  if (aim < -1 || aim > 1 || power < 0 || power > 1) return null;
  if (ball.x < ROOM_X_MIN || ball.x > ROOM_X_MAX || ball.y < 0 || ball.y > ROOM_H || ball.z <= 0) return null;

  const profile = RETURN_PROFILES[intent];
  const dir = slot === 0 ? 1 : -1;
  if (dir * (NET_X - ball.x) <= 0 || ball.z < profile.minHeight * UNITS_PER_M) return null;

  // Aim and depth are intentionally assisted targets in B0. Later, the
  // measured racket motion will drive aim, not merely the phone's tilt.
  const targetX = NET_X + dir * profile.targetDepth;
  const targetY = ROOM_H / 2 + aim * 172;
  const speed = UNITS_PER_M * (profile.minSpeed + power * (profile.maxSpeed - profile.minSpeed));
  const t = dir * (targetX - ball.x) / speed;
  if (!(t > 0) || !Number.isFinite(t)) return null;

  const vx = dir * speed;
  const vy = (targetY - ball.y) / t;
  const vz = (GRAVITY * t * t / 2 - ball.z) / t;
  // Do not turn an impossible smash into an upward lob or silently boost it.
  if (intent === 'smash' && !(vz < 0)) return null;
  return [vx, vy, vz].every(Number.isFinite) ? { vx, vy, vz } : null;
}
