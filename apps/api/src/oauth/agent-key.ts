import { createHash } from "node:crypto"

export const airaName = "Aira"

declare const hashed: unique symbol
export type AgentKey = string & { readonly [hashed]: true }

export function agentKey(kind: "grant" | "aira", id: string): AgentKey {
  return createHash("sha256").update(`${kind}:${id}`).digest("hex").slice(0, 16) as AgentKey
}
