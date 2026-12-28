const said = {
  pressed: (thing: string) => `${thing} pressed`,
  closer: (thing: string) => `Closer on ${thing}`,
  back: () => "Back to all",
  types: (thing: string) => `${thing} is typed`,
  counts: (thing: string) => `${thing} counts`,
  changes: (thing: string) => `${thing} changes`,
  comes: (thing: string) => `${thing} comes in`,
  leaves: (thing: string) => `${thing} leaves`,
  moves: (thing: string) => `${thing} moves`,
} as const
type Happens = keyof typeof said
const tenths = (seconds: number) => Math.floor(seconds * 10 + 1e-6) / 10
const lasts = (seconds: number) => (tenths(seconds) === 1 ? "1 second" : `${String(tenths(seconds))} seconds`)
const follow = "It still has to be easy to follow."

export const filmTimeCopy = {
  lasts,
  short: (seconds: number) => `${tenths(seconds).toFixed(1)} s`,
  mark: (seconds: number) =>
    seconds < 60
      ? `${String(seconds)} s`
      : `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`,
  happens: (kind: Happens, thing: string | undefined) =>
    thing !== undefined
      ? (said[kind] as (thing: string) => string)(thing)
      : kind === "back"
        ? said.back()
        : kind === "closer"
          ? "Closer"
          : undefined,
  quoted: (words: string) => `“${words}”`,
  length: "Length",
  limit: "Any shorter and it gets too fast to follow.",
  askAira: "Ask Aira to make it shorter",
  shorterShot: (name: string, seconds: number) => `Make “${name}” shorter. It takes ${lasts(seconds)} now. ${follow}`,
  shorterVideo: (seconds: number) => `Make the video shorter. It takes ${lasts(seconds)} now. ${follow}`,
}
