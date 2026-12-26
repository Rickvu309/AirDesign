import { screenshotWidths, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { slidesPerSheet } from "./budget.js"
import type { DeckHost, Shot, SlideShot } from "./deck-host.js"

const joined = (numbers: readonly number[]) =>
  numbers.length < 2 ? numbers.join("") : `${numbers.slice(0, -1).join(", ")} and ${String(numbers.at(-1)!)}`

const blank = (numbers: readonly number[], why: string) =>
  numbers.length === 0
    ? []
    : [
        `${numbers.length === 1 ? "Slide" : "Slides"} ${joined(numbers)} ${numbers.length === 1 ? "is" : "are"} blank on the sheet: ${why}.`,
      ]

type Paint = NonNullable<DeckHost["screenshots"]>
type Now = { readonly deck: DeckId; readonly fold: doom.Doom }

async function wholeSlides(
  paint: Paint,
  now: Now,
  wanted: readonly doom.NodeId[],
  deck: readonly doom.NodeId[],
  width: number | undefined,
) {
  if (wanted.length === 0 && deck.length === 0) return { shots: new Map(), sheeted: new Map() }
  const usual = Math.min(screenshotWidths.usual, doom.deckOf(now.fold).size.w)
  if (deck.length === 0 || wanted.length === 0 || (width ?? usual) === usual) {
    const all = await paint(
      now.deck,
      now.fold,
      [...new Set([...wanted, ...deck])],
      wanted.length > 0 ? width : undefined,
    )
    return { shots: all, sheeted: all }
  }
  const [shots, sheeted] = await Promise.all([
    paint(now.deck, now.fold, wanted, width),
    paint(now.deck, now.fold, deck),
  ])
  return { shots, sheeted }
}

const refusesSlide = (shot: SlideShot | undefined) =>
  typeof shot === "object" && shot.failure === "refused" && shot.viewOnly !== true

export async function shotsWithDeck(
  paint: Paint,
  now: Now,
  wanted: readonly Shot[],
  deck: readonly doom.NodeId[],
  width: number | undefined,
) {
  const whole = wanted.flatMap(({ slide, view }) => (view === undefined ? [slide] : []))
  const { shots, sheeted } = await wholeSlides(paint, now, whole, deck, width)
  if (shots === "no painter" || sheeted === "no painter") return "no painter"
  const taken = new Map<Shot, SlideShot | undefined>()
  const refused = new Map([...shots].filter(([, shot]) => refusesSlide(shot)))
  for (const shot of wanted) {
    const { slide, view: asked } = shot
    if (asked === undefined) {
      taken.set(shot, shots.get(slide))
      continue
    }
    if (refused.has(slide)) {
      taken.set(shot, refused.get(slide))
      continue
    }
    const { width: pixels, ...view } = asked
    const painted = await paint(now.deck, now.fold, [slide], pixels, view)
    if (painted === "no painter") return "no painter"
    const made = painted.get(slide)
    if (refusesSlide(made)) refused.set(slide, made)
    taken.set(shot, made)
  }
  return { shots: taken, sheeted }
}

export async function contactSheets(
  host: DeckHost,
  fold: doom.Doom,
  slides: readonly doom.NodeId[],
  shots: ReadonlyMap<doom.NodeId, SlideShot>,
) {
  const count = Math.ceil(slides.length / slidesPerSheet)
  const each = Math.ceil(slides.length / count)
  const { size } = doom.deckOf(fold)
  const made = await Promise.all(
    Array.from({ length: count }, async (_, at) => {
      const tiles = slides.slice(at * each, (at + 1) * each).map((slide, index) => {
        const shot = shots.get(slide)
        return {
          slide,
          number: at * each + index + 1,
          shot: typeof shot === "string" ? shot : undefined,
          late: !shots.has(slide),
          why: typeof shot === "object" && shot.failure === "refused" ? shot.note : undefined,
        }
      })
      return {
        tiles,
        image: await host.sheet?.(
          size,
          tiles.map(({ number, shot }) => ({ number, shot })),
        ),
      }
    }),
  )
  const kept = made.filter(({ image }) => image !== undefined)
  const empty = kept.flatMap(({ tiles }) => tiles.filter(({ shot }) => shot === undefined))
  const late = empty.filter((tile) => tile.late).map(({ number }) => number)
  const failed = empty.filter((tile) => !tile.late).map(({ number }) => number)
  const lost = made.filter(({ image }) => image === undefined)
  const range = ({ tiles }: (typeof made)[number]) => `${String(tiles[0]!.number)} to ${String(tiles.at(-1)!.number)}`
  const why = new Set(empty.flatMap((tile) => tile.why ?? []))
  const blanks = [...blank(late, "not painted in time"), ...blank(failed, "could not be painted")]
  return {
    images: kept.map(({ image }) => image!),
    sheets: kept.map(({ tiles }) => tiles.map(({ slide }) => slide)),
    notes: [
      ...(blanks.length === 0 ? [] : [`${blanks.join(" ")} Use get for measured boxes and problems.`]),
      ...why,
      ...(lost.length === 0
        ? []
        : [
            `No contact sheet came back${lost.length < made.length ? ` for slides ${lost.map(range).join(" and ")}` : ""}. Ask again in a few seconds, or use get for measured boxes and problems.`,
          ]),
    ],
  }
}
