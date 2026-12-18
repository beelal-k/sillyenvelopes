/** Softly floating hand-drawn doodles for backgrounds. Pure CSS, pointer-events none. */
const SHAPES = {
  heart: "M12 21s-7.5-4.6-9.6-9.3C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.6.8-1.4 2.3-2.6 4.4-2.6 3.6 0 5.7 3.7 4.2 7.2C19.5 16.4 12 21 12 21z",
  star: "M12 2.5l2.6 6.1 6.6.6-5 4.4 1.5 6.5L12 16.7 6.3 20.1l1.5-6.5-5-4.4 6.6-.6z",
  squiggle: "M2 14c3-6 5 6 8 0s5 6 8 0 4 2 4 2",
  swirl: "M12 12m-2 0a2 2 0 1 0 4 0a4 4 0 1 0-8 0a6 6 0 1 0 12 0a8 8 0 1 0-16 0",
  plus: "M12 4v16M4 12h16",
};

type Kind = keyof typeof SHAPES;
const ITEMS: { k: Kind; x: string; y: string; s: number; c: string; r: number; d: number }[] = [
  { k: "heart", x: "8%", y: "12%", s: 26, c: "#ff9fc8", r: -12, d: 0 },
  { k: "star", x: "86%", y: "9%", s: 30, c: "#ffd166", r: 10, d: 1.2 },
  { k: "squiggle", x: "78%", y: "72%", s: 40, c: "#7fd6b4", r: -8, d: 0.6 },
  { k: "swirl", x: "12%", y: "78%", s: 30, c: "#b9a6f6", r: 0, d: 2.1 },
  { k: "plus", x: "50%", y: "5%", s: 18, c: "#ff6b5b", r: 20, d: 1.7 },
  { k: "heart", x: "92%", y: "45%", s: 18, c: "#ff6b5b", r: 14, d: 2.6 },
  { k: "star", x: "4%", y: "46%", s: 18, c: "#8ec9ff", r: -6, d: 3.1 },
  { k: "plus", x: "30%", y: "90%", s: 16, c: "#ffd166", r: 0, d: 0.9 },
  { k: "squiggle", x: "60%", y: "93%", s: 34, c: "#ff9fc8", r: 6, d: 2.3 },
];

export function Doodles({ opacity = 0.55 }: { opacity?: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity }}>
      {ITEMS.map((it, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          width={it.s}
          height={it.s}
          className="absolute animate-float"
          style={{ left: it.x, top: it.y, animationDelay: `${it.d}s`, ["--r" as string]: `${it.r}deg` }}
        >
          <path
            d={SHAPES[it.k]}
            fill={it.k === "heart" || it.k === "star" ? it.c : "none"}
            stroke={it.k === "heart" || it.k === "star" ? "#3a2c27" : it.c}
            strokeWidth={it.k === "heart" || it.k === "star" ? 1.4 : 2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </div>
  );
}
