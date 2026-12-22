import {
  advise,
  BlockPropertyError,
  type Property,
  choice,
  drawBlock,
  originBox,
  plotFrame,
  text,
  counts,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  type Letter,
  type Look,
  type Stroke,
  balloonStyles,
  leastAt,
  letterBalloon,
  letteringFace,
  letteringFacts,
  lookNames,
  naturalSize,
  stressOf,
  stressRuns,
} from "../../../families/lettering/index.js"
import { scripts, trueInk } from "../../../families/manga/index.js"

const looks = {
  leading: "{sizing.balloon.leading}",
  padX: "{sizing.balloon.padX}",
  padY: "{sizing.balloon.padY}",
  boxPadX: "{sizing.balloon.boxPadX}",
  boxPadY: "{sizing.balloon.boxPadY}",
  aspect: "{sizing.balloon.aspect}",
  boxAspect: "{sizing.balloon.boxAspect}",
  aspectWeight: "{sizing.balloon.aspectWeight}",
  lonelyCost: "{sizing.balloon.lonelyCost}",
  runOnCost: "{sizing.balloon.runOnCost}",
  squashLeast: "{sizing.balloon.squashLeast}",
  squashMost: "{sizing.balloon.squashMost}",
  squashSteps: "{sizing.balloon.squashSteps}",
  swell: "{sizing.balloon.swell}",
  hug: "{sizing.balloon.hug}",
  shoulder: "{sizing.balloon.shoulder}",
  full: "{sizing.balloon.full}",
  brush: "{sizing.balloon.brush}",
  edge: "{sizing.balloon.edge}",
  shoutReach: "{sizing.balloon.shoutReach}",
  cloudReach: "{sizing.balloon.cloudReach}",
  radioReach: "{sizing.balloon.radioReach}",
  slack: "{sizing.balloon.slack}",
  textHeight: "{sizing.balloon.textHeight}",
  tailLeast: "{sizing.balloon.tailLeast}",
  thoughtLeast: "{sizing.balloon.thoughtLeast}",
  tailGap: "{sizing.balloon.tailGap}",
  wideMost: "{sizing.balloon.wideMost}",
  tallMost: "{sizing.balloon.tallMost}",
  tailRoom: "{sizing.balloon.tailRoom}",
  tailBase: "{sizing.balloon.tailBase}",
  tailBend: "{sizing.balloon.tailBend}",
  placeSteps: "{sizing.balloon.placeSteps}",
  spikeEvery: "{sizing.balloon.spikeEvery}",
  spikeShort: "{sizing.balloon.spikeShort}",
  spikesLeast: "{sizing.balloon.spikesLeast}",
  spikesMost: "{sizing.balloon.spikesMost}",
  bumpEvery: "{sizing.balloon.bumpEvery}",
  bumpRound: "{sizing.balloon.bumpRound}",
  bumpsLeast: "{sizing.balloon.bumpsLeast}",
  bumpsMost: "{sizing.balloon.bumpsMost}",
  jagEvery: "{sizing.balloon.jagEvery}",
  jagsLeast: "{sizing.balloon.jagsLeast}",
  jagsMost: "{sizing.balloon.jagsMost}",
  zig: "{sizing.balloon.zig}",
  bolts: "{sizing.balloon.bolts}",
  bubbles: "{sizing.balloon.bubbles}",
  bubble: "{sizing.balloon.bubble}",
  bubbleShrink: "{sizing.balloon.bubbleShrink}",
  bubbleRoom: "{sizing.balloon.bubbleRoom}",
  neck: "{sizing.balloon.neck}",
  neckInset: "{sizing.balloon.neckInset}",
  neckPinch: "{sizing.balloon.neckPinch}",
  pairShift: "{sizing.balloon.pairShift}",
  pairStep: "{sizing.balloon.pairStep}",
  pairGap: "{sizing.balloon.pairGap}",
  thin: "{sizing.balloon.thin}",
  heavy: "{sizing.balloon.heavy}",
  whisper: "{sizing.balloon.whisper}",
} as const satisfies Record<(typeof lookNames)[number], `{${string}}`>

const letterAlias = (style: string) => (style === "shout" ? "{part.balloon.shoutLetter}" : "{part.balloon.letter}")
const letterOf = (style: string, kit: Kit) => kit.number(letterAlias(style))
const leastOf = (kit: Kit) => kit.number("{part.balloon.leastLetter}")

const mouthOf = (tail: readonly number[]) => (tail.length === 2 ? ([tail[0]!, tail[1]!] as const) : undefined)

const stretched = ({ w, h }: { readonly w: number; readonly h: number }, kit: Kit) => ({
  w: w * (kit.number("{layout.slide.w}") / kit.number("{sizing.balloon.standardWidth}")),
  h,
})

const lookOf = (kit: Kit): Look =>
  Object.fromEntries(Object.entries(looks).map(([name, variable]) => [name, kit.number(variable)])) as Look

const point: Property<readonly number[]> = {
  type: "[x, y]: the speaker's mouth, measured from the balloon box's top left, or [] for no tail",
  default: [],
  accepts: (value): value is readonly number[] =>
    Array.isArray(value) &&
    (value.length === 0 ||
      (value.length === 2 && value.every((each) => typeof each === "number" && Number.isFinite(each)))),
}

type Light = "ink" | keyof typeof scripts
const scriptNames = Object.keys(scripts) as readonly (keyof typeof scripts)[]
const lights: readonly Light[] = ["ink", ...scriptNames]
type Colour = `{${string}}` | { readonly var: "background" | "text" }
type Paints = Readonly<Record<"ink" | "paper" | "veil", Colour>>
const veiled = "{opacity.650}" as const

const paintsOf = (light: Light): Paints =>
  light === "ink"
    ? { paper: { var: "background" }, ink: { var: "text" }, veil: { var: "background" } }
    : { paper: trueInk.white, ink: trueInk.black, veil: scripts[light].rim }

const fillOf = (paints: Paints, fill: "ink" | "paper" | "veil") => ({
  kind: "solid" as const,
  color: paints[fill],
  ...(fill === "veil" ? { opacity: veiled } : {}),
})

const advice = "Or shorten the line."

const guidance = [
  "One balloon per line of dialogue. Give the box and the text: the outline fills the box, and the words are set as large as fit, down to a smaller size, centred in balanced lines with room for Vietnamese marks. A box too small even then grows to the least size that fits, and the answer names it.",
  "Style speech is a soft oval, thought a cloud with shrinking bubbles, shout a spiky burst in capitals, whisper a dashed oval, radio a jagged outline for a phone or speaker, narration a square caption box with no tail, dark a black oval with white words for a menacing or inhuman voice, caption a narration box in italic capitals on a see-through fill.",
  "light names the scene's colour script on a colour page: fire, rain, gate, shadow, dusk or day. Under a light, words are set in capitals, ink prints true black, paper true white, and a caption takes the script's light colour.",
  "tail is the speaker's mouth as [x, y] from the box's top left. The tail runs to just short of the mouth and stays inside the box, so stretch the box toward the speaker until it reaches the mouth; a mouth outside the box ends the tail at the box edge. Leave tail [] for no tail. For a voice off panel, let the box touch the panel edge and point past it.",
  "then adds a second beat for the same speaker: a second balloon joined by a neck, below the first.",
  'Wrap a word in ** to stress it in bold italic, as in "Lại **trễ** nữa!". Letter a panel\'s balloons in the order they are read: top before bottom, then in the direction the panels run. Findings name a balloon that covers a face or another balloon, or reads out of order, with the place to move it.',
  "To reletter, update props text; the balloon refits.",
].join("\n\n")

type Lettering = { readonly letter: Letter; readonly stress: ReturnType<typeof stressOf> }

const layer = (
  paints: Paints,
  stroke: Stroke,
  height: number,
  lettering: Lettering | undefined,
  style: string,
  house: number,
) => {
  const { x, y, w, h } = stroke.bounds
  const letter = lettering?.letter
  const chars = letter?.lines.join("\n") ?? ""
  return drawBlock({
    type: "shape",
    name: stroke.name,
    props: {
      geometry: { kind: "path", d: stroke.d },
      plot: { x: [x, x + w] as const, y: [height - y - h, height - y] as const },
      fills: stroke.fill === undefined ? [] : [fillOf(paints, stroke.fill)],
      strokes: stroke.stroke === undefined ? [] : [{ kind: "solid", color: paints[stroke.stroke] }],
      stroke: { weight: stroke.width ?? 0, align: "center", dash: stroke.dash === true ? "dash" : "solid" },
      ...(letter === undefined
        ? {}
        : {
            text: {
              chars,
              spans: stressRuns(chars, lettering!.stress).map(({ end, stressed }) => ({
                end,
                font: letteringFace,
                bold: true,
                ...(stressed || style === "caption" ? { italic: true } : {}),
                size: letter.size === house ? letterAlias(style) : letter.size,
                color: style === "dark" ? paints.paper : paints.ink,
                ...(letter.upper ? { case: "upper" as const } : {}),
              })),
              paras: letter.lines.map(() => ({ align: "center" as const, lineHeight: letter.leading / letter.size })),
              style: "body" as const,
              resize: "fixed" as const,
              alignV: "center" as const,
              wrap: "none" as const,
              padding: {
                t: letter.rect.y - y,
                r: x + w - letter.rect.x - letter.rect.w,
                b: y + h - letter.rect.y - letter.rect.h,
                l: letter.rect.x - x,
              },
            },
          }),
    },
  })
}

const rules = counts({ held: 480 })

export const balloon = defineBlock({
  name: "balloon",
  evidence: ["A clip or a sequence of scenes"],
  layout: "plot",
  purpose: "Letter one line of manga or comic dialogue in a balloon that points at its speaker.",
  guidance,
  advice,
  minimum: ({ text: words, then, style, light }, _form, kit) => ({
    w: leastAt(
      {
        text: stressOf(words).plain,
        then: stressOf(then).plain,
        size: letterOf(style, kit),
        least: leastOf(kit),
        style,
        tail: undefined,
        caps: light !== "ink",
      },
      lookOf(kit),
      0,
    ).w,
  }),
  props: {
    text: text("Anh đến muộn rồi.", "the words in the balloon; wrap a word in ** to stress it"),
    then: text("", "a second beat for the same speaker in a joined balloon, or empty"),
    style: choice(balloonStyles, "speech"),
    tail: point,
    light: choice(lights, "ink"),
  },
  variants: [],
  fitWidth: true,
  growsToMinimum: true,
  fitHeight: true,
  build: ({ text: words, then, style, tail, light }, kit, _form, width, height) => {
    const size = letterOf(style, kit)
    if (words.trim() === "")
      throw new BlockPropertyError("text", "balloon: the text is empty. Give the words the balloon says.")
    for (const [field, value] of [
      ["text", words],
      ["then", then],
    ] as const) {
      const held = [...value].length
      if (held > rules.held)
        throw new BlockPropertyError(
          field,
          `balloon: a balloon holds up to ${String(rules.held)} characters and this has ${String(held)}. Split the words into two balloons.`,
        )
      if (held > letteringFacts.mostCharacters)
        advise(
          field,
          "block-words",
          `the words take ${String(held)} characters, and a balloon reads best at ${String(letteringFacts.mostCharacters)} or fewer. Split them into two balloons.`,
        )
    }
    const look = lookOf(kit)
    const stress = [stressOf(words), stressOf(then)]
    const ask = {
      text: stress[0]!.plain,
      then: stress[1]!.plain,
      size,
      least: leastOf(kit),
      style,
      tail: mouthOf(tail),
      caps: light !== "ink",
    }
    const natural = width === undefined ? stretched(naturalSize(ask, look), kit) : naturalSize(ask, look)
    const { places } = letteringFacts
    const even = (value: number) => Math.round(value * places) / places
    const narrowest = leastAt(ask, look, 0).w
    const across = Math.max(even(width ?? natural.w), narrowest)
    const need = leastAt(ask, look, across)
    if (width !== undefined && height !== undefined && even(width) >= narrowest && even(height) < need.h)
      throw new BlockPropertyError(
        "box.h",
        `balloon is at least ${String(need.h)} px tall at this width. Give box.h of ${String(need.h)} or more. ${advice}`,
      )
    const room = { w: across, h: Math.max(even(height ?? natural.h), need.h) }
    const lettered = letterBalloon(ask, room, look)
    if ("refused" in lettered)
      throw new BlockPropertyError(
        "box",
        `balloon: these words need a box at least ${String(lettered.need.w)} x ${String(lettered.need.h)} px. ${advice}`,
      )
    const plot = {
      box: originBox(room.w, room.h),
      sizing: { w: "fixed", h: "fixed", minH: need.h },
      x: { kind: "linear", min: 0, max: room.w },
      y: { kind: "linear", min: 0, max: room.h },
    } as const
    return plotFrame(
      "Balloon block",
      plot,
      lettered.strokes.map((stroke) => {
        const at = lettered.letters.findIndex(({ on }) => on === stroke.name)
        return layer(
          paintsOf(light),
          stroke,
          room.h,
          at < 0 ? undefined : { letter: lettered.letters[at]!, stress: stress[at]! },
          style,
          size,
        )
      }),
    )
  },
})
