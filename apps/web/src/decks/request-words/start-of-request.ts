import { type PageFormat, pageFormats } from "@airdesign/catalog/page-format"

export type StartOfRequest =
  | { readonly product: "deck" }
  | { readonly product: "page"; readonly format: PageFormat }
  | { readonly product: "motion" }

const deckWords = [
  "deck",
  "decks",
  "slide",
  "slides",
  "slideshow",
  "presentation",
  "presentations",
  "pitch",
  "keynote",
  "powerpoint",
  "pptx",
  "thuyết trình",
  "trình chiếu",
  "thuyet trinh",
  "trinh chieu",
]

const pageWords: Readonly<Record<PageFormat, readonly string[]>> = {
  a4: [
    "one pager",
    "one pagers",
    "onepager",
    "1 pager",
    "a4 page",
    "a4 poster",
    "a4 sheet",
    "flyer",
    "flyers",
    "flier",
    "fliers",
    "leaflet",
    "leaflets",
    "handout",
    "tờ rơi",
    "to roi quang cao",
    "to roi khai truong",
    "tờ a4",
    "certificate of completion",
    "giấy khen",
    "giay khen",
    "giấy chứng nhận hoàn thành",
    "menu for",
    "menu nhà hàng",
    "thực đơn quán",
    "thực đơn nhà hàng",
    "thuc don quan",
    "thuc don nha hang",
    "price list for",
    "bảng giá dịch vụ",
    "resume for",
    "cv cho",
  ],
  poster: ["poster", "posters", "áp phích", "ap phich"],
  square: [
    "square page",
    "square post",
    "square poster",
    "square card",
    "square instagram post",
    "square facebook post",
    "square linkedin post",
    "square social post",
    "square social media post",
    "square social card",
    "bài đăng vuông",
    "post instagram vuông",
    "ảnh vuông",
    "album cover for",
  ],
  portrait: [
    "portrait page",
    "portrait post",
    "infographic",
    "infographics",
    "instagram post",
    "instagram posts",
    "facebook post",
    "facebook posts",
    "linkedin post",
    "linkedin posts",
    "social post",
    "social posts",
    "social media post",
    "social media posts",
    "social card",
    "social cards",
    "bài đăng",
    "post facebook",
    "post instagram",
    "invitation for",
    "invitation to",
    "wedding invitation",
    "birthday invitation",
    "birthday invite",
    "shower invitation",
    "party invitation",
    "thank you card",
    "birthday card",
    "greeting card",
    "book cover",
    "thiệp mời",
    "thiep moi",
    "thiệp cảm ơn",
    "thiệp chúc mừng",
    "thông báo nghỉ",
    "giấy mời",
    "giay moi",
    "bìa sách",
  ],
  story: ["instagram story", "instagram stories", "ig story", "ig stories", "story instagram"],
}

const videoWords = ["video", "videos", "reel", "reels", "tiktok", "tiktoks"]

const lengthWords: Readonly<Record<string, PageFormat>> = {
  "one page": "a4",
  "1 page": "a4",
  "một trang": "a4",
  "a page": "portrait",
}

const topicWords = [
  "campaign",
  "campaigns",
  "business",
  "company",
  "sales",
  "strategy",
  "performance",
  "results",
  "per",
]

const videoTopicWords = [
  ...topicWords,
  ..."call calls conference game games marketing plan editor editing app platform streaming player tool tools software team".split(
    " ",
  ),
  ..."budget report analytics production agency shop interview interviews trends users vs is are was has will".split(
    " ",
  ),
]

const spaced = (words: string) => ` ${words} `

const pageOf = (format: PageFormat): StartOfRequest => ({ product: "page", format })

const wordsOf = (text: string) =>
  spaced(
    text
      .normalize("NFC")
      .toLowerCase()
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter((word) => word !== "")
      .join(" "),
  )

type Named = { readonly file: StartOfRequest; readonly words: string; readonly topics?: readonly string[] }

const pages: readonly Named[] = pageFormats
  .flatMap((format) => pageWords[format].map((words) => ({ file: pageOf(format), words: spaced(words) })))
  .sort((one, other) => other.words.length - one.words.length)

const videos: readonly Named[] = videoWords.map((words) => ({
  file: { product: "motion" },
  words: spaced(words),
  topics: videoTopicWords,
}))

const lengths: readonly Named[] = Object.entries(lengthWords).map(([words, format]) => ({
  file: pageOf(format),
  words: spaced(words),
}))

const asking =
  "hi|hello|please|can you|could you|i need|i want|i d like|we need|we want|we d like|help me|to|make|create|design|draw|print|" +
  "me|my|a|an|some|one|two|three|chào|chào bạn|cần|muốn|can|muon|làm|lam|tạo|tao|thiết kế|thiet ke|vẽ|ve|viết|viet|" +
  "giúp|giup|cho|mình|minh|em|một|mot|1|cái|cai|tấm|tam|mẫu|mau"

const askingForVideo =
  "let s|i would like|we would like|i m making|we re making|we are making|record|film|cut|edit|tôi|toi|chúng tôi|" +
  "chung toi|hãy|hay|dựng|dung|quay|đoạn|doan|clip"

const phrases = (words: string) => words.split("|").map((phrase) => phrase.split(" "))
const askingPhrases = phrases(asking)
const askingVideoPhrases = [...askingPhrases, ...phrases(askingForVideo)]

const topical = new Set(
  "a an the our we this these of in on for to and or vs with about how why what when is are review explain vi ve ke bao".split(
    " ",
  ),
)

const mostDescribing = 3

const describes = (word: string) => /^[a-z][a-z0-9]*$/u.test(word) && !topical.has(word)

function opensRequest(before: string, asked: boolean, films: boolean) {
  const words = before.split(" ").filter((word) => word !== "" && !(films && Number.isFinite(Number(word))))
  const ends = new Set([0])
  for (const at of ends)
    for (const phrase of films ? askingVideoPhrases : askingPhrases)
      if (phrase.every((word, step) => words[at + step] === word)) ends.add(at + phrase.length)
  return [...ends].some(
    (at) =>
      (at > 0 || !asked) && words.length - at <= mostDescribing && words.slice(at).every((word) => describes(word)),
  )
}

const turnsInto = new Set(["into", "as", "thành", "thanh"])

const isTurnedInto = (before: string) =>
  before
    .trim()
    .split(" ")
    .slice(-2 - mostDescribing)
    .some((word) => turnsInto.has(word))

const firstNamed = (
  said: string,
  named: readonly Named[],
  opens: (before: string, file: StartOfRequest) => boolean,
) => {
  let first: { readonly at: number; readonly file: StartOfRequest } | undefined
  for (const { file, words, topics = topicWords } of named) {
    const at = said.indexOf(words)
    if (at === -1 || (first !== undefined && at >= first.at) || !opens(said.slice(0, at), file)) continue
    const after = said.slice(at + words.length - 1)
    if (!topics.some((topic) => after.startsWith(spaced(topic)))) first = { at, file }
  }
  return first?.file
}

export function startOfRequest(text: string, films: boolean): StartOfRequest {
  const said = wordsOf(text)
  const isVideoOf = (words: string) => films && videoWords.some((video) => said.includes(spaced(`${words} ${video}`)))
  if (deckWords.some((words) => said.includes(spaced(words)) && !isVideoOf(words))) return { product: "deck" }
  const sentences = text
    .split(/[.!?\n]+/u)
    .map(wordsOf)
    .filter((sentence) => sentence.trim() !== "")
  for (const [index, sentence] of sentences.entries()) {
    const file = firstNamed(
      sentence,
      films ? [...videos, ...pages] : pages,
      (before, { product }) => opensRequest(before, index > 0, films) || (product === "motion" && isTurnedInto(before)),
    )
    if (file !== undefined) return file
  }
  return firstNamed(said, lengths, () => true) ?? { product: "deck" }
}
