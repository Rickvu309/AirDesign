import { type Feel, feelFit, meaningsOf, wordsOf } from "./feel-search.js"
import { findFonts, scriptsAsked, scriptsTyped, writes } from "./font-search.js"
import looks from "./looks.json" with { type: "json" }
import { findPalettes, paletteNamed } from "./palette-search.js"

type Look = (typeof looks)[number]
type Colors = Readonly<Record<string, string>>

type FoundLook = Pick<Look, "name" | "shapes" | "first" | "rest"> & {
  readonly suits: boolean
  readonly fonts: {
    readonly heading: readonly string[]
    readonly body: readonly string[]
  }
  readonly palette: { readonly name: string; readonly colors: Colors }
  readonly otherPalettes: readonly string[]
  readonly material: {
    readonly script: string
    readonly uses: readonly string[]
  }
}

const meanings = meaningsOf({
  "tech software": "technology digital computer code engineer engineers robot robotics chatbot automation api",
  "security cyber": "cybersecurity password passwords hacker scam scams trust",
  "saas platform": "b2b payroll hr crm enterprise subscription tool dashboard productivity",
  "finance investment": "financial investor investors stock money wealth tax series raise seed vc fund capital",
  "consulting corporate": "strategy business leadership management executive executives professional company proposal",
  "logistics freight": "supply chain warehouse trucking cargo courier shipping import export",
  "health medical": "healthcare doctor hospital nurse dental dentist therapy patient patients vaccine",
  "wellness calm": "mindfulness mental massage relax relaxing peaceful sleep serene",
  "food restaurant": "dish kitchen chef dinner lunch burger pizza sushi eat meal",
  "bakery cafe": "bread cake pastry croissant cookies dessert espresso latte",
  "bar cocktail": "wine pub beer spirits alcohol",
  "beauty skincare": "makeup cosmetic salon hair nail serum",
  "fashion boutique": "clothing clothes shoes sneakers streetwear apparel",
  "travel tourism": "vacation holiday tour flight airline journey destination",
  "nature environment": "sustainability sustainable eco green climate recycling energy solar forest ocean",
  "kids children": "child kid preschool kindergarten baby toddler parents parenting",
  "school education": "learning lesson lecture course teacher class math history",
  "university students": "student graduate college thesis academic scholarship youth",
  "charity community": "nonprofit ngo donation donate volunteer volunteers fundraising social",
  "team people": "culture onboarding employees staff hiring recruitment careers",
  "home interior": "house apartment property estate realestate decor",
  "architecture construction": "building developer property estate",
  "music festival": "concert gig band album song dj rave",
  "sport fitness": "marathon workout yoga soccer basketball tennis athlete swim",
  "game gaming": "videogame esport console",
  "art gallery": "artist painting photographer sculpture exhibition biennale",
  "event talk": "conference summit meetup opening announcement keynote",
  "sale campaign": "discount offer promo promotion marketing advert ad black friday",
  "vietnam vietnamese": "viet hanoi saigon hue danang mekong ao dai tra pho banh",
  "tet lunar": "chinese newyear",
  "japanese zen": "japan kyoto tokyo sakura",
  "calm quiet": "funeral memorial obituary grief mourning condolence remembrance suicide sympathy",
  "pet animals": "dog dogs cat cats puppy kitten vet grooming",
  "wedding love": "cuoi",
  "cafe coffee": "phe",
  "law consulting": "luat lawyer attorney legal firm",
  "team hiring": "tuyen dung",
  "tourism travel": "lich",
  "finance report": "chinh doanh",
  "education school": "lop",
  "security risk": "ninh",
  "tech app": "nghe",
  "health clinic": "khoe",
  "children kids": "tre em",
  "retro nostalgia": "vintage old classic nostalgic sixties seventies fifties",
  "bold loud": "strong impact shouting energetic dramatic",
  "playful fun": "cheerful happy joyful silly cute quirky",
  "elegant luxury": "elegant refined classy sophisticated exclusive jewellery",
  "minimal clean": "simple plain modern sleek",
  "warm rustic": "cosy cozy homely artisan",
  "futuristic future": "innovation innovative futuristic robotics quantum",
  "data report": "statistics survey insights analytics metrics numbers",
  "public government": "city council ministry civic citizen citizens municipal",
  "press journalism": "newspaper podcast media reporter",
})

const last = 0.6

const suited = (suits: string): Feel => {
  const words = suits.split(" ")
  return new Map(words.map((word, at) => [word, 1 - ((1 - last) * at) / words.length]))
}

let held: readonly { readonly look: Look; readonly suits: Feel }[] | undefined
const entries = () =>
  (held ??= looks.map((look) => ({
    look,
    suits: new Map([...suited(look.suits), ...wordsOf(look.name).map(([word = ""]) => [word, 1] as const)]),
  })))

const mostFonts = 3

const allRound = ["Swiss grid", "Editorial magazine", "Quiet gallery", "Botanical plate"]

const drawnInColors = new Set(["pattern", "illustration"])

const materialOf = (material: Look["material"], { background2 = "", accent1 = "", accent2 = "" }: Colors) => ({
  script: `[${material
    .map(({ from, query }) => {
      const colors = from === "pattern" ? [background2, accent1, accent2] : [accent1]
      return `photos(${JSON.stringify({ from, query, ...(drawnInColors.has(from) ? { colors } : {}) })})`
    })
    .join(", ")}]`,
  uses: material.map(({ use }) => use),
})

const fontsFor = (names: readonly string[], scripts: readonly string[], feel: string) => {
  const fitting = names.filter((name) => writes(name, scripts))
  if (fitting.length > 0) return fitting
  const found = [scripts, scripts.slice(0, 1)]
    .map((wanted) => findFonts(`${wanted.join(" ")} ${feel}`, mostFonts))
    .find((fonts) => fonts.length > 0)
  return found?.map(({ font }) => font) ?? names
}

const scriptsNeeded = (query: string) => {
  const typed = scriptsTyped(query)
  return typed.length === 0 && scriptsAsked(query).includes("vietnamese") ? ["vietnamese"] : typed
}

export function findLooks(query: string, count: number): readonly FoundLook[] {
  const words = wordsOf(query)
  const scripts = scriptsNeeded(query)
  const liked = findPalettes(query, Number.MAX_SAFE_INTEGER).map(({ name }) => name)
  const place = (name: string) => (liked.includes(name) ? liked.indexOf(name) : liked.length)
  const suiting = entries()
    .map(({ look, suits }) => ({ look, fit: feelFit(suits, words, meanings) }))
    .filter(({ fit }) => fit > 0)
    .toSorted((left, right) => right.fit - left.fit)
    .map(({ look }) => look)
  const rest = looks.filter((look) => allRound.includes(look.name) && !suiting.includes(look))
  return [...suiting, ...rest]
    .slice(0, count)
    .map(({ name, headings, bodies, palettes, shapes, first, rest: after, material }) => {
      const [best = "", ...otherPalettes] = palettes.toSorted((left, right) => place(left) - place(right))
      const colors = paletteNamed(best)
      return {
        name,
        suits: suiting.some((look) => look.name === name),
        first,
        rest: after,
        shapes,
        fonts: {
          heading: fontsFor(headings, scripts, "poster"),
          body: fontsFor(bodies, scripts, "easy-reading"),
        },
        palette: { name: best, colors },
        otherPalettes,
        material: materialOf(material, colors),
      }
    })
}
