import "server-only";
import { env } from "../env";

export type BackboneResponse = { status: number; body: Record<string, unknown> };

/** One request to Backbone. Callers decide what each status means. */
export async function backbone(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  { body, authorized = false }: { body?: unknown; authorized?: boolean } = {},
): Promise<BackboneResponse> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  // Only the db routes take the key; /auth/* must not receive it.
  if (authorized) headers.Authorization = `Bearer ${env("BACKBONE_DB_QUERY_API_KEY")}`;

  const response = await fetch(env("BACKBONE_URL").replace(/\/+$/, "") + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json: unknown = await response.json().catch(() => null);
  return {
    status: response.status,
    body: typeof json === "object" && json !== null ? (json as Record<string, unknown>) : {},
  };
}
