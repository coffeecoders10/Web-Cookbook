import "server-only";

/** Read at request time so `next build` works without secrets. */
export function env(name: "BACKBONE_URL" | "BACKBONE_DB_QUERY_API_KEY" | "SESSION_SECRET"): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

export const recipesTable = () => process.env.BACKBONE_DYNAMIC_TABLE || "user_recipe";
