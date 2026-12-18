"use client";

import { useActionState, useState } from "react";
import { login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  const [show, setShow] = useState(false);
  return (
    <form action={action} className="flex w-full flex-col gap-4">
      <label htmlFor="pw" className="font-hand text-2xl">
        What&apos;s the secret word?
      </label>
      <div className="relative">
        <input
          id="pw"
          name="password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          required
          autoFocus
          className="w-full rounded-2xl border-[2.5px] border-ink bg-white px-4 py-3 pr-14 text-lg outline-none focus:shadow-[0_0_0_4px_#ffd166]"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-2xl"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? "🙈" : "👀"}
        </button>
      </div>
      {state?.error && (
        <p role="alert" className="animate-pop-in rounded-xl border-2 border-tomato bg-tomato/10 px-3 py-2 text-sm font-semibold text-ink">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn-sticker tomato" disabled={pending}>
        {pending ? "Checking the mailbox…" : "Let me in ✉️"}
      </button>
    </form>
  );
}
