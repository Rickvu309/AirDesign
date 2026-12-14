import { summaryMost } from "@airdesign/catalog"

export function summaryCut(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || !("summary" in raw) || typeof raw.summary !== "string") return raw
  const label = [...raw.summary.trim()]
  return label.length > summaryMost ? { ...raw, summary: label.slice(0, summaryMost).join("") } : raw
}
