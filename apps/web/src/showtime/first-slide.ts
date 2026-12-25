import type { DoomDeck } from "@airdesign/live"
import * as doom from "@airdesign/doom"
import { placementRules, startRules } from "@airdesign/taste"
import { slideCanvas } from "@/editing/slide-capture"

export type FirstDeck = Pick<DoomDeck, "view" | "push" | "mint">
type FirstSlide = { readonly title: string; readonly by: string }

const photoWidth = 1440
const sixteenNine = 16 / 9
const longestTitle = 64
const readable = 4.5
const bigTitle = { size: 120, letters: 28 }

export function titleOf(words: string): string {
  const said = words.trim().replace(/\s+/g, " ")
  const short = said.length > longestTitle ? `${said.slice(0, longestTitle - 2).replace(/\s\S*$/, "")}…` : said
  return short.charAt(0).toLocaleUpperCase() + short.slice(1)
}

export function writeFirstSlide(deck: FirstDeck, { title, by }: FirstSlide): boolean {
  const view = deck.view()
  const [slide] = doom.slidesOf(view)
  if (slide === undefined) return false
  const layers = doom.descendantsOf(view, slide.id)
  const { accent1, background } = doom.deckOf(view).theme.colors
  const cover = doom.contrastRatio(doom.channels(accent1), doom.channels(background)) >= readable ? "accent1" : "text"
  const big = title.length <= bigTitle.letters ? { size: bigTitle.size } : {}
  const words = [
    { role: "title", text: title, look: { ...big, color: "background" as const } },
    { role: "subtitle", text: by, look: { size: 40, color: "background" as const } },
  ].flatMap(({ role, text, look }) => {
    const held = layers.find((layer) => doom.propOf(layer, "role") === role)
    return held === undefined || text === "" ? [] : [{ op: "update" as const, target: held.id, text, ...look }]
  })
  if (words.length === 0) return false
  const painted = { op: "update" as const, target: slide.id, fill: cover } as const
  const made = doom.intentWrites(view, [painted, ...words], {
    mint: deck.mint,
    placement: placementRules,
    starts: startRules,
  })
  if (doom.isRefusal(made)) return false
  deck.push(made.writes)
  return true
}

export async function photographFirstSlide(deck: FirstDeck): Promise<Framed | undefined> {
  const view = deck.view()
  const [slide] = doom.slidesOf(view)
  if (slide === undefined) return undefined
  const photo = await slideCanvas(view, slide.id, () => undefined, photoWidth, true)
  return photo === null || photo === "fonts" ? undefined : { ...framed(photo), slide: slide.id }
}

type Picture = { readonly picture: OffscreenCanvas; readonly part: { readonly w: number; readonly h: number } }
export type Framed = Picture & { readonly slide: string }

function framed(photo: OffscreenCanvas): Picture {
  const picture = new OffscreenCanvas(photoWidth, photoWidth / sixteenNine)
  const context = picture.getContext("2d", { willReadFrequently: true })!
  context.fillStyle = "white"
  context.fillRect(0, 0, picture.width, picture.height)
  const scale = Math.min(picture.width / photo.width, picture.height / photo.height)
  const [w, h] = [photo.width * scale, photo.height * scale]
  context.drawImage(photo, (picture.width - w) / 2, (picture.height - h) / 2, w, h)
  return { picture, part: { w: w / picture.width, h: h / picture.height } }
}
