"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import type { EnvelopeSpec } from "@/lib/templates";
import { DURATIONS, PEEL_MODE } from "@/lib/config";
import { type Active, type Anim, nearestEquivalent } from "./anim";
import { pocketMetrics, type HitTarget } from "./Scene";

export type CardState = "SEALED" | "OPENING" | "FLAP_OPEN" | "EXTRACTING" | "CARD_CLOSED" | "CARD_OPEN" | "PUTTING_BACK" | "CLOSING";

export type HintKind = "open" | "takeOut" | "openCard" | "rotate";

interface Options {
  anim: Anim;
  spec: EnvelopeSpec;
  reducedMotion: boolean;
  onOpenGesture?: () => void;
  onCardOpened?: () => void;
  onStampPeeled?: () => void;
}

const SEALED_TILT = { yaw: -0.35, pitch: -0.12 };

export function useCardMachine({ anim, spec, reducedMotion, onOpenGesture, onCardOpened, onStampPeeled }: Options) {
  const [state, setStateRaw] = useState<CardState>("SEALED");
  const stateRef = useRef<CardState>("SEALED");
  const activeRef = useRef<Active | null>("envelope");
  const busyRef = useRef(false);
  const [done, setDone] = useState<Record<HintKind, boolean>>({ open: false, takeOut: false, openCard: false, rotate: false });
  const [stampGone, setStampGone] = useState(false);

  const pm = useMemo(() => pocketMetrics(spec), [spec]);
  const D = useCallback((s: number) => (reducedMotion ? s / 2 : s), [reducedMotion]);

  const setState = useCallback((s: CardState) => {
    stateRef.current = s;
    setStateRaw(s);
    activeRef.current =
      s === "SEALED" || s === "FLAP_OPEN" ? "envelope" : s === "CARD_CLOSED" || s === "CARD_OPEN" ? "card" : null;
  }, []);

  const markDone = useCallback((k: HintKind) => setDone((d) => (d[k] ? d : { ...d, [k]: true })), []);

  // ---- framing presets ------------------------------------------------------
  const frames = useMemo(() => {
    const W = spec.width;
    const H = spec.height;
    const c = pm.card;
    return {
      sealed: { frameW: W * 1.14, frameH: H * 1.62, frameY: 0 },
      open: { frameW: W * 1.16, frameH: (H + pm.tipH) * 1.3, frameY: pm.tipH / 2 },
      cardClosed: { frameW: c.width * 1.42, frameH: c.height * 1.5, frameY: 0.2 },
      cardOpen: { frameW: c.width * 2 * 1.14, frameH: c.height * 1.5, frameY: 0.2 },
    };
  }, [spec, pm]);

  const begin = () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    return true;
  };
  const end = (s: CardState) => {
    busyRef.current = false;
    setState(s);
  };

  /** rotate the envelope so its back faces the camera (shortest path) */
  const toBack = (tl: gsap.core.Timeline, at: number | string = 0) => {
    const yaw = nearestEquivalent(anim.envYaw, Math.PI);
    if (reducedMotion) {
      tl.set(anim, { envYaw: yaw, envYawT: yaw, envPitch: 0, envPitchT: 0 }, at);
    } else {
      tl.to(anim, { envYaw: yaw, envYawT: yaw, envPitch: 0, envPitchT: 0, duration: D(DURATIONS.autoRotate), ease: "power2.inOut" }, at);
    }
  };

  // ---- transitions ---------------------------------------------------------
  const openEnvelope = useCallback(() => {
    if (stateRef.current !== "SEALED" || !begin()) return;
    setState("OPENING");
    markDone("open");
    onOpenGesture?.();
    const tl = gsap.timeline({ onComplete: () => end("FLAP_OPEN") });
    tl.to(anim, { squish: 1, duration: 0.08, ease: "power1.out" }, 0).to(anim, { squish: 0, duration: 0.5, ease: "elastic.out(1, 0.4)" }, 0.08);
    toBack(tl, 0.05);
    tl.to(anim, { bob: 0, duration: D(0.6) }, 0);
    tl.to(anim, { flap: 1, duration: D(DURATIONS.flapOpen), ease: "back.out(1.15)" }, reducedMotion ? 0.05 : ">-0.1");
    tl.to(anim, { ...frames.open, duration: D(1.2), ease: "power2.inOut" }, 0.2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, frames, D, reducedMotion, onOpenGesture]);

  const takeOutCard = useCallback(() => {
    if (stateRef.current !== "FLAP_OPEN" || !begin()) return;
    setState("EXTRACTING");
    markDone("takeOut");
    anim.cardYaw = anim.cardYawT = 0;
    anim.cardPitch = anim.cardPitchT = 0;
    const tl = gsap.timeline({ onComplete: () => end("CARD_CLOSED") });
    toBack(tl, 0);
    const t0 = reducedMotion ? 0 : D(0.3);
    tl.to(anim, { slide: 1, duration: D(DURATIONS.extract * 0.5), ease: "power2.inOut" }, t0);
    tl.to(anim, { lift: 1, duration: D(DURATIONS.extract * 0.55), ease: "power1.inOut" }, `>-${D(0.1)}`);
    tl.to(anim, { away: 1, duration: D(DURATIONS.extract * 0.6), ease: "power2.inOut" }, "<");
    tl.to(anim, { ...frames.cardClosed, duration: D(DURATIONS.extract * 0.7), ease: "power2.inOut" }, t0 + D(0.4));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, frames, D, reducedMotion]);

  const toggleCard = useCallback(() => {
    const s = stateRef.current;
    if ((s !== "CARD_CLOSED" && s !== "CARD_OPEN") || !begin()) return;
    const opening = s === "CARD_CLOSED";
    if (opening) markDone("openCard");
    activeRef.current = null;
    const tl = gsap.timeline({ onComplete: () => end(opening ? "CARD_OPEN" : "CARD_CLOSED") });
    // face the card forward first so the spread reads correctly
    const yaw = nearestEquivalent(anim.cardYaw, 0);
    tl.to(anim, { cardYaw: yaw, cardYawT: yaw, cardPitch: 0, cardPitchT: 0, duration: D(0.35), ease: "power2.out" }, 0);
    tl.to(anim, { cardOpen: opening ? 1 : 0, duration: D(DURATIONS.cardOpen), ease: opening ? "back.out(1.1)" : "power2.inOut" }, D(0.1));
    tl.to(anim, { ...(opening ? frames.cardOpen : frames.cardClosed), duration: D(DURATIONS.cardOpen), ease: "power2.inOut" }, 0);
    if (opening) tl.call(() => onCardOpened?.(), undefined, D(0.55));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, frames, D, onCardOpened]);

  const putBack = useCallback(() => {
    const s = stateRef.current;
    if ((s !== "CARD_CLOSED" && s !== "CARD_OPEN") || !begin()) return;
    setState("PUTTING_BACK");
    const tl = gsap.timeline({ onComplete: () => end("FLAP_OPEN") });
    const yaw = nearestEquivalent(anim.cardYaw, 0);
    tl.to(anim, { cardYaw: yaw, cardYawT: yaw, cardPitch: 0, cardPitchT: 0, duration: D(0.4), ease: "power2.inOut" }, 0);
    if (anim.cardOpen > 0) tl.to(anim, { cardOpen: 0, duration: D(0.6), ease: "power2.inOut" }, 0);
    tl.call(() => {
      anim.cardYaw = anim.cardYawT = 0;
    });
    tl.to(anim, { lift: 0, duration: D(0.8), ease: "power1.inOut" }, ">");
    tl.to(anim, { away: 0, duration: D(0.85), ease: "power2.inOut" }, "<");
    tl.to(anim, { ...frames.open, duration: D(1.2), ease: "power2.inOut" }, "<");
    tl.to(anim, { slide: 0, duration: D(0.8), ease: "power2.inOut" }, ">-0.1");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, frames, D]);

  const closeEnvelope = useCallback(() => {
    if (stateRef.current !== "FLAP_OPEN" || !begin()) return;
    setState("CLOSING");
    const tl = gsap.timeline({ onComplete: () => end("SEALED") });
    toBack(tl, 0);
    tl.to(anim, { flap: 0, duration: D(DURATIONS.closeEnvelope), ease: "power2.inOut" }, reducedMotion ? 0 : D(0.25));
    tl.to(anim, { ...frames.sealed, duration: D(1.0), ease: "power2.inOut" }, "<");
    // flip it back over to the address side, with a little flourish
    const yaw = nearestEquivalent(anim.envYaw + Math.PI, SEALED_TILT.yaw);
    if (reducedMotion) tl.set(anim, { envYaw: yaw, envYawT: yaw, envPitch: SEALED_TILT.pitch, envPitchT: SEALED_TILT.pitch });
    else tl.to(anim, { envYaw: yaw, envYawT: yaw, envPitch: SEALED_TILT.pitch, envPitchT: SEALED_TILT.pitch, duration: D(0.8), ease: "back.inOut(1.2)" }, ">-0.1");
    tl.to(anim, { bob: 1, duration: D(0.8) }, "<");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, frames, D, reducedMotion]);

  const frontVisible = () => Math.cos(anim.envYaw) * Math.cos(anim.envPitch) > 0.15;

  const peelStamp = useCallback(() => {
    const s = stateRef.current;
    if (anim.stampGone || (s !== "SEALED" && s !== "FLAP_OPEN") || !frontVisible() || !begin()) return;
    const tl = gsap.timeline({
      onComplete: () => {
        anim.stampGone = true;
        setStampGone(true);
        busyRef.current = false;
        onStampPeeled?.();
      },
    });
    if (PEEL_MODE === "curl") {
      tl.to(anim, { stampCurl: 1, duration: D(DURATIONS.stampCurl), ease: "power2.inOut" });
      tl.to(anim, { stampLift: 1, duration: D(0.8), ease: "power1.in" }, ">-0.15");
    } else {
      tl.to(anim, { stampLift: 1, duration: D(DURATIONS.stampLift), ease: "power1.inOut" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, D]);

  const boop = () => {
    gsap.to(anim, { squish: 1, duration: 0.07, ease: "power1.out", onComplete: () => void gsap.to(anim, { squish: 0, duration: 0.5, ease: "elastic.out(1, 0.35)" }) });
  };

  const onTap = useCallback(
    (target: HitTarget | null) => {
      if (busyRef.current || !target) return;
      const s = stateRef.current;
      if (target === "stamp" && !anim.stampGone && (s === "SEALED" || s === "FLAP_OPEN")) {
        peelStamp();
        return;
      }
      if (s === "SEALED") openEnvelope(); // the pocketed card sits inside the envelope, so any hit opens
      else if (s === "FLAP_OPEN" && (target === "card" || target === "envelope")) takeOutCard();
      else if ((s === "CARD_CLOSED" || s === "CARD_OPEN") && target === "card") toggleCard();
      else if (target === "envelope") boop();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [anim, peelStamp, openEnvelope, takeOutCard, toggleCard],
  );

  const onDragStart = useCallback(() => markDone("rotate"), [markDone]);

  return {
    state,
    stateRef,
    activeRef,
    done,
    stampGone,
    onTap,
    onDragStart,
    openEnvelope,
    takeOutCard,
    toggleCard,
    putBack,
    closeEnvelope,
    peelStamp,
    initialFrame: frames.sealed,
  };
}
