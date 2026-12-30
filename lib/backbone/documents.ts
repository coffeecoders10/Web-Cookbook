import "server-only";
import { recipesTable } from "../env";
import { backbone } from "./http";

/**
 * `db_query_dynamic`: one JSON document per id.
 * See docs/backend-arch-docs/sop-db-query-dynamic.md.
 *
 * The API key can reach every id, so `id` must never come from the request: only from
 * the verified session, or a constant.
 */

export type Document = Record<string, unknown>;

const table = () => `/db_query_dynamic/${encodeURIComponent(recipesTable())}`;
const row = (id: string) => `${table()}/${encodeURIComponent(id)}`;

const fail = (action: string, status: number) =>
  new Error(`Backbone could not ${action} the document (HTTP ${status}).`);

/** `null` when there is no document yet. Any other failure throws. */
export async function readDocument(id: string): Promise<Document | null> {
  const { status, body } = await backbone("GET", row(id), { authorized: true });
  if (status === 404) return null;
  const doc = body.mjson;
  if (status !== 200 || typeof doc !== "object" || doc === null || Array.isArray(doc)) {
    throw fail("read", status);
  }
  return doc as Document;
}

export async function writeDocument(id: string, doc: Document) {
  const { status } = await backbone("PUT", row(id), { authorized: true, body: doc });
  if (status !== 200) throw fail("save", status);
}

/**
 * First write of a document. A created-but-never-written row answers GET with 500,
 * so if the write fails the row is removed to leave a clean 404 behind.
 */
export async function createDocument(id: string, doc: Document) {
  const { status } = await backbone("POST", table(), { authorized: true, body: { id } });
  if (status !== 201) throw fail("create", status);
  try {
    await writeDocument(id, doc);
  } catch (error) {
    await backbone("DELETE", row(id), { authorized: true }).catch(() => {});
    throw error;
  }
}
