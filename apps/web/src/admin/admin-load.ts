import {
  adminCreditRoutes,
  adminFeedbackChange,
  adminRoutes,
  readAdminAira,
  readAdminAgents,
  readAdminChanges,
  readAdminCredits,
  readAdminFeedback,
  readAdminFeedbackAnswer,
  readAdminHealth,
  readAdminOverview,
  readAdminPeople,
  readAdminPerson,
  readHealthService,
  readAdminStorage,
  readAgentsService,
  readOverviewService,
  readPersonService,
  readStorageSignals,
  adminServiceRoute,
  type AdminAira,
  adminStorageRoute,
  type AdminAgents,
  type AdminAgentUse,
  type AdminChanges,
  readAdminWaitlist,
  type AdminCredits,
  type AdminFeedback,
  type AdminFeedbackAnswer,
  type AdminHealth,
  type AdminHealthServices,
  type AdminOverview,
  type AdminOverviewServices,
  type AdminPeople,
  type AdminPeriod,
  type AdminPersonServices,
  type AdminPersonView,
  type AdminStorage,
  type AdminStorageSignals,
  type AdminSource,
  type AdminWaitlist,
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

export type AdminFeedbackDesk = {
  readonly once: () => string
  readonly handleFeedback: (ask: {
    id: string
    handled: boolean
    once: string
  }) => Promise<AdminFeedbackAnswer | undefined>
}

export type AdminDesk = AdminCreditDesk &
  AdminFeedbackDesk & { readonly people: (hideTeam: boolean) => Promise<AdminPeople | undefined> }

export type AdminLoader = AdminDesk & {
  readonly feedback: (hideTeam: boolean) => Promise<AdminFeedback | undefined>
  readonly feedbackLinks: (hideTeam: boolean) => Promise<AdminOverviewServices["linear"] | undefined>
  readonly overview: (hideTeam: boolean, days: AdminPeriod) => Promise<AdminOverview | undefined>
  readonly agents: (hideTeam: boolean, days: AdminPeriod) => Promise<AdminAgents | undefined>
  readonly agentUse: (hideTeam: boolean, days: AdminPeriod) => Promise<AdminSource<AdminAgentUse> | undefined>
  readonly changes: () => Promise<AdminChanges | undefined>
  readonly waitlist: (hideTeam: boolean) => Promise<AdminWaitlist | undefined>
  readonly person: (hideTeam: boolean, email: string) => Promise<AdminPersonView | undefined>
  readonly aira: (hideTeam: boolean, days: AdminPeriod) => Promise<AdminAira | undefined>
  readonly health: () => Promise<AdminHealth | undefined>
  readonly healthService: <Name extends keyof AdminHealthServices>(
    service: Name,
  ) => Promise<AdminHealthServices[Name] | undefined>
  readonly storage: () => Promise<AdminStorage | undefined>
  readonly storageSignals: () => Promise<AdminStorageSignals | undefined>
  readonly service: <Name extends keyof AdminOverviewServices>(
    service: Name,
    hideTeam: boolean,
    days: AdminPeriod,
  ) => Promise<AdminOverviewServices[Name] | undefined>
  readonly personService: <Name extends keyof AdminPersonServices>(
    service: Name,
    hideTeam: boolean,
    email: string,
  ) => Promise<AdminPersonServices[Name] | undefined>
}

async function post<Data>(
  path: string,
  body: unknown,
  read: (raw: unknown) => Data | undefined,
  send: typeof fetch,
  answers: readonly number[] = [200],
): Promise<Data | undefined> {
  try {
    const response = await send(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    if (!answers.includes(response.status)) return undefined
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
    handleFeedback: (ask) => post(adminFeedbackChange.path, ask, readAdminFeedbackAnswer, send, [200, 409]),
    feedback: (hideTeam) => post(adminRoutes.feedback.path, { hideTeam }, readAdminFeedback, send),
    overview: (hideTeam, days) => post(adminRoutes.overview.path, { hideTeam, days }, readAdminOverview, send),
    agents: (hideTeam, days) => post(adminRoutes.agents.path, { hideTeam, days }, readAdminAgents, send),
    agentUse: (hideTeam, days) =>
      post(adminServiceRoute.path, { service: "agents", hideTeam, days }, readAgentsService, send),
    changes: () => post(adminRoutes.changes.path, { hideTeam: false }, readAdminChanges, send),
    people: (hideTeam) => post(adminRoutes.people.path, { hideTeam }, readAdminPeople, send),
    waitlist: (hideTeam) => post(adminRoutes.waitlist.path, { hideTeam }, readAdminWaitlist, send),
    person: (hideTeam, email) => post(adminRoutes.person.path, { hideTeam, email }, readAdminPerson, send),
    aira: (hideTeam, days) => post(adminRoutes.aira.path, { hideTeam, days }, readAdminAira, send),
    health: () => post(adminRoutes.health.path, {}, readAdminHealth, send),
    healthService: (service) =>
      post(adminServiceRoute.path, { service, view: "health" }, (raw) => readHealthService(service, raw), send),
    storage: () => post(adminStorageRoute.path, { hideTeam: false }, readAdminStorage, send),
    storageSignals: () =>
      post(adminServiceRoute.path, { service: "storage", hideTeam: false }, readStorageSignals, send),
    feedbackLinks: (hideTeam) =>
      post(
        adminServiceRoute.path,
        { service: "feedback-links", hideTeam },
        (raw) => readOverviewService("linear", raw),
        send,
      ),
    service: (service, hideTeam, days) =>
      post(adminServiceRoute.path, { service, hideTeam, days }, (raw) => readOverviewService(service, raw), send),
    personService: (service, hideTeam, email) =>
      post(adminServiceRoute.path, { service, hideTeam, email }, (raw) => readPersonService(service, raw), send),
  }
}
