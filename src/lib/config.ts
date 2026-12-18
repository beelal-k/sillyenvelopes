/** Stamp peel style. `lift` is the guaranteed fallback; `curl` is the shader peel. */
export type PeelMode = "curl" | "lift";
export const PEEL_MODE: PeelMode = "curl";

/** Base durations in seconds (halved under prefers-reduced-motion). */
export const DURATIONS = {
  autoRotate: 0.6,
  flapOpen: 1.0,
  extract: 1.8,
  cardOpen: 1.0,
  putBack: 1.6,
  closeEnvelope: 1.0,
  stampLift: 0.9,
  stampCurl: 1.2,
  musicFadeIn: 1.5,
};

/** Tap vs drag thresholds (§6.3). */
export const TAP_MAX_MOVE_PX = 6;
export const TAP_MAX_MS = 300;

export const DEFAULT_BG: [string, string] = ["#efe9e1", "#d9d0c4"];
export const DEFAULT_TITLE = "You've got mail ✉️";

/** LocalStorage keys */
export const LS_VOLUME = "se:volume";
export const LS_MUTED = "se:muted";
export const LS_CTX_LOST = "se:ctxlost";
