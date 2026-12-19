"use client";

import { useLayoutEffect, useRef } from "react";
import type { Surface } from "@/lib/templates";

/**
 * Paper-like transitions between card faces in the reading view, following how
 * the card is built:
 *   front ↔ inside left   the cover swings open on its fold (its back IS inside left)
 *   inside left ↔ right   the open spread bends into a V and glides across
 *   inside right ↔ back   the right leaf folds shut over the fold, showing the back
 *   2-face cards          the card is tossed up and flipped over
 */
export type TurnPlan =
  | {
      kind: "leaf";
      /** leaf faces: a = shown before the leaf turns, b = its reverse */
      a: Surface;
      b: Surface;
      /** a page lying under the leaf (right of the fold) or where it lands (left) */
      side: { face: Surface; at: "under" | "left" } | null;
      /** true = leaf goes from a (flat, right of fold) to b (flat, left of fold) */
      forward: boolean;
    }
  | { kind: "pan"; left: Surface; right: Surface; forward: boolean }
  | { kind: "flip"; from: Surface; to: Surface; spin: 1 | -1 };

export function planTurn(faces: Surface[], from: Surface, to: Surface): TurnPlan {
  const pair = (x: Surface, y: Surface) => (from === x && to === y) || (from === y && to === x);
  if (faces.length === 4) {
    if (pair("card_front", "card_inside_left"))
      return { kind: "leaf", a: "card_front", b: "card_inside_left", side: { face: "card_inside_right", at: "under" }, forward: from === "card_front" };
    if (pair("card_inside_left", "card_inside_right")) return { kind: "pan", left: "card_inside_left", right: "card_inside_right", forward: from === "card_inside_left" };
    if (pair("card_inside_right", "card_back"))
      return { kind: "leaf", a: "card_inside_right", b: "card_back", side: { face: "card_inside_left", at: "left" }, forward: from === "card_inside_right" };
  }
  return { kind: "flip", from, to, spin: faces.indexOf(to) > faces.indexOf(from) ? -1 : 1 };
}

export const TURN_MS = { leaf: 900, pan: 700, flip: 820 } as const;

const EASE = "cubic-bezier(.45,.05,.2,1)";

interface Props {
  plan: TurnPlan;
  w: number;
  h: number;
  page: (face: Surface) => React.ReactNode;
  onDone: () => void;
}

export function PageTurn({ plan, w, h, page, onDone }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const leaf = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const shadeA = useRef<HTMLDivElement>(null);
  const shadeB = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  useLayoutEffect(() => {
    done.current = onDone;
  });

  useLayoutEffect(() => {
    const anims: Animation[] = [];
    const run = (el: HTMLElement | null, kf: Keyframe[], ms: number, easing = EASE) => {
      if (el) anims.push(el.animate(kf, { duration: ms, easing, fill: "both" }));
    };
    const shade: Keyframe[] = [{ opacity: 0 }, { opacity: 0.45, offset: 0.5 }, { opacity: 0 }];

    if (plan.kind === "leaf") {
      const ms = TURN_MS.leaf;
      // leaf hinge is its left edge (the fold). 0° = flat right of the fold, -180° = flat left.
      const [r0, r1, over] = plan.forward ? [0, -180, -187] : [-180, 0, 6];
      const [x0, x1] = plan.forward ? [0, w] : [w, 0];
      run(leaf.current, [
        { transform: `rotateY(${r0}deg) translateZ(0)` },
        { transform: `rotateY(${(r0 + r1) / 2}deg) translateZ(${w * 0.06}px)`, offset: 0.45 },
        { transform: `rotateY(${over}deg) translateZ(0)`, offset: 0.84 },
        { transform: `rotateY(${r1}deg) translateZ(0)` },
      ], ms);
      run(box.current, [
        { transform: `translateX(${x0}px) scale(1)` },
        { transform: `translateX(${(x0 + x1) / 2}px) scale(0.8)`, offset: 0.5 },
        { transform: `translateX(${x1}px) scale(1)` },
      ], ms);
      run(shadeA.current, shade, ms);
      run(shadeB.current, shade, ms);
      if (plan.side) {
        // the side page is hidden by the leaf at one end: fade it at the other
        const coveredAtStart = plan.side.at === "under" ? plan.forward : !plan.forward;
        run(
          side.current,
          coveredAtStart ? [{ opacity: 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1, offset: 0.28 }, { opacity: 1 }],
          ms,
          "linear",
        );
      }
    } else if (plan.kind === "pan") {
      const ms = TURN_MS.pan;
      const [x0, x1] = plan.forward ? [0, -w] : [-w, 0];
      run(box.current, [
        { transform: `translateX(${x0}px) scale(1)` },
        { transform: `translateX(${(x0 + x1) / 2}px) scale(0.74)`, offset: 0.5 },
        { transform: `translateX(${x1 + (plan.forward ? -w : w) * 0.025}px) scale(1.01)`, offset: 0.86 },
        { transform: `translateX(${x1}px) scale(1)` },
      ], ms);
      const v = (sign: 1 | -1): Keyframe[] => [{ transform: "rotateY(0deg)" }, { transform: `rotateY(${sign * 22}deg)`, offset: 0.5 }, { transform: "rotateY(0deg)" }];
      run(left.current, v(1), ms);
      run(right.current, v(-1), ms);
      const out: Keyframe[] = [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }];
      const inn: Keyframe[] = [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1 }];
      run(left.current?.parentElement ?? null, plan.forward ? out : inn, ms, "linear");
      run(right.current?.parentElement ?? null, plan.forward ? inn : out, ms, "linear");
    } else {
      const ms = TURN_MS.flip;
      const s = plan.spin;
      run(leaf.current, [
        { transform: "translateY(0) scale(1) rotateY(0deg) rotateZ(0deg)" },
        { transform: `translateY(${-h * 0.08}px) scale(1.12) rotateY(${s * 90}deg) rotateZ(${s * 4}deg)`, offset: 0.45 },
        { transform: `translateY(0) scale(0.97) rotateY(${s * 186}deg) rotateZ(${-s * 1}deg)`, offset: 0.82 },
        { transform: `translateY(0) scale(1) rotateY(${s * 180}deg) rotateZ(0deg)` },
      ], ms);
      run(shadeA.current, shade, ms);
      run(shadeB.current, shade, ms);
    }

    let alive = true;
    Promise.all(anims.map((a) => a.finished))
      .then(() => alive && done.current())
      .catch(() => {});
    return () => {
      alive = false;
      anims.forEach((a) => a.cancel());
    };
  }, [plan, w, h]);

  const P = Math.max(1200, w * 3.2);
  const abs = (x: number): React.CSSProperties => ({ position: "absolute", left: x, top: 0, width: w, height: h });
  const face = (f: Surface, shadeRef: React.RefObject<HTMLDivElement | null>, back = false, gradient = "to left") => (
    <div style={{ ...abs(0), backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden", transform: back ? "rotateY(180deg)" : undefined }}>
      {page(f)}
      <div ref={shadeRef} className="pointer-events-none absolute inset-0 rounded-[3px]" style={{ opacity: 0, background: `linear-gradient(${gradient}, rgba(58,44,39,0.55), rgba(58,44,39,0.05))` }} />
    </div>
  );

  return (
    <div className="absolute inset-0 grid place-items-center">
      {/* no preserve-3d here: pages flatten in DOM order, so the turning leaf always paints on top */}
      <div ref={box} style={{ position: "relative", width: w, height: h, perspective: P }}>
        {plan.kind === "leaf" && (
          <>
            {plan.side && (
              <div ref={side} style={abs(plan.side.at === "under" ? 0 : -w)}>
                {page(plan.side.face)}
              </div>
            )}
            <div ref={leaf} style={{ ...abs(0), transformOrigin: "0 50%", transformStyle: "preserve-3d" }}>
              {face(plan.a, shadeA, false, "to left")}
              {face(plan.b, shadeB, true, "to right")}
            </div>
          </>
        )}
        {plan.kind === "pan" && (
          <>
            <div style={{ ...abs(0), perspective: P, perspectiveOrigin: "100% 50%" }}>
              <div ref={left} style={{ width: w, height: h, transformOrigin: "100% 50%" }}>
                {page(plan.left)}
              </div>
            </div>
            <div style={{ ...abs(w), perspective: P, perspectiveOrigin: "0% 50%" }}>
              <div ref={right} style={{ width: w, height: h, transformOrigin: "0 50%" }}>
                {page(plan.right)}
              </div>
            </div>
          </>
        )}
        {plan.kind === "flip" && (
          <div ref={leaf} style={{ ...abs(0), transformStyle: "preserve-3d" }}>
            {face(plan.from, shadeA, false, "to left")}
            {face(plan.to, shadeB, true, "to right")}
          </div>
        )}
      </div>
    </div>
  );
}

/** A little puff of sparkles off the edges of the page that just landed. */
export function Sparkles({ seed, w, h }: { seed: number; w: number; h: number }) {
  const N = 14;
  const per = 2 * (w + h);
  const bits = Array.from({ length: N }, (_, i) => {
    // a point on the page outline, and a push outward from it
    let t = (((i + 0.5) / N + seed * 0.137) % 1) * per;
    let x: number, y: number, nx: number, ny: number;
    if (t < w) [x, y, nx, ny] = [t - w / 2, -h / 2, 0, -1];
    else if ((t -= w) < h) [x, y, nx, ny] = [w / 2, t - h / 2, 1, 0];
    else if ((t -= h) < w) [x, y, nx, ny] = [w / 2 - t, h / 2, 0, 1];
    else [x, y, nx, ny] = [-w / 2, h / 2 - (t - w), -1, 0];
    const d = 26 + ((i * 29 + seed * 11) % 34);
    const wob = (((i * 53 + seed * 7) % 21) - 10) * 1.6;
    return { x, y, dx: nx * d + ny * wob, dy: ny * d + nx * wob, c: ["#ffd166", "#ff9fc8", "#8ec9ff", "#9be3b8"][i % 4], s: 14 + (i % 3) * 6, heart: i % 3 === 0 };
  });
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className="absolute"
          style={{
            left: b.x,
            top: b.y,
            width: b.s,
            height: b.s,
            animation: `sparkle-fly 0.75s cubic-bezier(.2,.8,.3,1) ${(i % 5) * 25}ms both`,
            ["--dx" as string]: `${b.dx}px`,
            ["--dy" as string]: `${b.dy}px`,
          }}
        >
          <svg viewBox="0 0 24 24" width={b.s} height={b.s} style={{ display: "block", overflow: "visible" }}>
            <path
              d={b.heart ? "M12 21C5 15.5 2 12 2 8.2 2 5.3 4.3 3 7.1 3c1.9 0 3.6 1 4.9 2.6C13.3 4 15 3 16.9 3 19.7 3 22 5.3 22 8.2 22 12 19 15.5 12 21z" : "M12 1c.9 6.2 4.8 10.1 11 11-6.2.9-10.1 4.8-11 11-.9-6.2-4.8-10.1-11-11C7.2 11.1 11.1 7.2 12 1z"}
              fill={b.c}
              stroke="#3a2c27"
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
          </svg>
        </span>
      ))}
    </div>
  );
}
