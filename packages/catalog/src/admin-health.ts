import * as z from "zod/v4"
import { adminLink, adminSource } from "./admin-source.js"
import { fieldRefusal } from "./wire.js"

export const adminHealthServices = ["sentry", "posthog", "github", "intercom", "linear"] as const
export const adminDelayDays = 14

function build() {
  const when = z.iso.datetime()
  const count = z.number().int().nonnegative()
  const milliseconds = count
  const link = adminLink()
  const commit = z.string().regex(/^[0-9a-f]{40}$/)
  const answers = z.strictObject({})

  const issue = z.strictObject({
    title: z.string().max(200),
    where: z.string().max(200),
    project: z.string().max(120),
    events: count,
    people: count,
    first: when,
    seen: when,
    sinceDeploy: z.boolean(),
    link,
  })
  const deploy = z.strictObject({ commit, at: when, state: z.enum(["live", "running", "failed"]), link })

  return {
    ask: z.strictObject({}),
    health: z.strictObject({
      at: when,
      version: z.string().max(40),
      commit: commit.nullable(),
      started: when,
    }),
    services: {
      sentry: adminSource(
        z.strictObject({
          since: when,
          from: z.enum(["deploy", "start"]),
          sinceDeploy: count,
          older: count,
          issues: z.array(issue).max(5),
        }),
      ),
      posthog: adminSource(
        z.strictObject({
          days: z
            .array(
              z.strictObject({
                day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
                longest: milliseconds.nullable(),
                held: count,
              }),
            )
            .max(adminDelayDays),
          pauses: z
            .array(
              z.strictObject({
                at: when,
                lasted: milliseconds,
                route: z.string().max(120),
                tool: z.string().max(120).nullable(),
              }),
            )
            .max(5),
        }),
      ),
      github: adminSource(z.strictObject({ live: deploy.nullable(), newest: deploy.nullable() })),
      intercom: adminSource(answers),
      linear: adminSource(answers),
    },
  }
}

let built: ReturnType<typeof build> | undefined
const shapes = () => (built ??= build())
type Shapes = ReturnType<typeof build>

export type AdminHealth = z.infer<Shapes["health"]>
export type AdminHealthServices = { [Name in keyof Shapes["services"]]: z.infer<Shapes["services"][Name]> }
export type AdminHealthAnswer = AdminHealth & AdminHealthServices

export function readAdminHealth(raw: unknown): AdminHealth | undefined {
  const parsed = shapes().health.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}

export function readHealthService<Name extends keyof AdminHealthServices>(name: Name, raw: unknown) {
  const parsed = shapes().services[name].safeParse(raw)
  return parsed.success ? (parsed.data as AdminHealthServices[Name]) : undefined
}

export function readAdminHealthAsk(raw: unknown) {
  const parsed = shapes().ask.safeParse(raw)
  return parsed.success ? { ok: true as const } : fieldRefusal
}
