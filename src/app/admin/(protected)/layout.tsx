import Link from "next/link";
import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/session";
import { hasSupabase } from "@/lib/env";
import { logout } from "../login/actions";

export const metadata = { robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAdmin())) redirect("/admin/login");
  return (
    <div className="min-h-dvh" style={{ background: "radial-gradient(140% 80% at 50% 0%, #fbf6ee 0%, #f1e6d6 100%)" }}>
      <header className="sticky top-0 z-30 border-b-[2.5px] border-ink bg-cream/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/admin" className="group flex items-center gap-2">
            <span className="inline-block text-3xl transition-transform group-hover:-rotate-12">💌</span>
            <span className="font-display text-xl font-bold sm:text-2xl">Silly Envelopes</span>
          </Link>
          <nav className="flex items-center gap-2">
            <a href="/templates/envelope-templates.zip" className="btn-sticker ghost small hidden sm:inline-flex" download>
              ⬇ Templates
            </a>
            <form action={logout}>
              <button className="btn-sticker ghost small" type="submit">
                Bye 👋
              </button>
            </form>
          </nav>
        </div>
      </header>
      {!hasSupabase() && (
        <div className="border-b-2 border-ink bg-butter/60 px-4 py-2 text-center text-sm font-semibold">
          Local mode: Supabase isn&apos;t configured, so cards are saved on this computer only (in <code>.data/</code>).
        </div>
      )}
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-10 text-center font-hand text-lg text-ink-soft">
        Heads-up: the free Supabase plan allows about 5 GB of downloads a month, so roughly 200–500 full card views.
        <br />
        Each new card is its own link. Make as many as you like ✨
      </footer>
    </div>
  );
}
