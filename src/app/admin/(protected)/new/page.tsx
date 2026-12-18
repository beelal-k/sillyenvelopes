import Link from "next/link";
import { NewCardForm } from "@/components/admin/NewCardForm";

export const metadata = { title: "New card · Silly Envelopes" };

export default function NewCardPage() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/admin" className="font-hand text-xl text-ink-soft hover:text-ink">
          ← back to my envelopes
        </Link>
        <h1 className="font-display text-4xl font-bold">
          Make a <span className="squiggle-underline">new card</span>
        </h1>
        <p className="mt-1 max-w-2xl text-ink-soft">
          Pick an envelope, drop in your artwork (exported from the templates), add a song if you like, and you&apos;ll get a
          link to share. Everything stays lossless, pixel for pixel.
        </p>
      </div>
      <NewCardForm />
    </div>
  );
}
