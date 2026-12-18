import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/session";
import { FlyingEnvelope } from "@/components/ui/FlyingEnvelope";
import { Doodles } from "@/components/ui/Doodles";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in · Silly Envelopes", robots: { index: false } };

export default async function LoginPage() {
  if (await isAdmin()) redirect("/admin");
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5" style={{ background: "radial-gradient(120% 90% at 50% 10%, #fbf6ee 0%, #efe3d3 100%)" }}>
      <Doodles />
      <div className="card-paper animate-pop-in relative flex w-full max-w-sm flex-col items-center gap-5 px-7 py-9">
        <FlyingEnvelope size={110} />
        <h1 className="font-display text-3xl font-bold">
          The <span className="squiggle-underline">Post Office</span>
        </h1>
        <LoginForm />
      </div>
    </main>
  );
}
