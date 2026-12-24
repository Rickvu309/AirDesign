import * as z from "zod/v4"
import { adminPeriodShape } from "./admin-shapes.js"
import { adminSource, type AdminSource } from "./admin-source.js"

function build() {
  const count = z.number().int().nonnegative()
  const agent = z.string().max(120)
  const counted = {
    calls: count,
    refused: count,
    share: z.number().min(0).max(1).nullable(),
  }
  const compared = { ...counted, before: z.strictObject(counted).nullable() }
  const use = z.strictObject({
    ...compared,
    used: z.strictObject({ total: count, agents: z.array(z.strictObject({ agent, used: count })).max(50) }).nullable(),
    agents: z.array(z.strictObject({ agent, ...compared })).max(50),
    tools: z.array(z.strictObject({ tool: agent, ...compared })).max(50),
    refusals: z
      .array(
        z.strictObject({
          code: z.string().max(40),
          words: z.string().max(200),
          count,
          before: count.nullable(),
          agents: z.array(agent).max(5),
        }),
      )
      .max(60),
  })
  return {
    use,
    service: adminSource(use),
    page: z.strictObject({
      at: z.iso.datetime(),
      period: adminPeriodShape(),
      hideTeam: z.boolean(),
      hidden: count,
      connected: z.strictObject({
        total: count,
        agents: z.array(z.strictObject({ agent, people: count })).max(50),
      }),
    }),
  }
}

let built: ReturnType<typeof build> | undefined
const shapes = () => (built ??= build())
type Shapes = ReturnType<typeof build>

export type AdminAgents = z.infer<Shapes["page"]>
export type AdminAgentUse = z.infer<Shapes["use"]>
export type AdminAgentsAnswer = AdminAgents & { readonly posthog: AdminSource<AdminAgentUse> }

export function readAdminAgents(raw: unknown): AdminAgents | undefined {
  const parsed = shapes().page.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}

export function readAgentsService(raw: unknown): AdminSource<AdminAgentUse> | undefined {
  const parsed = shapes().service.safeParse(raw)
  return parsed.success ? parsed.data : undefined
}
