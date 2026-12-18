// QA: decoded stored WebP must be pixel-identical to the source PNG.
// usage: node scripts/check-lossless.mjs source.png stored.webp
import sharp from "sharp";
const [a, b] = process.argv.slice(2);
const ra = await sharp(a).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const rb = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
if (ra.info.width !== rb.info.width || ra.info.height !== rb.info.height) {
  console.log("SIZE MISMATCH", ra.info, rb.info);
  process.exit(1);
}
let diff = 0;
for (let i = 0; i < ra.data.length; i++) if (ra.data[i] !== rb.data[i]) diff++;
console.log(diff === 0 ? `PIXEL-IDENTICAL ✓ (${ra.info.width}×${ra.info.height})` : `DIFFERENT: ${diff} channel values differ`);
process.exit(diff ? 1 : 0);
