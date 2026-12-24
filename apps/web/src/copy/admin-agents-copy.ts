import type { ExportFormat } from "@airdesign/catalog"
import { adminCopy, adminPeriodName } from "./admin-copy"

const noEarlier = "No earlier data"

type Counted = { readonly calls: number; readonly refused: number; readonly share: number | null }

export const adminAgentsCopy = {
  calls: "Agent tool calls",
  refused: "Refused",
  connected: "Connected agents",
  callsTitle: "Calls by agent",
  refusalsTitle: "Why calls were refused",
  toolsTitle: "Tools by use",
  agent: "Agent",
  tool: "Tool",
  callsColumn: "Calls",
  before: "Before",
  people: "People",
  used: "Used",
  noCalls: "No agent tool calls in this period or the one before.",
  noRefusals: "Nothing was refused in this period or the one before.",
  noAgents: "No one has connected an agent yet.",
  usedUnknown: "Use not known yet",
} as const

const formatNames = { pdf: "PDF", pptx: "PowerPoint", png: "PNG" } as const satisfies Record<ExportFormat, string>

export function adminFormats(formats: readonly { readonly format: ExportFormat; readonly count: number }[]): string {
  return formats.map((each) => `${each.count} ${formatNames[each.format]}`).join(", ")
}

export function adminCallsBefore(before: Counted | null, days: number): string {
  if (before === null) return noEarlier
  const { calls } = before
  return calls === 0 ? `none in the ${adminPeriodName(days)} before` : `${calls} in the ${adminPeriodName(days)} before`
}

export function adminRefusedShare(counted: Counted): string {
  if (counted.calls === 0) return adminCopy.none
  if (counted.share === null) return `${counted.refused} of ${counted.calls}`
  if (counted.refused > 0 && counted.share < 0.01) return "<1%"
  if (counted.refused < counted.calls && counted.share > 0.99) return ">99%"
  return `${Math.round(counted.share * 100)}%`
}

export function adminRefusedBasis(counted: Counted): string {
  if (counted.calls === 0) return "no calls"
  return counted.share === null ? "too few calls" : `${counted.refused} of ${counted.calls}`
}

export function adminRefusedBefore(counted: Counted | null): string {
  return counted === null || counted.calls === 0 ? "" : `, ${adminRefusedShare(counted)} before`
}

export function adminRefusalChange(count: number, before: number | null): string {
  if (before === null) return ""
  if (before === 0) return "new"
  if (count === before) return "same as before"
  return `${count > before ? "up" : "down"} from ${before}`
}

export function adminUsedOf(used: number, days: number): string {
  return `${used} used in ${adminPeriodName(days)}`
}

export function adminNotTold(source: string): string {
  return `No answer from ${source}`
}
