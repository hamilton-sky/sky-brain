// ClientIdentityResolver (D50): one identity for every MCP client, however it registered. A CIMD
// client's id is the https URL of its metadata document, so its host is proven by the fetch. A
// client that registered itself (DCR) gets a random id; its host comes from the redirect URIs it
// registered, because the authorization code only ever goes there. The name a client gives itself
// is display text only and never part of the identity (hard rule 2).
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { DbOrTx } from "@sky-brain/db/client";
import { oauthClient } from "@sky-brain/db/schema";

type ClientMethod = "cimd" | "dcr";

export interface ClientIdentity {
  /** The token's `azp`: what bindings (profiles, hats) are keyed on. */
  clientId: string;
  method: ClientMethod;
  /** The host the identity is proven by; null when the client returns only to this device. */
  host: string | null;
  /** The signature on the agent's writes: `mcp/<host>`, or `mcp/localhost/<hash>`. */
  agentId: string;
  /** The client's self-chosen name, for display only. */
  displayName: string | null;
}

/** The parts of an oauth_client row the resolver reads. */
export interface ClientRecord {
  disabled: boolean | null;
  name: string | null;
  redirectUris: string[];
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** A short stable tag for a client id, so two local clients never share an agent id. */
function tag(clientId: string): string {
  return createHash("sha256").update(clientId).digest("hex").slice(0, 12);
}

function cimdIdentity(clientId: string): ClientIdentity | undefined {
  let url: URL;
  try {
    url = new URL(clientId);
  } catch {
    return undefined;
  }
  if (url.protocol !== "https:") return undefined;
  const host = url.hostname.toLowerCase();
  return {
    clientId,
    method: "cimd",
    host,
    agentId: `mcp/${host}`,
    displayName: null,
  };
}

/**
 * A self-registered client's identity from its stored record. One https host across all its
 * redirect URIs gives `mcp/<host>`; only loopback redirects give `mcp/localhost/<tag>`. Anything
 * else (several hosts, plain http to a remote host, custom schemes) gives no identity.
 */
export function dcrIdentity(
  clientId: string,
  record: ClientRecord | undefined,
): ClientIdentity | undefined {
  if (!record || record.disabled) return undefined;
  const hosts = new Set<string>();
  let loopback = false;
  for (const raw of record.redirectUris) {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return undefined;
    }
    const host = url.hostname.toLowerCase();
    if (url.protocol === "http:" && LOOPBACK.has(host)) loopback = true;
    else if (url.protocol === "https:" && !LOOPBACK.has(host)) hosts.add(host);
    else return undefined;
  }
  const displayName = record.name || null;
  if (hosts.size === 1 && !loopback) {
    const host = [...hosts][0]!;
    return {
      clientId,
      method: "dcr",
      host,
      agentId: `mcp/${host}`,
      displayName,
    };
  }
  if (hosts.size === 0 && loopback) {
    return {
      clientId,
      method: "dcr",
      host: null,
      agentId: `mcp/localhost/${tag(clientId)}`,
      displayName,
    };
  }
  return undefined;
}

/** The identity behind a token's `azp`; undefined when sky-brain cannot vouch for one. */
export async function resolveClientIdentity(
  db: DbOrTx,
  azp: string,
): Promise<ClientIdentity | undefined> {
  if (/^https?:\/\//i.test(azp)) return cimdIdentity(azp);
  const [row] = await db
    .select({
      disabled: oauthClient.disabled,
      name: oauthClient.name,
      redirectUris: oauthClient.redirectUris,
    })
    .from(oauthClient)
    .where(eq(oauthClient.clientId, azp))
    .limit(1);
  return dcrIdentity(azp, row);
}
