const list = (words: string) => new Set(words.normalize("NFC").split(" "))

const nouns = list("video videos vid vids reel reels tiktok tiktoks clip clips film movie animation phim")

const sameAs = [
  ["tik tok", "tiktok"],
  ["thiết kế", "design"],
  ["thiet ke", "design"],
  ["how-to video", "video"],
  ["how to video", "video"],
  ["youtube short", "youtube video"],
  ["put together", "make"],
  ["looking for", "want"],
] as const

const greetings = list("hi hello hey aira please pls ok okay so chào chao em nhé nhe")

const ones = list("a an one me us một mot 1")
const opening = list(
  "a i we you d m s can could would will please just now also then and like to want need help me us let lets love " +
    "bạn ban ơi oi có thể the làm lam tạo tao cần can muốn muon mình minh tôi toi tớ chúng chung ta giúp giup hãy hay nhờ nho cho team shop",
)
const offering = list("can could would will")
const wishing = list("need want get")
const saying = list("i we")
const asking = list("make create design generate build produce give need want get shoot animate")
const askingOfOne = list("cut edit record film do have")
const wishingInVietnamese = list("cần can muốn muon")
const wishedInVietnamese = list("một mot 1 có co cái cai đoạn doan ngay ngắn ngan short tiktok video clip")
const askingInVietnamese = list("làm lam tạo tao cần can muốn muon dựng dung quay cho")
const themselves = list("mình minh tôi toi em tớ to chúng chung")

const changing = list("turn convert transform change repurpose remake make biến bien chuyển chuyen")
const telling = list("tell introduce summarize summarise present explain show animate")
const changedInto = list("into to as thành thanh sang")

const parting = list(
  "about for of on in into to as with from that than how why what when where who which whose and or vs with versus plan plans " +
    "report reports deck decks slide slides presentation poster posters flyer flyers page pages brochure card invitation strategy " +
    "script scripts workshop quiz website app kịch kich kế ke chiến chien báo bao về ve chèn chen thiệp thiep áp phích phich " +
    "rơi roi trên tren cách cach quy trinh trình",
)

const goesOnAlone = list(
  "about for of showing explaining introducing announcing celebrating tour teaser trailer please cho về ve giới gioi quảng " +
    "quang ra ngắn ngan hướng huong tuyển tuyen chúc chuc đám dam khai",
)
const goesOn = new Set([
  ...goesOnAlone,
  ...list(
    "that where which with to from in by on using like and so clip we i our my based asap ever out dài dai trên tren từ tu của cua mời moi",
  ),
])

const kinds = list(
  "ad ads advert commercial series story message greeting invitation resume intro announcement presentation",
)
const fields = list("business marketing sales education beginners brands creators")
const topicsInVietnamese = list("là chiến kế kịch hosting marketing call game tháng")
const doing = /ing$/u
const notDoing = list("marketing editing training conferencing streaming hosting pricing meeting hiring onboarding")
const files = list("deck slide slides presentation poster flyer post story brochure card pager proposal trình trinh áp")
const ownTelling = list("i we our my this here")
const spokenInVietnamese = /[^\p{ASCII}]/u

const mostBetween = 5
const mostDescribing = 4

type Clause = { readonly words: readonly string[]; readonly ended: boolean; readonly labels: boolean }

function clausesOf(text: string): readonly Clause[] {
  const said = sameAs.reduce((now, [words, same]) => now.replaceAll(words, same), text.normalize("NFC").toLowerCase())
  return said
    .split(/(?<=[.!?,;:](?=\s|$)|\n|\s-\s)/u)
    .map((clause) => ({
      words: clause.split(/[^\p{L}\p{M}\p{N}]+/u).filter((word) => word !== ""),
      ended: !clause.endsWith(","),
      labels: clause.endsWith(":"),
    }))
    .filter(({ words }) => words.length > 0)
}

function namesOne(words: readonly string[], noun: number, isVietnamese: boolean): boolean {
  const next = kinds.has(words[noun + 1] ?? "") ? noun + 2 : noun + 1
  const word = words[next]
  if (word === undefined) return true
  if (isVietnamese) return !topicsInVietnamese.has(word)
  if (word === "for" && fields.has(words[next + 1] ?? "")) return false
  return goesOn.has(word) || spokenInVietnamese.test(word) || (doing.test(word) && !notDoing.has(word))
}

function saysItThemselves(words: readonly string[], verb: number): boolean {
  const last = words[verb - 1] ?? ""
  const beforeLast = words[verb - 2] ?? ""
  if (last === "you") return offering.has(beforeLast)
  if (last === "to") return verb > 1
  if (saying.has(last)) return wishing.has(words[verb]!)
  return last !== "help" && !(offering.has(last) && verb > 1 && !askingInVietnamese.has(last))
}

const isFree = (between: readonly string[]) =>
  between.length <= mostBetween && !between.some((word) => parting.has(word))

function isAsked(words: readonly string[], opened: number, noun: number): boolean {
  for (let verb = Math.max(0, noun - mostBetween - 1); verb < noun; verb += 1) {
    const word = words[verb]!
    const isTheirWish = wishing.has(word) && saying.has(words[verb - 1] ?? "") && words[verb - 2] === "and"
    if (verb > opened && !isTheirWish) continue
    const next = words[verb + 1]!
    const between = words.slice(verb + 1, noun)
    const isVietnamese =
      askingInVietnamese.has(word) &&
      (word !== "cho" || themselves.has(next)) &&
      (!wishingInVietnamese.has(word) || between.every((each) => wishedInVietnamese.has(each)))
    const isEnglish = asking.has(word) || (askingOfOne.has(word) && ones.has(next))
    if (!isVietnamese && !(isEnglish && saysItThemselves(words, verb))) continue
    if (isFree(between) && namesOne(words, noun, isVietnamese)) return true
  }
  return false
}

function isChangedInto(words: readonly string[], opened: number, noun: number): boolean {
  const near = Math.max(1, noun - mostBetween - 1)
  const into = words.slice(near, noun).findLastIndex((word) => changedInto.has(word) || word === "in") + near
  if (into < near || !isFree(words.slice(into + 1, noun)) || !namesOne(words, noun, false)) return false
  return words
    .slice(0, Math.min(opened + 1, into))
    .some(
      (word, at) =>
        (telling.has(word) ||
          (changing.has(word) && words[into] !== "in" && (word !== "make" || words[into] === "into"))) &&
        saysItThemselves(words, at),
    )
}

function isNamedAlone(words: readonly string[], ended: boolean, noun: number): boolean {
  if (noun > mostDescribing) return false
  const before = words.slice(0, noun)
  const next = words[noun + 1]
  const isDescribed = before.every(
    (word) =>
      ones.has(word) ||
      word === "đoạn" ||
      (/^[a-z0-9]+$/u.test(word) && !parting.has(word) && !asking.has(word) && !askingInVietnamese.has(word)),
  )
  if (!isDescribed) return false
  if (next === undefined) return ended || before.length > 0
  const isOne = ones.has(before[0] ?? "")
  return (
    (isOne || goesOnAlone.has(next) || kinds.has(next)) &&
    namesOne(words, noun, goesOnAlone.has(next) && next !== "for")
  )
}

export function asksForVideo(text: string): boolean {
  let isFirst = true
  let begun: readonly string[] = []
  for (const { words: said, ended, labels } of clausesOf(text)) {
    const first = said.findIndex((word) => !greetings.has(word))
    if (first === -1) continue
    const words = [...begun, ...said.slice(first)]
    const other = words.findIndex((word) => !opening.has(word))
    const opened = other === -1 ? words.length : other
    for (const [at, word] of words.entries())
      if (
        nouns.has(word) &&
        (isAsked(words, opened, at) || isChangedInto(words, opened, at) || (isFirst && isNamedAlone(words, ended, at)))
      )
        return true
    if (isFirst && (labels || !ownTelling.has(words[0]!)) && words.some((word) => files.has(word))) return false
    begun = !ended && ones.has(words[0]!) && words.length <= mostDescribing ? words : []
    isFirst = begun.length > 0
  }
  return false
}
