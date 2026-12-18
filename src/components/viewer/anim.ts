/**
 * All animated state lives in one mutable object. GSAP tweens these scalars,
 * drag controls write the rotation targets, and useFrame turns them into
 * transforms. This keeps every transition trivially reversible.
 */
export interface Anim {
  // envelope rotation (radians); *T = drag target, current is smoothed toward it
  envYaw: number;
  envPitch: number;
  envYawT: number;
  envPitchT: number;
  // card rotation while on stage
  cardYaw: number;
  cardPitch: number;
  cardYawT: number;
  cardPitchT: number;
  /** 0 closed → 1 open */
  flap: number;
  /** card sliding out of the pocket 0 → 1 */
  slide: number;
  /** card flying from pocket to centre stage 0 → 1 */
  lift: number;
  /** envelope moving back/down and shrinking 0 → 1 */
  away: number;
  /** card cover 0 closed → 1 open */
  cardOpen: number;
  /** idle bob amplitude 0..1 */
  bob: number;
  /** a little "wiggle" impulse on the card in the pocket (0..1 decays) */
  peek: number;
  /** squash on tap */
  squish: number;
  // stamp
  stampCurl: number;
  stampLift: number;
  stampGone: boolean;
  // wax seal
  /** 0 whole → 1 broken in two */
  sealCrack: number;
  /** 0..1 tension while it's being pulled (wobble) */
  sealStrain: number;
  /** 0..1 life of the flying wax crumbs */
  sealCrumbs: number;
  /** framing (world units the camera must fit) */
  frameW: number;
  frameH: number;
  frameY: number;
}

export function createAnim(): Anim {
  return {
    envYaw: -0.35,
    envPitch: -0.12,
    envYawT: -0.35,
    envPitchT: -0.12,
    cardYaw: 0,
    cardPitch: 0,
    cardYawT: 0,
    cardPitchT: 0,
    flap: 0,
    slide: 0,
    lift: 0,
    away: 0,
    cardOpen: 0,
    bob: 1,
    peek: 0,
    squish: 0,
    stampCurl: 0,
    stampLift: 0,
    stampGone: false,
    sealCrack: 0,
    sealStrain: 0,
    sealCrumbs: 0,
    frameW: 9,
    frameH: 8,
    frameY: 0,
  };
}

export type Active = "envelope" | "card";

/** Wrap an angle to (-π, π]. */
export function wrapPi(a: number) {
  a = ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a;
}

/** Nearest angle ≡ target (mod 2π) to `from`. */
export function nearestEquivalent(from: number, target: number) {
  return from + wrapPi(target - from);
}
