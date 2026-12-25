import { accountRoutes, readAccountName } from "@airdesign/catalog"

export type SavedName =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly why: "invalid" | "failed" }

export async function saveAccountName(name: string): Promise<SavedName> {
  const parsed = readAccountName({ name })
  if (!parsed.ok) return { ok: false, why: "invalid" }
  try {
    const response = await fetch(accountRoutes.name.path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: parsed.name }),
    })
    return response.ok ? { ok: true, name: parsed.name } : { ok: false, why: "failed" }
  } catch {
    return { ok: false, why: "failed" }
  }
}
