"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { backbone, type BackboneResponse } from "../backbone/http";
import { createSession, destroySession } from "../auth/session";
import { shareRecipes } from "../recipes/repository";

/** `values` refills the form after React resets it. The password is never echoed. */
export type AuthState = { error: string; values: { username: string; fullName: string } } | null;

// Backbone has no rate limiting; the SOP asks the client to throttle.
const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW = 15 * 60 * 1000;

async function throttled(username: string) {
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const key = `${forwarded}|${username.toLowerCase()}`;
  const now = Date.now();
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) if (v.resetAt < now) attempts.delete(k);
  }
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW });
    return false;
  }
  return ++entry.count > 10;
}

const field = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

async function authenticate(path: "/auth/login" | "/auth/signup", form: FormData): Promise<AuthState> {
  const username = field(form, "username").trim();
  const fullName = field(form, "fullName").trim().replace(/\s+/g, " ");
  const password = field(form, "password");
  const failed = (error: string): AuthState => ({ error, values: { username, fullName } });
  const signup = path === "/auth/signup";

  if (!username || !password) return failed("Enter your username and password.");
  if (signup) {
    if (!/^[A-Za-z0-9_]{3,30}$/.test(username)) {
      return failed("Usernames are 3–30 letters, numbers or underscores.");
    }
    if (fullName.split(" ").length < 2 || fullName.length > 120) {
      return failed("Enter your first and last name.");
    }
    if (password.length < 8) return failed("Passwords need at least 8 characters.");
  }
  if (await throttled(username)) return failed("Too many attempts. Wait 15 minutes and try again.");

  let response: BackboneResponse;
  try {
    response = await backbone("POST", path, {
      body: signup ? { username, full_name: fullName, password } : { username, password },
    });
  } catch (error) {
    console.error(error);
    return failed("The cookbook server is not responding. Try again in a moment.");
  }

  const user = response.body.user as Record<string, unknown> | undefined;
  if (response.status === (signup ? 201 : 200) && typeof user?.user_id === "string") {
    await createSession({
      userId: user.user_id,
      username: String(user.username),
      fullName: String(user.full_name),
    });
    // A failure here must not block signing in; it is retried next time.
    await shareRecipes(user.user_id).catch(console.error);
    revalidatePath("/", "layout");
    redirect("/");
  }
  if (response.status === 401) return failed("Invalid username or password.");
  if (response.status === 409) return failed("That username is taken. Choose another.");
  if (response.status === 400 && typeof response.body.error === "string") {
    return failed(response.body.error);
  }
  return failed("Something went wrong on the server. Try again in a moment.");
}

export async function login(_: AuthState, form: FormData) {
  return authenticate("/auth/login", form);
}

export async function signup(_: AuthState, form: FormData) {
  return authenticate("/auth/signup", form);
}

export async function logout() {
  await destroySession();
}
