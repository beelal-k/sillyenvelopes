"use client";

import dynamic from "next/dynamic";
import type { ViewerCard } from "./types";

// three.js + friends only load on the client, and only on viewer routes.
const Viewer = dynamic(() => import("./Viewer"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0" style={{ background: "radial-gradient(120% 90% at 50% 20%, #efe9e1 0%, #d9d0c4 100%)" }} />
  ),
});

export function ViewerLazy({ card, background }: { card: ViewerCard; background?: [string, string] }) {
  return <Viewer card={card} background={background} />;
}
