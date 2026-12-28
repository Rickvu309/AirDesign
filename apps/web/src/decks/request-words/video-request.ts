const list = (words: string) => new Set(words.normalize("NFC").split(" "))

const nouns = list("video videos vid vids reel reels tiktok tiktoks clip clips film movie animation phim")

const sameAs = [
  ["tik tok", "tiktok"],
  ["thiết kế", "design"],
  ["thiet ke", "design"],
  ["how-to video", "video"],
  ["how to video", "video"],
  ["youtube short", "youtube video"],
] as const

const greetings = list("hi hello hey aira please ok okay so chào chao bạn ban ơi oi em nhé nhe")

const ones = list("a an one me us một mot 1")
const asking = list("make create design generate build produce give need want get shoot animate")
const askingOfOne = list("cut edit record film do")
const askingInVietnamese = list("làm lam tạo tao cần can muốn muon dựng dung quay")
const beforeVietnamese = list(
  "design có thể làm lam tạo tao cần can muốn muon mình minh tôi toi tớ to chúng chung ta giúp giup hãy hay nhờ nho cho team shop",
)
const wishing = list("need want")
const notAsked = list("how why what when who that which we they you people teams brands companies founders to")
const offering = list("can could would will")

const changing = list("turn convert transform change repurpose remake make biến bien chuyển chuyen")
const changedInto = list("into to as thành thanh sang")

const parting = list(
  "about for of on in into as with from that than how why what when and or vs with versus plan plans report reports deck decks " +
    "slide slides poster posters flyer flyers page pages strategy script scripts kịch kich kế ke chiến chien báo bao về ve",
)

const adverts = list("ad ads advert")

const goesOnAlone = list(
  "about for of showing explaining introducing announcing celebrating ad ads advert tour teaser trailer cho về ve giới gioi quảng " +
    "quang ra ngắn ngan hướng huong tuyển tuyen chúc chuc đám dam",
)
const goesOn = new Set([
  ...goesOnAlone,
  ...list(
    "that where which with to from in by on using like and so please clip dài dai khai trên tren từ tu của cua mời moi",
  ),
])

const topics = list(
  "campaign campaigns business company sales strategy performance results per call calls conference conferencing game games " +
    "marketing plan plans calendar content editor editors editing app apps platform platforms streaming player tool tools " +
    "software team budget budgets report reports analytics production agency shop interview interviews trends trend users vs " +
    "versus is are was has will script scripts brief storyboard outline proposal policy guide course training surveillance card " +
    "cards section views spend costs review reviews audit metrics engagement algorithm deck decks slide slides comparison " +
    "presentation poster posters flyer flyers page pages style themed creators influencers là chiến kế library hosting festival " +
    "industry history night beginners education",
)

const fields = list("business marketing sales education beginners brands creators")

const mostBetween = 5
const mostDescribing = 4

type Clause = { readonly words: readonly string[]; readonly ended: boolean }

function clausesOf(text: string): readonly Clause[] {
  const said = sameAs.reduce((now, [words, same]) => now.replaceAll(words, same), text.normalize("NFC").toLowerCase())
  return said
    .split(/(?<=[.!?\n,;:](?=\s|$)|\s-\s)/u)
    .map((clause) => ({
      words: clause.split(/[^\p{L}\p{M}\p{N}]+/u).filter((word) => word !== ""),
      ended: !clause.endsWith(","),
    }))
    .filter(({ words }) => words.length > 0)
}

function namesOne(words: readonly string[], noun: number): boolean {
  for (const [at, word] of words.slice(noun + 1, noun + 4).entries()) {
    if (topics.has(word)) return false
    if (goesOn.has(word) && !adverts.has(word)) return word !== "for" || !fields.has(words[noun + at + 2] ?? "")
  }
  return true
}

function isAsked(words: readonly string[], noun: number): boolean {
  return words.slice(0, noun).some((word, at) => {
    const before = words.slice(0, at)
    const last = before.at(-1) ?? ""
    const isVietnamese = askingInVietnamese.has(word) && before.every((each) => beforeVietnamese.has(each))
    if (!isVietnamese && !asking.has(word) && !(askingOfOne.has(word) && ones.has(words[at + 1] ?? ""))) return false
    if (
      notAsked.has(last) &&
      !wishing.has(word) &&
      !offering.has(before.at(-2) ?? "") &&
      !wishing.has(before.at(-2) ?? "")
    )
      return false
    if (before.includes("how") || before.includes("why")) return false
    const between = words.slice(at + 1, noun)
    return between.length <= mostBetween && !between.some((each) => parting.has(each))
  })
}

function isChangedInto(words: readonly string[], noun: number): boolean {
  const turned = words.findIndex((word) => changing.has(word))
  if (turned === -1 || words.slice(0, turned).some((word) => notAsked.has(word) && word !== "you" && word !== "to"))
    return false
  const into = words.findLastIndex((word, at) => at > turned && at < noun && changedInto.has(word))
  return into !== -1 && noun - into <= mostBetween
}

function isNamedAlone({ words, ended }: Clause, noun: number): boolean {
  const before = words.slice(0, noun)
  const next = words[noun + 1]
  const isDescribed = before.every(
    (word) =>
      ones.has(word) || word === "đoạn" || (/^[a-z0-9]+$/u.test(word) && !parting.has(word) && !notAsked.has(word)),
  )
  if (!isDescribed || before.length > mostDescribing) return false
  if (next === undefined) return ended || before.length > 0
  return goesOnAlone.has(next) || (ones.has(before[0] ?? "") && goesOn.has(next))
}

export function asksForVideo(text: string): boolean {
  let opened = false
  let begun: readonly string[] = []
  for (const { words: said, ended } of clausesOf(text)) {
    const first = said.findIndex((word) => !greetings.has(word))
    if (first === -1) continue
    const words = [...begun, ...said.slice(first)]
    for (const [at, word] of words.entries())
      if (
        nouns.has(word) &&
        namesOne(words, at) &&
        (isAsked(words, at) || isChangedInto(words, at) || (!opened && isNamedAlone({ words, ended }, at)))
      )
        return true
    begun = !ended && ones.has(words[0]!) && words.length <= mostDescribing ? words : []
    opened = begun.length === 0
  }
  return false
}
