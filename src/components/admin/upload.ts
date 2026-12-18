"use client";

/** PUT a blob to a signed URL with progress (XHR) and up to 3 attempts. */
export async function putWithRetry(
  url: string,
  blob: Blob,
  contentType: string,
  onProgress: (frac: number) => void,
  tries = 3,
): Promise<void> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url);
        xhr.setRequestHeader("content-type", contentType);
        xhr.setRequestHeader("cache-control", "max-age=31536000");
        xhr.setRequestHeader("x-upsert", "true");
        xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}: ${xhr.responseText.slice(0, 200)}`));
        xhr.onerror = () => reject(new Error("Network error"));
        xhr.send(blob);
      });
      onProgress(1);
      return;
    } catch (e) {
      lastErr = e;
      onProgress(0);
      if (attempt < tries) await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  throw lastErr;
}

/** Run async tasks with a concurrency limit. */
export async function runLimited<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
    }
  });
  await Promise.all(runners);
}
