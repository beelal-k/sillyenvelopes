"use client";

import type { BgRequest, BgResponse, EncodeRequest, EncodeResponse } from "@/workers/encode.worker";

type Req = Omit<EncodeRequest, "id"> | Omit<BgRequest, "id">;
type Res = EncodeResponse | BgResponse;

type Pending = { resolve: (r: Res) => void; worker: Worker };

/** Small pool of encode workers (2 keeps memory sane with 2048px images). */
class EncoderPool {
  private workers: Worker[] = [];
  private busy = new Set<Worker>();
  private queue: { req: Req; resolve: (r: Res) => void }[] = [];
  private pending = new Map<number, Pending>();
  private nextId = 1;

  constructor(private size = 2) {}

  private spawn() {
    const w = new Worker(new URL("../../workers/encode.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<Res>) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      this.pending.delete(e.data.id);
      this.busy.delete(w);
      p.resolve(e.data);
      this.pump();
    };
    w.onerror = (e) => {
      for (const [id, p] of this.pending) {
        if (p.worker === w) {
          this.pending.delete(id);
          p.resolve({ id, ok: false, error: `Encoder crashed: ${e.message || "unknown error"}` });
        }
      }
      this.busy.delete(w);
      this.workers = this.workers.filter((x) => x !== w);
      w.terminate();
      this.pump();
    };
    this.workers.push(w);
    return w;
  }

  private pump() {
    while (this.queue.length) {
      let w = this.workers.find((x) => !this.busy.has(x));
      if (!w && this.workers.length < this.size) w = this.spawn();
      if (!w) return;
      const job = this.queue.shift()!;
      const id = this.nextId++;
      this.busy.add(w);
      this.pending.set(id, { resolve: job.resolve, worker: w });
      w.postMessage({ ...job.req, id }, [job.req.buffer]);
    }
  }

  private run(req: Req): Promise<Res> {
    return new Promise((resolve) => {
      this.queue.push({ req, resolve });
      this.pump();
    });
  }

  encode(req: Omit<EncodeRequest, "id">) {
    return this.run(req) as Promise<EncodeResponse>;
  }

  encodeBackground(buffer: ArrayBuffer) {
    return this.run({ kind: "bg", buffer }) as Promise<BgResponse>;
  }
}

let pool: EncoderPool | null = null;
export function getEncoder() {
  if (!pool) pool = new EncoderPool(2);
  return pool;
}
