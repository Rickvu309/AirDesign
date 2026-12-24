import type { AiraChat, AiraExchange } from "@/aira/aira-chat"
import type { ReplyActivity } from "@/aira/aira-activity"
import { type Mood, type Scene } from "@/aira/aira-stage/scene"

function workingMood({ run }: AiraExchange, activity: ReplyActivity | undefined, answering: boolean): Mood {
  if (answering) return "ask"
  if (activity?.phase === "tool") return "work"
  if (activity?.phase === "reconnecting") return "lost"
  if (run?.rows.some(({ state }) => state === "checking") === true) return "check"
  if (run?.rows.some(({ state }) => state === "planned") === true) return "work"
  return activity?.phase === "writing" ? "write" : "think"
}

function moodOf(last: AiraExchange | undefined, activity: ReplyActivity | undefined, answering: boolean): Mood {
  switch (last?.end) {
    case undefined:
      return "home"
    case "working":
      return workingMood(last, activity, answering)
    case "done":
      return "done"
    case "stopped":
    case "undone":
      return "stopped"
    default:
      return "failed"
  }
}

export function airaScene(
  { exchanges }: AiraChat,
  activity: ReplyActivity | undefined,
  answering: boolean,
  draft: string,
): Scene {
  const last = exchanges.at(-1)
  return {
    mood: moodOf(last, activity, answering),
    requests: exchanges.length,
    opening: exchanges[0]?.asked ?? "",
    asked: last?.asked ?? "",
    draft,
    rows: last?.run?.rows ?? [],
  }
}
