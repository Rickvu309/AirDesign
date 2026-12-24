import { daydreamHeads, daydreamPlaceHeads, type SaidWord } from "@/copy/daydream-copy"
import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { capital } from "@/daydream/measure"
import { places } from "@/daydream/places"

type Pair = readonly [string, string]
type None = Record<never, never>

export type Details = {
  type: None
  number: { readonly count?: string; readonly sub?: string }
  question: None
  thanks: { readonly big?: string; readonly sub?: string }
  bars: None
  curve: { readonly end?: string }
  seats: { readonly cats?: boolean; readonly names?: readonly Pair[] }
  map: { readonly place?: string; readonly label?: string }
  timeline: { readonly steps?: readonly Pair[] }
  tiers: { readonly plans?: readonly (readonly [name: string, price: string, first: string, second: string])[] }
  hundred: { readonly yes?: number }
  org: None
  radial: { readonly year?: string }
  heat: None
  gantt: { readonly rows?: readonly (readonly [name: string, start: number, length: number])[] }
  matrix: {
    readonly axes?: readonly [left: string, right: string, bottom: string, top: string]
    readonly them?: readonly (readonly [name: string, x: number, y: number])[]
    readonly us?: string
  }
  iceberg: { readonly tags?: readonly string[] }
  layers: None
  sprout: None
  donut: { readonly parts?: readonly (readonly [name: string, percent: number])[] }
  funnel: { readonly steps?: readonly (readonly [name: string, count: string, share: number])[]; readonly hot?: number }
  clock: { readonly part?: number }
  network: None
  podium: { readonly who?: readonly string[] }
  list: { readonly rows?: readonly (readonly [mark: string, text: string, end: string])[]; readonly inset?: number }
  table: None
  kpis: None
  pizza: None
  coffee: None
  moon: None
  heart: None
  dual: None
}

export type Family = keyof Details

export type Spec<Which extends Family = Family> = {
  readonly [Each in Which]: {
    readonly family: Each
    readonly word: string
    readonly heads: readonly string[]
    readonly detail: Details[Each]
  }
}[Which]

const said: Partial<Record<Family, string>> = {
  bars: "revenue sales income mrr arr profit earnings turnover booking result finance ingresos ventas umsatz chiffre",
  curve:
    "growth grow growing grew scale scaling traction increase rise rising momentum trend forecast up croissance crecimiento wachstum",
  seats:
    "team people leadership founder staff crew colleague everyone human family friend equipo équipe equipe teamwork culture",
  map: "map world global international region regional market country city office travel expansion expand abroad worldwide mundo monde welt",
  timeline:
    "launch launching release ship shipping roadmap milestone timeline rocket beta start startup liftoff lanzamiento lancement",
  tiers: "price pricing raise cost package subscription tier expensive cheap discount precio prix preis",
  hundred:
    "customer user client audience feedback survey nps member buyer reader subscriber fan community kunde cliente",
  org: "hiring hire recruit recruiting recruitment job headcount talent role candidate onboarding",
  radial: "year annual yearly month monthly season calendar 12-month año année jahr",
  heat: "quarter quarterly week weekly q1 q2 q3 q4 daily weekend trimestre quartal",
  gantt:
    "plan planning strategy project kickoff goal okr objective schedule sprint process program strategie proyecto projet",
  matrix:
    "competitor competition compete competitive rival versus vs alternative position positioning differentiation landscape",
  iceberg:
    "risk problem issue challenge threat debt crisis danger fail failure hidden blocker mistake bug churn riesgo risque",
  layers:
    "product app feature design platform demo software prototype website brand service stack interface producto produit produkt",
  sprout: "seed plant garden nature green sustainability climate tree",
  donut:
    "round funding fund investor investment invest budget money capital valuation spend spending cash fundraise fundraising presupuesto",
  funnel: "marketing lead conversion convert funnel campaign pipeline ad seo signup acquisition retention onboard",
  clock:
    "time deadline now today tomorrow fast faster speed hour minute urgent late quick slow meeting productivity zeit tiempo temps",
  network:
    "data ai tech technology system network cloud security infrastructure engineering api agent model automation software machine digital",
  podium: "win winning won beat best award success first victory winner champion achievement better top",
  list: "pitch agenda summary overview outline update review list note report recap step story topic content checklist",
  table: "board boardroom executive ceo stakeholder committee management decision decide",
  kpis: "number figure metric kpi stat statistic dashboard performance analytics benchmark zahlen",
  pizza: "pizza pie cheese slice lunch dinner food restaurant",
  coffee: "coffee espresso latte tea cafe café morning breakfast caffeine",
  moon: "moon space mars star galaxy planet astronaut moonshot universe",
  heart: "love heart happy happiness joy wedding birthday care passion amor liebe amour",
  dual: "cat kitten kitty nap sleep dog pet",
  question: "why how what who when where question",
  thanks: "thank thankyou thx gracia merci danke end goodbye bye cheer finish final",
}

const familyBySaid = new Map(
  (Object.entries(said) as [Family, string][]).flatMap(([family, words]) =>
    words.split(" ").map((word): [string, Family] => [word, family]),
  ),
)

const countWords = `two 2,three 3,four 4,five 5,six 6,seven 7,eight 8,nine 9,ten 10,eleven 11,twelve 12,twenty 20,fifty 50
hundred 100,thousand 1000,million 1|000|000,billion 1bn,double 2x,triple 3x,half 50%,zero 0`

const counts = new Map(
  countWords.split(/[\n,]/).map((entry): [string, string] => {
    const [word = "", count = ""] = entry.split(" ")
    return [word, count.replaceAll("|", ",")]
  }),
)

const plain = (word: string): string => word.toLowerCase().replace(/['’]s$/, "")

const singulars = (word: string): readonly string[] => [
  word,
  word.replace(/s$/, ""),
  word.replace(/es$/, ""),
  word.replace(/ies$/, "y"),
]

const placeOf = (word: string): string | undefined => singulars(plain(word)).find((each) => places.has(each))

export function familyOf(word: string): Family {
  const key = plain(word)
  if (/^(?:19|20)\d\d$/.test(key)) return "radial"
  if (/^[$€£¥]?\d/.test(key) && !familyBySaid.has(key)) return "number"
  if (counts.has(key)) return "number"
  for (const each of singulars(key)) {
    const family = familyBySaid.get(each) ?? (places.has(each) ? "map" : undefined)
    if (family !== undefined) return family
  }
  return "type"
}

function saidIn(word: string, text: string): SaidWord {
  const shout = word.length > 1 && word === word.toUpperCase()
  const lower = shout ? word : word.toLowerCase()
  return {
    lower,
    upper: capital(lower),
    many: /[^s]s$/i.test(word),
    percent: /\d[\d.]*%/.exec(text)?.[0],
    money: /[$€£]\d[\d.,]*(?:[kmb]n?)?/i.exec(text)?.[0],
  }
}

export function specOf(word: string, family: Family, text: string): Spec {
  const saying = saidIn(word, text)
  const key = plain(word)
  const heads = daydreamHeads[family](saying)
  const base = { word, heads }
  switch (family) {
    case "map": {
      const place = placeOf(word)
      if (place === undefined) return { ...base, family, detail: {} }
      return { ...base, family, heads: daydreamPlaceHeads(saying.upper), detail: { place, label: saying.upper } }
    }
    case "radial":
      return { ...base, family, detail: /^\d{4}$/.test(key) ? { year: key } : {} }
    case "curve":
      return { ...base, family, detail: saying.percent === undefined ? {} : { end: saying.percent } }
    case "number":
      return { ...base, family, detail: { count: counts.get(key) ?? word } }
    case "podium":
      return { ...base, family, detail: /round|race/.test(key) ? { who: daydreamFigureCopy.podium.race } : {} }
    default:
      return { ...base, family, detail: {} } as Spec
  }
}
