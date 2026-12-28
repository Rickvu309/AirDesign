const alone = /(?:ss|us|is)$|^(?:canvas|atlas|lens|news|series)$/iu
const isMany = (thing: string) => {
  const last = thing.split(/ of /iu)[0]!.split(/\s+/u).at(-1)!
  return !thing.startsWith("“") && /[a-z]s$/iu.test(last) && !alone.test(last)
}
const does = (thing: string, one: string, many: string) => `${thing} ${isMany(thing) ? many : one}`

const said = {
  pressed: (thing: string) => `${thing} pressed`,
  closer: (thing: string) => `Closer on ${thing}`,
  back: () => "Back to all",
  types: (thing: string) => does(thing, "is typed", "are typed"),
  counts: (thing: string) => does(thing, "counts", "count"),
  changes: (thing: string) => does(thing, "changes", "change"),
  comes: (thing: string) => does(thing, "comes in", "come in"),
  leaves: (thing: string) => does(thing, "leaves", "leave"),
  moves: (thing: string) => does(thing, "moves", "move"),
} as const
type Happens = keyof typeof said
const nameless: Readonly<Record<Happens, string>> = {
  pressed: "Pressed",
  closer: "Closer",
  back: said.back(),
  types: "Is typed",
  counts: "Counts",
  changes: "Changes",
  comes: "Comes in",
  leaves: "Leaves",
  moves: "Moves",
}
const tenths = (seconds: number) => `${Math.abs(seconds).toFixed(1)} s`

export const filmMomentsCopy = {
  happens: (kind: Happens, thing: string | undefined) =>
    thing === undefined ? nameless[kind] : (said[kind] as (thing: string) => string)(thing),
  quoted: (words: string) => `“${words}”`,
  moved: (seconds: number) =>
    Math.abs(seconds) < 0.05 ? undefined : `${tenths(seconds)} ${seconds < 0 ? "earlier" : "later"}`,
  takes: (seconds: number) => `Takes ${tenths(seconds)}`,
  time: (words: string) => `Time of ${words}`,
  stops: {
    start: "The shot starts here.",
    end: "The shot ends here. Make it longer for more room.",
    first: "What comes before it needs this room.",
    next: "What comes after it needs this room.",
    read: "The words need this time to be read.",
    follow: "Any quicker and it gets too fast to follow.",
  },
} as const
