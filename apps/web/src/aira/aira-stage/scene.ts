export type Mood = "home" | "think" | "write" | "work" | "check" | "ask" | "lost" | "done" | "stopped" | "failed"

type SceneRow = { readonly key: string; readonly state: "planned" | "checking" | "done" | "left" }

export type Scene = {
  readonly mood: Mood
  readonly requests: number
  readonly opening: string
  readonly asked: string
  readonly draft: string
  readonly rows: readonly SceneRow[]
}

type Job = "think" | "write" | "ask" | "lost" | "done" | "stopped" | "failed"
export type Cue =
  | { readonly act: "settle" | "hello" | "type" | Job }
  | { readonly act: "catch"; readonly text: string }
  | { readonly act: "work" | "check"; readonly row: number }
  | { readonly act: "send"; readonly row: number; readonly last: boolean }

const over: ReadonlySet<Mood> = new Set(["home", "done", "stopped", "failed"])
export const isWorking = ({ mood }: Scene) => !over.has(mood)

export const activeRow = ({ rows }: Scene) => {
  const checking = rows.findIndex(({ state }) => state === "checking")
  return checking >= 0 ? checking : rows.findIndex(({ state }) => state === "planned")
}

const sameChat = (before: Scene, after: Scene) =>
  after.requests >= before.requests && (before.requests === 0 || before.opening === after.opening)

function moodCue(scene: Scene): Cue {
  switch (scene.mood) {
    case "home":
      return { act: "hello" }
    case "work":
    case "check":
      return { act: scene.mood, row: activeRow(scene) }
    default:
      return { act: scene.mood }
  }
}

export function cuesBetween(before: Scene, after: Scene): readonly Cue[] {
  const sent = after.requests === before.requests + 1 && isWorking(after)
  if (!sameChat(before, after) || (after.requests > before.requests && !sent))
    return [{ act: after.mood === "home" ? "hello" : "settle" }]
  const cues: Cue[] = []
  if (sent) cues.push({ act: "catch", text: after.asked })
  else if (after.draft !== before.draft && (!isWorking(after) || after.mood === "ask")) cues.push({ act: "type" })
  const wasDone = new Set(before.rows.flatMap(({ key, state }) => (state === "done" ? [key] : [])))
  const finished = after.rows.findLastIndex(({ key, state }) => state === "done" && !wasDone.has(key))
  if (finished >= 0 && !sent) cues.push({ act: "send", row: finished, last: activeRow(after) < 0 })
  const moved = after.mood !== before.mood || activeRow(after) !== activeRow(before)
  if (sent ? after.mood !== "think" : moved) cues.push(moodCue(after))
  return cues
}
