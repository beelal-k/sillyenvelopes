import { customAlphabet } from "nanoid";

// URL-safe, no look-alike punctuation; 12 chars ≈ 71 bits of entropy
export const newSlug = customAlphabet("0123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ", 12);
