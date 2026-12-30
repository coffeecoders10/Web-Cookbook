import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "../env";
import { SESSION_COOKIE } from "./cookie";

/**
 * Backbone verifies credentials but issues no session (sop-user-auth.md), so the
 * app keeps its own: an HMAC-signed, httpOnly cookie.
 */

export type User = { userId: string; username: string; fullName: string };

const MAX_AGE = 60 * 60 * 24 * 30;

function sign(payload: string) {
  const secret = env("SESSION_SECRET");
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function createSession(user: User) {
  const payload = Buffer.from(
    JSON.stringify({ ...user, expires: Date.now() + MAX_AGE * 1000 }),
  ).toString("base64url");
  (await cookies()).set(SESSION_COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export const getUser = cache(async (): Promise<User | null> => {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!value) return null;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as User & { expires: number };
  if (!(data.expires > Date.now())) return null;
  return { userId: data.userId, username: data.username, fullName: data.fullName };
});

/** The gate for every page and action that changes the cookbook. */
export async function requireUser(): Promise<User> {
  return (await getUser()) ?? redirect("/login");
}
