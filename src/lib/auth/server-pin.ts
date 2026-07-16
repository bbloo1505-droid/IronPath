import { createHash, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { SESSION_COOKIE, OWNER_PROFILE_ID } from "@/lib/constants";

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 64;

export function createPinSalt(): string {
  return randomBytes(16).toString("hex");
}

export function hashPinServer(pin: string, saltHex: string): string {
  const salt = Buffer.from(saltHex, "hex");
  const hash = scryptSync(pin, salt, KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return hash.toString("hex");
}

export function verifyPinServer(
  pin: string,
  saltHex: string,
  expectedHex: string,
): boolean {
  const actual = Buffer.from(hashPinServer(pin, saltHex), "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET must be set (min 16 chars)");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(payload: {
  profileId: string;
  deviceId: string;
}): Promise<string> {
  return new SignJWT({
    profileId: payload.profileId,
    deviceId: payload.deviceId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(sessionSecret());
}

export async function verifySessionToken(token: string) {
  const { payload } = await jwtVerify(token, sessionSecret());
  const profileId = String(payload.profileId ?? "");
  const deviceId = String(payload.deviceId ?? "");
  if (!profileId || !deviceId) return null;
  return { profileId, deviceId };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function getSessionFromCookies() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export { OWNER_PROFILE_ID, SESSION_COOKIE };
