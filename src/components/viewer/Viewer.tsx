"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { CARDS, ENVELOPES, pageSurfaces, type Surface } from "@/lib/templates";
import { ReadingView } from "./ReadingView";
import { LS_CTX_LOST } from "@/lib/config";
import { backgroundCss, backgroundPair } from "@/lib/background";
import type { ViewerCard } from "./types";
import { loadAssets, type LoadedAssets } from "./loadAssets";
import { createAnim } from "./anim";
import { Scene } from "./Scene";
import { useCardMachine } from "./useCardMachine";
import { useMusic } from "./useMusic";
import { Overlay } from "./Overlay";
import { MusicControls } from "./MusicControls";
import { LoadingScreen } from "./LoadingScreen";
import { StaticFallback } from "./StaticFallback";
import { Confetti, type ConfettiHandle } from "@/components/ui/Confetti";
import { Doodles } from "@/components/ui/Doodles";

type Tier = "2048" | "1024";

function probeWebGL(): { ok: boolean; maxTex: number } {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { ok: false, maxTex: 0 };
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { ok: true, maxTex };
  } catch {
    return { ok: false, maxTex: 0 };
  }
}

function chooseTier(maxTex: number): Tier {
  const q = new URLSearchParams(window.location.search).get("q");
  if (q === "1024" || q === "2048") return q;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  if (mem !== undefined && mem <= 4) return "1024";
  if (maxTex < 4096) return "1024";
  try {
    if (localStorage.getItem(LS_CTX_LOST)) return "1024";
  } catch {}
  return "2048";
}

function usePrefersReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setR(m.matches);
    const on = () => setR(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return r;
}

export default function Viewer({ card }: { card: ViewerCard }) {
  const spec = ENVELOPES[card.style];
  const [phase, setPhase] = useState<"probe" | "loading" | "ready" | "nogl" | "error">("probe");
  const [tier, setTier] = useState<Tier>("2048");
  const [progress, setProgress] = useState(0);
  const [assets, setAssets] = useState<LoadedAssets | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const confetti = useRef<ConfettiHandle>(null);
  const anim = useMemo(() => createAnim(), []);
  const music = useMusic(card.audioUrl, card.audioVolume ?? 0.7, card.audioFormat);

  const pages = card.pages ?? 4;
  const [reading, setReading] = useState<Surface | null>(null);
  const machine = useCardMachine({
    anim,
    spec,
    reducedMotion,
    onOpenGesture: music.start,
    onCardOpened: () => confetti.current?.burst({ count: 90 }),
    hasSeal: !!card.seal,
    pages,
    onRead: (face) => setReading(face),
    onStampPeeled: () => confetti.current?.burst({ count: 24, hearts: true, y: window.innerHeight * 0.3, x: window.innerWidth * 0.65 }),
  });

  // apply initial framing once
  useEffect(() => {
    Object.assign(anim, machine.initialFrame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim]);

  // 1) probe WebGL + pick a texture tier
  useEffect(() => {
    const { ok, maxTex } = probeWebGL();
    if (!ok) {
      setPhase("nogl");
      return;
    }
    setTier(card.fixedTier ? "2048" : chooseTier(maxTex));
    setPhase("loading");
  }, [card.fixedTier]);

  // 2) load + decode textures (once a tier is chosen; kept until unmount)
  const canLoad = phase === "loading" || phase === "ready";
  useEffect(() => {
    if (!canLoad) return;
    const ac = new AbortController();
    let local: LoadedAssets | null = null;
    const urls = card.surfaces[tier];
    loadAssets(urls, setProgress, 1 - spec.flapPx.h / spec.liningPx.h, ac.signal, card.seal)
      .then((a) => {
        if (ac.signal.aborted) {
          a.dispose();
          return;
        }
        local = a;
        setAssets(a);
      })
      .catch((e) => {
        if (ac.signal.aborted) return;
        console.error(e);
        setError("We couldn't unfold this one. Check your connection and try again?");
        setPhase("error");
      });
    return () => {
      ac.abort();
      local?.dispose();
    };
  }, [canLoad, tier, card.surfaces, card.seal, spec]);

  const allLoaded = !!assets && music.ready;
  useEffect(() => {
    if (allLoaded && sceneReady) setPhase("ready");
  }, [allLoaded, sceneReady]);

  const onCreated = useCallback(({ gl }: { gl: { domElement: HTMLCanvasElement } }) => {
    gl.domElement.addEventListener(
      "webglcontextlost",
      (e) => {
        e.preventDefault();
        let again = false;
        try {
          again = !!sessionStorage.getItem(LS_CTX_LOST);
          localStorage.setItem(LS_CTX_LOST, "1");
          sessionStorage.setItem(LS_CTX_LOST, "1");
        } catch {}
        const url = new URL(window.location.href);
        if (again || url.searchParams.get("q") === "1024") {
          setPhase("nogl");
          return;
        }
        url.searchParams.set("q", "1024");
        window.location.replace(url.toString());
      },
      { once: true },
    );
  }, []);

  const bg = backgroundCss(card.background);
  const background = backgroundPair(card.background);
  const hasPicture = card.background?.kind === "image";

  if (phase === "nogl" || phase === "error") {
    return <StaticFallback card={card} reason={phase === "error" ? error : null} background={bg} />;
  }

  const loadingProgress = Math.min(0.99, progress * (card.audioUrl ? 0.9 : 1) + (card.audioUrl && music.ready ? 0.1 : 0));

  return (
    <div
      className="fixed inset-0 overflow-hidden select-none"
      style={{ background: bg, touchAction: "none", overscrollBehavior: "none", ["--bg-a" as string]: background[0], ["--bg-b" as string]: background[1] }}
    >
      {!hasPicture && <Doodles opacity={0.35} />}
      {assets && (
        <div className="absolute inset-0" style={{ touchAction: "none" }}>
          <Canvas
            dpr={[1, 2]}
            flat
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            camera={{ fov: 32, near: 0.1, far: 200, position: [0, 0, 22] }}
            onCreated={onCreated}
            style={{ touchAction: "none" }}
          >
            <Scene
              spec={spec}
              assets={assets}
              anim={anim}
              activeRef={machine.activeRef}
              stateRef={machine.stateRef}
              reducedMotion={reducedMotion}
              onTap={machine.onTap}
              onDragStart={machine.onDragStart}
              pull={{ begin: machine.pullBegin, move: machine.pullMove, end: machine.pullEnd }}
              seal={card.seal}
              pages={pages}
              onPinchRead={(face) => machine.onTap("card", face)}
              onReady={() => setSceneReady(true)}
            />
          </Canvas>
        </div>
      )}

      <Confetti ref={confetti} />

      {phase === "ready" && (
        <>
          <Overlay
            state={machine.state}
            done={machine.done}
            stampGone={machine.stampGone}
            onOpen={machine.openEnvelope}
            onTakeOut={machine.takeOutCard}
            onToggleCard={machine.toggleCard}
            onPutBack={machine.putBack}
            onCloseEnvelope={machine.closeEnvelope}
            onPeel={machine.peelStamp}
            hasSeal={!!card.seal}
            pages={pages}
            onRead={() => machine.onTap("card")}
          />
          {reading && assets && (
            <ReadingView
              faces={pageSurfaces(pages)}
              start={reading}
              assets={assets}
              onClose={(face) => {
                setReading(null);
                machine.showFace(face);
              }}
            />
          )}
          {music.enabled && (
            <div className="pointer-events-none absolute right-0 top-0 z-30 p-4" style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}>
              <MusicControls
                playing={music.playing}
                muted={music.muted}
                volume={music.volume}
                needsTap={music.needsTap}
                onToggle={music.toggleMute}
                onVolume={music.setVolume}
              />
            </div>
          )}
        </>
      )}

      <LoadingScreen progress={phase === "ready" ? 1 : loadingProgress} visible={phase !== "ready"} />
      <span className="sr-only" aria-live="polite">
        {phase === "ready" ? `Envelope ready. ${CARDS[spec.card].name}. Current step: ${machine.state.toLowerCase().replace("_", " ")}` : ""}
      </span>
    </div>
  );
}
