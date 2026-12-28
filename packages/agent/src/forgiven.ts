import { summaryMost } from "@airdesign/catalog"

type Sent = { readonly runId?: unknown; readonly summary?: unknown }

function cut({ summary }: Sent): Sent {
  if (typeof summary !== "string") return {}
  const label = [...summary.trim()]
  return label.length > summaryMost ? { summary: label.slice(0, summaryMost).join("") } : {}
}

export function forgiven(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw
  const { runId, ...rest }: Sent = raw
  return { ...(runId === "" || runId === undefined ? rest : raw), ...cut(raw) }
}
