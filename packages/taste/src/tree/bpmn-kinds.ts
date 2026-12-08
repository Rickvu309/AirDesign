const events = {
  start: { stage: "start", mark: null },
  "timer start": { stage: "start", mark: "clock" },
  "message start": { stage: "start", mark: "envelope" },
  timer: { stage: "intermediate", mark: "clock" },
  "message catch": { stage: "intermediate", mark: "envelope" },
  "message throw": { stage: "intermediate", mark: "sent envelope" },
  end: { stage: "end", mark: null },
  "message end": { stage: "end", mark: "sent envelope" },
} as const

export const eventKinds = Object.keys(events) as (keyof typeof events)[]
export const gatewayKinds = ["exclusive", "parallel"] as const
export const processKinds = ["task", ...eventKinds, ...gatewayKinds] as const
export type ProcessKind = (typeof processKinds)[number]

export function eventOf(kind: ProcessKind) {
  if (kind === "task" || kind === "exclusive" || kind === "parallel") return undefined
  return events[kind]
}
