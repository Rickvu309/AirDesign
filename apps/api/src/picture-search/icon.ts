import type { PinnedNet } from "../platform/pinned-net.js"
import {
  altOf,
  askJson,
  type Found,
  field,
  listOf,
  type PictureSource,
  type PicturesFound,
  searchNet,
} from "./source.js"

export const iconHost = "api.iconify.design"
const drawn = 512
const shown = 256
const asked = "200"
const iconName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

type Look = { readonly set: string; readonly by: string; readonly ending?: string }
type Style = NonNullable<Parameters<PictureSource>[0]["style"]>

const withIcons = (set: string): Look => ({ set: `withicons-${set}`, by: "with icons" })
const looks: Readonly<Record<Style, Look>> = {
  clay: withIcons("clay"),
  "3d": withIcons("soft3d"),
  glass: withIcons("glass"),
  gradient: withIcons("suite"),
  pastel: withIcons("pastel"),
  plush: withIcons("plush"),
  bauhaus: withIcons("bauhaus"),
  comic: withIcons("anime"),
  chrome: withIcons("chrome"),
  emoji: { set: "fluent-emoji-flat", by: "Microsoft" },
  duotone: { set: "ph", by: "Phosphor Icons", ending: "-duotone" },
  solid: { set: "ph", by: "Phosphor Icons", ending: "-fill" },
}
const styles = Object.keys(looks) as readonly Style[]

function foundOf(style: Style, name: string): Found {
  const { set, by, ending = "" } = looks[style]
  const at = (size: number) => `https://${iconHost}/${set}/${name}.svg?width=${String(size)}&height=${String(size)}`
  const subject = name.slice(0, name.length - ending.length).replaceAll("-", " ")
  return {
    image: at(drawn),
    preview: at(shown),
    width: drawn,
    height: drawn,
    alt: altOf(`${subject}, ${style} icon`),
    credit: `Icon from ${by}`,
    licence: "MIT licence, no credit line needed on the design",
    page: `https://icon-sets.iconify.design/${set}/${name}/`,
  }
}

const drawnAs: Readonly<Record<string, readonly string[]>> = {
  bicycle: ["bike"],
  "chat bubble": ["message circle"],
  "speech bubble": ["message circle"],
  money: ["coins", "banknote"],
  cash: ["banknote", "coins"],
  revenue: ["coins", "trending up"],
  price: ["tag", "coins"],
  saving: ["piggy bank"],
  savings: ["piggy bank"],
  team: ["users"],
  people: ["users"],
  customer: ["user"],
  customers: ["users"],
  community: ["users"],
  growth: ["trending up", "sprout"],
  idea: ["lightbulb"],
  ideas: ["lightbulb"],
  innovation: ["lightbulb"],
  goal: ["target"],
  goals: ["target"],
  strategy: ["compass", "target"],
  security: ["shield"],
  safety: ["shield"],
  privacy: ["lock"],
  speed: ["zap", "gauge"],
  fast: ["zap"],
  time: ["clock"],
  schedule: ["calendar"],
  world: ["globe"],
  global: ["globe"],
  international: ["globe"],
  location: ["map pin"],
  email: ["mail"],
  marketing: ["megaphone"],
  partnership: ["handshake"],
  deal: ["handshake"],
  success: ["trophy"],
  quality: ["award"],
  education: ["graduation cap"],
  learning: ["book open"],
  health: ["heart pulse"],
  doctor: ["stethoscope"],
  shopping: ["shopping cart"],
  payment: ["credit card"],
  delivery: ["truck"],
  sustainability: ["leaf"],
  environment: ["leaf"],
  energy: ["zap"],
  ai: ["bot", "brain"],
  robot: ["bot"],
  home: ["house"],
  house: ["home"],
  office: ["building"],
  chart: ["chart bar"],
  analytics: ["chart line"],
  support: ["headphones"],
  chat: ["message circle"],
}
const mostTries = 5
const plainWord = /^[a-z0-9]+$/

function triesOf(query: string): readonly string[] {
  const words = (query.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter(
    (word) => word !== "icon" && word !== "icons",
  )
  if (words.some((word) => !plainWord.test(word))) return []
  const phrase = words.join(" ")
  const alone = words.toReversed().flatMap((word) => [word, ...(drawnAs[word] ?? [])])
  return [...new Set([phrase, ...(drawnAs[phrase] ?? []), ...alone])].filter((text) => text !== "").slice(0, mostTries)
}

const says = (name: string, text: string) => {
  const parts = name.split("-")
  return (
    !parts.includes("logo") &&
    text.split(" ").every((word) => parts.some((part) => part === word || part === `${word}s` || `${part}s` === word))
  )
}

function iconsOf(style: Style, names: readonly string[], text: string): readonly Found[] {
  const { set, ending = "" } = looks[style]
  return names
    .filter((name) => name.startsWith(`${set}:`) && name.endsWith(ending))
    .map((name) => name.slice(set.length + 1))
    .filter((name) => iconName.test(name) && says(name, text))
    .toSorted((left, right) => left.length - right.length)
    .map((name) => foundOf(style, name))
}

export const iconPictures =
  (net: PinnedNet = searchNet): PictureSource =>
  async ({ query, style }, over): Promise<PicturesFound> => {
    const wanted = style === undefined ? styles : [style]
    const enough = Math.ceil(wanted.length / 2)
    let best: readonly (readonly Found[])[] = []
    for (const text of triesOf(query)) {
      const prefixes = [...new Set(wanted.map((each) => looks[each].set))].join(",")
      const search = new URLSearchParams({ query: text, prefixes, limit: asked })
      const answer = await askJson(net, `https://${iconHost}/search?${search}`, over)
      if (!answer.ok) {
        if (best.length > 0) break
        return answer
      }
      const names = listOf(field(answer.json, "icons")).filter((name) => typeof name === "string")
      const found = wanted.map((each) => iconsOf(each, names, text)).filter((icons) => icons.length > 0)
      if (found.length > best.length) best = found
      if (best.length >= enough) break
    }
    return { ok: true, photos: best.flatMap((icons) => icons.slice(0, style === undefined ? 1 : undefined)) }
  }
