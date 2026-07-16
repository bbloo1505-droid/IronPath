/**
 * Client-side PIN helpers for v1 local unlock.
 * Server Argon2id will replace this in Phase 2 cloud auth.
 * PIN is never stored in plaintext — only salt + SHA-256 hash.
 */

function bufferToHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bufferToHex(digest);
}

export function createSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return bufferToHex(bytes.buffer);
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}
