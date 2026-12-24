import * as z from "zod/v4"
import type { AdminAgentsAnswer } from "./admin-agents.js"
import type { AdminAira } from "./admin-aira.js"
import { adminHealthServices, type AdminHealthAnswer, type AdminHealthServices } from "./admin-health.js"
import type { AdminChanges } from "./admin-changes.js"
import { adminDataPaths } from "./admin-paths.js"
import type { AdminFeedback, AdminFeedbackItem } from "./admin-feedback.js"
import { adminDefaultPeriod, adminPeriods, type AdminPeriod } from "./admin-period.js"
import { adminServiceShapes, type AdminOverview, type AdminPeople, type AdminPersonView } from "./admin-routes.js"
import type { AdminSource } from "./admin-source.js"
import type { AdminStorageAnswer } from "./admin-storage.js"
import type { AdminWaitlist } from "./admin-waitlist.js"
import { emailInput, fieldRefusal } from "./wire.js"

type Shapes = ReturnType<typeof adminServiceShapes>
export type AdminOverviewServices = { [Name in keyof Shapes["overview"]]: z.infer<Shapes["overview"][Name]> }
export type AdminPersonServices = { [Name in keyof Shapes["person"]]: z.infer<Shapes["person"][Name]> }

type LinkedItem = Omit<AdminFeedbackItem, "issue"> & { link: string | null }
type LinkedList = { total: number; items: LinkedItem[] }
export type AdminOverviewAnswer = Omit<AdminOverview, "feedback"> &
  Omit<AdminOverviewServices, "linear"> & { feedback: LinkedItem[] }
type ServiceState = Exclude<AdminSource<never>, { state: "live" }> | { readonly state: "live" }
export type AdminPersonAnswer = AdminPersonView & {
  services: Record<keyof Omit<AdminPersonServices, "linear">, ServiceState>
}
export type AdminLinkedFeedback = Omit<AdminFeedback, "open" | "handled"> & { open: LinkedList; handled: LinkedList }
export type AdminAgentAnswer =
  | AdminOverviewAnswer
  | AdminPeople
  | AdminPersonAnswer
  | AdminWaitlist
  | AdminLinkedFeedback
  | AdminAira
  | AdminAgentsAnswer
  | AdminHealthAnswer
  | AdminStorageAnswer
  | AdminChanges

export type AdminServiceAsk =
  | { readonly view: "health"; readonly service: keyof AdminHealthServices }
  | ({ readonly view?: undefined; readonly hideTeam: boolean } & (
      | { readonly service: keyof AdminOverviewServices; readonly email?: undefined; readonly days: AdminPeriod }
      | { readonly service: "agents"; readonly email?: undefined; readonly days: AdminPeriod }
      | { readonly service: keyof AdminPersonServices; readonly email: string }
      | { readonly service: "storage"; readonly email?: undefined }
      | { readonly service: "feedback-links"; readonly email?: undefined }
    ))

function build() {
  const hideTeam = z.boolean()
  const days = z.literal(adminPeriods).default(adminDefaultPeriod)
  return z.union([
    z.strictObject({
      service: z.enum(["sentry", "posthog", "visits", "github", "intercom", "linear"]),
      hideTeam,
      days,
    }),
    z.strictObject({ service: z.literal("agents"), hideTeam, days }),
    z.strictObject({ service: z.enum(["sentry", "posthog", "intercom", "linear"]), hideTeam, email: emailInput }),
    z.strictObject({ service: z.enum(adminHealthServices), view: z.literal("health") }),
    z.strictObject({ service: z.enum(["storage", "feedback-links"]), hideTeam }),
  ])
}

let built: ReturnType<typeof build> | undefined

function readAdminServiceAsk(raw: unknown) {
  const parsed = (built ??= build()).safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
}

export function readOverviewService<Name extends keyof AdminOverviewServices>(name: Name, raw: unknown) {
  const parsed = adminServiceShapes().overview[name].safeParse(raw)
  return parsed.success ? (parsed.data as AdminOverviewServices[Name]) : undefined
}

export function readPersonService<Name extends keyof AdminPersonServices>(name: Name, raw: unknown) {
  const parsed = adminServiceShapes().person[name].safeParse(raw)
  return parsed.success ? (parsed.data as AdminPersonServices[Name]) : undefined
}

export const adminServiceRoute = { path: adminDataPaths.service, method: "POST", read: readAdminServiceAsk } as const
