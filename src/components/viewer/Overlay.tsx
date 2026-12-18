"use client";

import { useEffect, useState } from "react";
import type { CardState, HintKind } from "./useCardMachine";

interface Props {
  state: CardState;
  done: Record<HintKind, boolean>;
  stampGone: boolean;
  onOpen: () => void;
  onTakeOut: () => void;
  onToggleCard: () => void;
  onPutBack: () => void;
  onCloseEnvelope: () => void;
  onPeel: () => void;
  hasSeal?: boolean;
  /** 2 = flat card (flips), 4 = folded */
  pages?: 2 | 4;
  /** open the facing page in reading mode */
  onRead: () => void;
}

const HINTS: Partial<Record<CardState, { kind: HintKind; text: string }>> = {
  SEALED: { kind: "open", text: "Tap to open" },
  FLAP_OPEN: { kind: "takeOut", text: "Tap the card" },
  CARD_CLOSED: { kind: "read", text: "Tap the card to read it" },
  CARD_OPEN: { kind: "read", text: "Tap a page to read it" },
};

export function Overlay(p: Props) {
  const { state, done } = p;
  const settled = state === "SEALED" || state === "FLAP_OPEN" || state === "CARD_CLOSED" || state === "CARD_OPEN";
  const hint = state === "SEALED" && p.hasSeal ? { kind: "open" as const, text: "Tap, or pull the wax seal up" } : HINTS[state];
  const showHint = settled && hint && !done[hint.kind];
  const showSpin = settled && !done.rotate;

  // gentle stamp nudge after the recipient has been looking for a while
  const [stampNudge, setStampNudge] = useState(false);
  useEffect(() => {
    setStampNudge(false);
    if (p.stampGone || state !== "SEALED") return;
    const id = setTimeout(() => setStampNudge(true), 7000);
    return () => clearTimeout(id);
  }, [state, p.stampGone]);

  return (
    <>
      {/* hints, stacked just above the action bar so they never cover the artwork */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[5.6rem] z-10 flex flex-col items-center gap-2 px-4" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
        <Pill show={!!showHint} big>
          {hint?.text ?? "\u00a0"} <span className="inline-block animate-bounce-soft">👆</span>
        </Pill>
        <Pill show={showSpin && !showHint}>↻ drag to give it a spin</Pill>
        <Pill show={stampNudge && !p.stampGone && state === "SEALED" && !showHint}>psst… the stamp peels off 👀</Pill>
      </div>

      {/* bottom action bar (thumb reach) */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-center gap-2.5 px-3"
        style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        {state === "SEALED" && (
          <Btn className="tomato" onClick={p.onOpen}>
            Open me <span aria-hidden>✉️</span>
          </Btn>
        )}
        {(state === "OPENING" || state === "EXTRACTING" || state === "PUTTING_BACK" || state === "CLOSING") && (
          <Btn className="ghost" disabled>
            <span className="inline-block animate-wiggle">✨</span> one sec…
          </Btn>
        )}
        {state === "FLAP_OPEN" && (
          <>
            <Btn className="ghost small" onClick={p.onCloseEnvelope}>
              Close envelope
            </Btn>
            <Btn className="mint" onClick={p.onTakeOut}>
              Take out card <span aria-hidden>💌</span>
            </Btn>
          </>
        )}
        {(state === "CARD_CLOSED" || state === "CARD_OPEN") && (
          <>
            <Btn className="ghost small" onClick={p.onPutBack}>
              Put it back
            </Btn>
            <Btn className="butter grid size-12 place-items-center !p-0 text-xl" onClick={p.onRead} aria-label="Read the card up close" title="Read it up close">
              <span aria-hidden>🔍</span>
            </Btn>
            <Btn className={state === "CARD_CLOSED" ? "pink" : "lilac"} onClick={p.onToggleCard}>
              {p.pages === 2 ? (
                <>
                  Flip <span aria-hidden>🔄</span>
                </>
              ) : state === "CARD_CLOSED" ? (
                <>
                  Open card <span aria-hidden>🎉</span>
                </>
              ) : (
                <>Close card</>
              )}
            </Btn>
          </>
        )}
        {!p.stampGone && (state === "SEALED" || state === "FLAP_OPEN") && (
          <button className="sr-only" onClick={p.onPeel}>
            Peel off the stamp
          </button>
        )}
      </div>
    </>
  );
}

function Btn({ className = "", children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={`btn-sticker pointer-events-auto animate-pop-in ${className}`}>
      {children}
    </button>
  );
}

function Pill({ show, big, children }: { show: boolean; big?: boolean; children: React.ReactNode }) {
  return (
    <div
      aria-hidden={!show}
      className={`font-hand rounded-full border-2 border-ink/80 bg-cream/90 px-4 leading-tight text-ink shadow-[0_3px_0_0_rgba(58,44,39,0.8)] transition-all duration-500 ${big ? "py-1 text-3xl" : "py-0.5 text-xl"}`}
      style={{
        opacity: show ? 1 : 0,
        transform: show ? "translateY(0) rotate(-2deg) scale(1)" : "translateY(8px) rotate(-2deg) scale(0.9)",
        position: show ? "relative" : "absolute",
      }}
    >
      {children}
    </div>
  );
}
