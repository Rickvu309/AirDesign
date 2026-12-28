import type { FilmShape } from "@airdesign/doom"

const tall = "instagram|insta|ig|tik ?tok|reels?|(?:youtube|yt) shorts?|stories"
const wide = "web ?site|web ?page|landing page|home ?page|x|twitter|you ?tube(?! shorts?)|linked ?in|product ?hunt"
const whose = "(?:(?:an?|my|our|the|your)\\s+)?"
const piece = "(?:video|clip|film|ad|ads|post|reel|story|stories|teaser|promo|launch|cut|version|one|format|mode|shape)"
const makers =
  "(?!\\s+(?:editor|coaching|app|tool|maker|platform|software|calls?|chats?|meetings?|scheduler|downloader)\\b)"
const goesOn =
  "about|with|of|please|and|or|to|that|where|showing|in|at|by|on|this|today|tomorrow|tonight|next|soon|page|profile|feed|day"
const end = `(?=$|\\s+(?:${piece}|${goesOn})(?![\\w-])${makers})`
const opens =
  "(?:^|\\b(?:an?|the|my|our|one|make|need|want|as|for|new|short|quick|cool|first|\\d+ ?s(?:ec|econds?)?)\\s+)"
const mine = "\\b(?:i'll|we'll|i can|we can|want to|going to|need to)\\s+(?:post|share|put|publish|run|show)\\b"

type Look = readonly [FilmShape, RegExp]

const made: readonly Look[] = [
  ["tall", new RegExp(`${opens}(?:${tall})\\s+${piece}(?![\\w-])${makers}`, "u")],
  [
    "tall",
    /\b(?:make|need|want|do|create|into)(?: me| us)? an? (?:tik ?tok|insta(?:gram)?)(?=$|\s(?:for|about|of|with|from|where)\b)/u,
  ],
  ["tall", /(?:^|\b(?:an?|make|one)\s+)reel(?![\w-])/u],
  ["tall", /\bshorts? for you ?tube\b/u],
  ["wide", new RegExp(`${opens}(?:${wide})\\s+${piece}(?![\\w-])${makers}`, "u")],
]
const posted: readonly Look[] = [
  ["tall", new RegExp(`${mine}.{0,40}\\s(?:on|to|in)\\s+${whose}(?:${tall})${end}`, "u")],
  ["tall", new RegExp(`(?:^|\\s)đăng.{0,40}\\s(?:lên|trên)\\s+(?:${tall})${end}`, "u")],
  ["wide", new RegExp(`${mine}.{0,40}\\s(?:on|to|in)\\s+${whose}(?:${wide})${end}`, "u")],
]
const meant: readonly Look[] = [
  ["tall", new RegExp(`(?:^|\\s)(?:for|cho|as)\\s+${whose}(?:${tall})${end}`, "u")],
  ["wide", new RegExp(`(?:^|\\s)(?:for|cho|as)\\s+${whose}(?:${wide})${end}`, "u")],
]
const alone = new RegExp(`^\\W*(?:${tall})(?: please)?\\W*$`, "u")

const asks = /\b(?:video|clip|film|ad|something|teaser|promo|launch|one|it|this|make|need|want|post|spot|làm)\b/u
const told =
  /\b(?:that|which|who|it) \w+s\b|\b(?:posts|captions|messages|orders|comments|analytics|scheduler|inbox|tool|dms|content|followers|ads|sales)$/u

const uprights = "upright|vertical|portrait|tall|9\\s?[:x]\\s?16"
const squares = "square|1\\s?:\\s?1"
const wides = "landscape|wide ?screen|16\\s?[:x]\\s?9"
const sized = `(?:${uprights}|${squares}|${wides})`
const before = "(?:^|[.,;:\\n]|\\b(?:it|in|as|but|be|to|into|video))\\s*"
const after = `\\s*(?:$|[.,;:!?\\n]|please\\b|for\\b|and (?:an? )?${sized})`
const drawn: readonly Look[] = [
  ["tall", new RegExp(`\\b(?:${uprights}) ${piece}(?![\\w-])${makers}|${before}(?:${uprights})${after}`, "u")],
  ["tall", /\b1080\s?x\s?1920\b|\bvideo dọc(?!\p{L})/u],
  ["square", new RegExp(`\\b(?:${squares}) ${piece}(?![\\w-])${makers}|${before}(?:${squares})${after}`, "u")],
  ["square", /\b1080\s?x\s?1080\b|\bvideo vuông(?!\p{L})/u],
  ["wide", new RegExp(`\\b(?:${wides}) ${piece}(?![\\w-])${makers}|${before}(?:${wides})${after}`, "u")],
  ["wide", /\b1920\s?x\s?1080\b|\bvideo ngang(?!\p{L})/u],
]
const second: readonly Look[] = [
  ["tall", new RegExp(`\\band (?:an? )?(?:${uprights})\\b`, "u")],
  ["square", new RegExp(`\\band (?:an? )?(?:${squares})\\b`, "u")],
  ["wide", new RegExp(`\\band (?:an? )?(?:${wides})\\b`, "u")],
]

const refused = new RegExp(
  `\\b(?:not|no|don't|never|without|isn't)\\b(?: \\w+){0,3}? ${sized}(?![\\w-])(?: ${piece}(?![\\w-]))?`,
  "gu",
)
const source = new RegExp(
  `\\b(?:from|turn|convert|change|resize|reformat|cut)(?: (?:this|my|our|the|an?))+ ${sized} ${piece}(?![\\w-])`,
  "gu",
)

const only = (shapes: readonly FilmShape[]) => (new Set(shapes).size === 1 ? shapes[0] : undefined)
const seen = (looks: readonly Look[], text: string) =>
  looks.flatMap(([shape, look]) => (look.test(text) ? [shape] : []))

function placed(part: string): readonly FilmShape[] {
  return meant.flatMap(([shape, look]) => {
    const at = look.exec(part)
    const lead = at === null ? "" : part.slice(0, at.index).trim()
    return at === null || (lead !== "" && (!asks.test(lead) || told.test(lead))) ? [] : [shape]
  })
}

export function shapeAsked(words: string, isPicked = false): FilmShape | undefined {
  const whole = words
    .replace(/(?<=[a-z,] )Square\b/gu, "")
    .normalize("NFC")
    .toLowerCase()
    .replaceAll("\u2019", "'")
  const said = whole.replaceAll(refused, " ").replaceAll(source, " ")
  const named = seen(drawn, said)
  if (named.length > 0) return only([...named, ...seen(second, said)])
  if (isPicked || whole.search(refused) >= 0) return undefined
  if (alone.test(said)) return "tall"
  const parts = said.split(/[.!?,;:()\n\u2013\u2014]+/u).map((part) => part.trim())
  for (const looks of [made, posted]) {
    const shapes = parts.flatMap((part) => seen(looks, part))
    if (shapes.length > 0) return only(shapes)
  }
  return only(parts.flatMap(placed))
}
