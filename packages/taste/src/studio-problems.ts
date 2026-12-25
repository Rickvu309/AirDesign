import { type Doom, type Node, descendantsOf, propOf } from "@airdesign/doom"

import { BlockPropertyError, counts, quote } from "./tree/index.js"
import {
  type FigureProblem as Found,
  keptStudios,
  readStudio,
  studioKey,
  studioRead,
} from "./families/figures/index.js"

type Said = { readonly code: Found["code"]; readonly says: string; readonly on?: string }
type Size = { readonly w: number; readonly h: number }
type Read = ReturnType<typeof studioRead>
type StudioView = Read["view"]
type Hidden = StudioView["hidden"][number]

const room = counts({ percent: 100, dot: 8, tenth: 10 })
const facts = counts({ keptBytes: 4_194_304 })
const kept = keptStudios<Read>(facts.keptBytes)

function readOf(raw: Readonly<Record<string, unknown>>): Read | undefined {
  const key = studioKey(raw)
  const found = kept.get(key)
  if (found) return found
  try {
    const shown = readStudio(raw)
    const posed =
      typeof raw.pose === "object" && raw.pose !== null && Object.keys(raw.pose).some((key) => key !== "apart")
    const assembled = shown.apart > 0 || posed ? readStudio({ ...raw, pose: { apart: 0 } }) : shown
    const parts = Array.isArray(raw.parts)
      ? (raw.parts as readonly { readonly shape?: { readonly kind?: unknown } }[])
      : []
    const kinds = parts.map((part) => (typeof part.shape?.kind === "string" ? part.shape.kind : ""))
    const read = studioRead(shown, assembled, kinds)
    if (shown.missing.length === 0) kept.keep(key, read)
    return read
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
}

const whole = (value: number) => String(Math.round(value))
const percent = (value: number) => (value * room.percent < 1 ? "under 1%" : `${whole(value * room.percent)}%`)
const listed = (names: readonly string[]) =>
  names.length < 2 ? quote(names[0] ?? "") : `${names.slice(0, -1).map(quote).join(", ")} and ${quote(names.at(-1)!)}`

const ownMaterial = (finish: string) => (names: readonly string[]) =>
  `give ${listed(names)} ${names.length === 1 ? "a material of its own" : "materials of their own"} with finish:"${finish}"`

function hiddenProblem({ on, shown, by, section, ghost, glass, camera }: Hidden): Said {
  const fixes = [
    ...(ghost === undefined ? [] : [`${ownMaterial("ghost")(by)} (${quote(on)} then shows ${percent(ghost)})`]),
    ...(section
      ? [
          `cut the figure open with studio.section ${JSON.stringify({ at: section.at, toward: section.toward, whole: section.whole })} (${quote(on)} then shows ${percent(section.shown)})`,
        ]
      : []),
    ...(glass === undefined ? [] : [`${ownMaterial("glass")(by)} (${quote(on)} then shows ${percent(glass)})`]),
    ...(camera
      ? [
          `turn the camera to {azimuth: ${whole(camera.azimuth)}, elevation: ${whole(camera.elevation)}} (${quote(on)} then shows ${percent(camera.shown)})`,
        ]
      : []),
  ]
  const hiders = by.length ? `${listed(by)} ${by.length === 1 ? "hides" : "hide"} the rest` : "the rest is hidden"
  const next = fixes.length
    ? `Try these in order: ${fixes.join("; or ")}.`
    : `No ghost, cut, glass or camera turn shows it: move it out from behind ${by.length ? listed(by) : "the parts in front"}, or pin a part that shows.`
  return {
    code: "figure-pin-off",
    on,
    says: `${shown * room.percent < 1 ? "Under 1%" : `Only ${percent(shown)}`} of ${quote(on)} shows from this camera: ${hiders}, so its label points at a part the reader cannot see. ${next}`,
  }
}

function pictureOf(model: Node): Size | undefined {
  const plot = propOf(model, "plot") as { readonly x?: readonly number[]; readonly y?: readonly number[] } | undefined
  const [x0, x1] = plot?.x ?? [],
    [y0, y1] = plot?.y ?? []
  if (x0 === undefined || x1 === undefined || y0 === undefined || y1 === undefined) return undefined
  return { w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
}

export function studioProblems(doom: Doom, figure: Node, raw: Readonly<Record<string, unknown>>): readonly Said[] {
  const read = readOf(raw)
  if (!read) return []
  const model = descendantsOf(doom, figure.id).find((node) => propOf(node, "name") === "Model")
  const picture = model ? pictureOf(model) : undefined
  const hiddenNames = new Set(read.view.hidden.map(({ on }) => on))
  const pins = picture
    ? read.view.pins.flatMap(({ on, across, behind, over }): readonly Said[] => {
        if (over !== undefined && !hiddenNames.has(on))
          return [
            {
              code: "figure-pin-off",
              says: `${quote(on)} shows nowhere from this camera, or too thin to see, so its dot sits on ${quote(over)}, in front of it. Turn the camera, cut the figure open with studio.section, or give ${quote(over)} a material with finish:"ghost" so ${quote(on)} shows.`,
            },
          ]
        if (behind !== undefined)
          return [
            {
              code: "figure-pin-off",
              says: `The dot for ${quote(on)} lands where ${quote(behind)} shows through it, so its leader seems to point at ${quote(behind)}. Give ${quote(on)} a material with transmission 0, or pin ${quote(behind)} instead.`,
            },
          ]
        const size = across * picture.w
        if (size <= 0 || size >= room.dot * 2 || hiddenNames.has(on)) return []
        return [
          {
            code: "figure-pin-off",
            says: `${quote(on)} is ${size.toFixed(1)} px across on the slide, under twice the leader's dot, so the dot and its ring hide it. Scale ${quote(on)} by ${String(Math.ceil((room.dot * 2 * room.tenth) / size) / room.tenth)}, or pin a larger part.`,
          },
        ]
      })
    : []
  const moved = new Map(read.view.pins.flatMap(({ on, over }) => (over === undefined ? [] : [[on, over] as const])))
  const hidden = picture
    ? read.view.hidden.map((each) => {
        const found = hiddenProblem(each)
        const over = moved.get(each.on)
        return over === undefined
          ? found
          : { ...found, says: `${found.says} Until then its dot sits on ${quote(over)}, in front of it.` }
      })
    : []
  return [...read.geometry, ...pins, ...hidden]
}
