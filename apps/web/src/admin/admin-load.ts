import {
  adminCreditRoutes,
  adminRoutes,
  readAdminCredits,
  readAdminOverview,
  readAdminPeople,
  readAdminPerson,
  type AdminCredits,
  type AdminOverview,
  type AdminPeople,
  type AdminPersonView,
} from "@airdesign/catalog"

export type AdminCreditResult =
  | ({ readonly kind: "done" } & AdminCredits)
  | { readonly kind: "refused"; readonly refusal: "entry" | "spent" }
  | { readonly kind: "failed" }

export type AdminCreditDesk = {
  readonly once: () => string
  readonly addCredits: (ask: {
    email: string
    cents: number
    note?: string
    once: string
  }) => Promise<AdminCreditResult>
  readonly takeBack: (ask: { email: string; entry: string; once: string }) => Promise<AdminCreditResult>
}

export type AdminLoader = AdminCreditDesk & {
  readonly overview: (hideTeam: boolean) => Promise<AdminOverview | undefined>
  readonly people: (hideTeam: boolean) => Promise<AdminPeople | undefined>
  readonly person: (hideTeam: boolean, email: string) => Promise<AdminPersonView | undefined>
}

async function post<Data>(
  path: string,
  body: unknown,
  read: (raw: unknown) => Data | undefined,
  send: typeof fetch,
): Promise<Data | undefined> {
  try {
    const response = await send(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    if (response.status !== 200) return undefined
    return read(await response.json())
  } catch {
    return undefined
  }
}

function refusalOf(raw: unknown): "entry" | "spent" | undefined {
  if (typeof raw !== "object" || raw === null || !("refusal" in raw)) return undefined
  return raw.refusal === "entry" || raw.refusal === "spent" ? raw.refusal : undefined
}

async function change(path: string, body: unknown, send: typeof fetch): Promise<AdminCreditResult> {
  try {
    const response = await send(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    const raw: unknown = await response.json()
    const refusal = response.status === 409 ? refusalOf(raw) : undefined
    if (refusal !== undefined) return { kind: "refused", refusal }
    const credits = response.status === 200 ? readAdminCredits(raw) : undefined
    return credits === undefined ? { kind: "failed" } : { kind: "done", ...credits }
  } catch {
    return { kind: "failed" }
  }
}

export function adminLoader(send: typeof fetch = fetch, random: () => number = Math.random): AdminLoader {
  const part = () => random().toString(36).slice(2, 12).padEnd(10, "0")
  return {
    once: () => `${part()}${part()}`,
    addCredits: (ask) => change(adminCreditRoutes.add.path, ask, send),
    takeBack: (ask) => change(adminCreditRoutes.takeBack.path, ask, send),
    overview: (hideTeam) => post(adminRoutes.overview.path, { hideTeam }, readAdminOverview, send),
    people: (hideTeam) => post(adminRoutes.people.path, { hideTeam }, readAdminPeople, send),
    person: (hideTeam, email) => post(adminRoutes.person.path, { hideTeam, email }, readAdminPerson, send),
  }
}
