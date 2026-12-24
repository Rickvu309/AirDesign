import type { AdminAgents, AdminAgentUse, AdminSource } from "@airdesign/catalog"
import { sampleOverview } from "./admin-sample"
import type { AdminService } from "./admin-services"

type AgentUse = AdminService<AdminSource<AdminAgentUse>>

function served(source: AgentUse["source"]): AgentUse {
  return { source, again: () => undefined }
}

function counted(calls: number, refused: number) {
  return { calls, refused, share: calls < 20 ? null : refused / calls }
}

function compared(now: readonly [number, number], before: readonly [number, number]) {
  return { ...counted(...now), before: counted(...before) }
}

export const sampleAgents: AdminAgents = {
  at: sampleOverview.at,
  period: sampleOverview.period,
  hideTeam: true,
  hidden: sampleOverview.hidden,
  connected: {
    total: 7,
    agents: [
      { agent: "Claude", people: 3 },
      { agent: "Claude Code", people: 2 },
      { agent: "Codex", people: 2 },
    ],
  },
}

export const sampleAgentUse: AgentUse = served({
  state: "live",
  link: "https://posthog.example.com/project/1",
  data: {
    ...compared([412, 31], [303, 17]),
    used: {
      total: 4,
      agents: [
        { agent: "Claude", used: 2 },
        { agent: "Claude Code", used: 1 },
        { agent: "Codex", used: 1 },
      ],
    },
    agents: [
      { agent: "Aira", ...compared([218, 12], [184, 8]) },
      { agent: "Claude", ...compared([134, 14], [61, 2]) },
      { agent: "Claude Code", ...compared([58, 4], [0, 0]) },
      { agent: "Codex", ...compared([2, 1], [52, 4]) },
      { agent: "Gemini", ...compared([0, 0], [6, 3]) },
    ],
    tools: [
      { tool: "airdesign_execute", ...compared([251, 31], [196, 17]) },
      { tool: "airdesign_read_skill", ...compared([92, 0], [71, 0]) },
      { tool: "airdesign_stop_run", ...compared([48, 0], [30, 0]) },
      { tool: "airdesign_get_app_state", ...compared([21, 0], [6, 0]) },
    ],
    refusals: [
      {
        code: "field",
        words: "Sent a field that is missing, unknown or in the wrong form",
        count: 17,
        before: 9,
        agents: ["Claude", "Aira", "Claude Code"],
      },
      { code: "script", words: "Its script failed or ran too long", count: 9, before: 0, agents: ["Aira", "Codex"] },
      {
        code: "run-fenced",
        words: "Kept working in a run that had stopped",
        count: 5,
        before: 5,
        agents: ["Claude Code", "Aira"],
      },
      { code: "dead", words: "Named a layer, slide or page that is not in the file", count: 0, before: 2, agents: [] },
      { code: "stale", words: "The file changed while the call ran", count: 0, before: 1, agents: [] },
    ],
  },
})

export const sampleAgentUseWaiting: AgentUse = served({ state: "waiting" })
export const sampleAgentUseOff: AgentUse = served({
  state: "off",
  settings: ["POSTHOG_READ_KEY", "POSTHOG_PROJECT_ID"],
})
export const sampleAgentUseUnreachable: AgentUse = served({
  state: "unreachable",
  reason: "slow",
  worked: "2026-12-23T01:10:00Z",
})

export const sampleAgentsEmpty: AdminAgents = { ...sampleAgents, hidden: 0, connected: { total: 0, agents: [] } }
export const sampleAgentUseEmpty: AgentUse = served({
  state: "live",
  data: { ...compared([0, 0], [0, 0]), used: { total: 0, agents: [] }, agents: [], tools: [], refusals: [] },
})
