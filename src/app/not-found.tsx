import Link from "next/link";
import { FlyingEnvelope } from "@/components/ui/FlyingEnvelope";
import { Doodles } from "@/components/ui/Doodles";

export const metadata = { title: "Lost in the post", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-5 overflow-hidden px-6 text-center" style={{ background: "radial-gradient(120% 90% at 50% 20%, #efe9e1 0%, #d9d0c4 100%)" }}>
      <Doodles />
      <FlyingEnvelope size={130} sad />
      <h1 className="font-display text-4xl font-bold">This envelope couldn&apos;t be found</h1>
      <p className="max-w-md font-hand text-2xl text-ink-soft">
        Maybe it got lost in the post, or the sender tidied it away. Double-check the link?
      </p>
      <Link href="/" className="btn-sticker">
        Take me somewhere nice
      </Link>
    </main>
  );
}
