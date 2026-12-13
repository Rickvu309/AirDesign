import {
  BlockPropertyError,
  type Property,
  choice,
  drawBlock,
  originBox,
  plotFrame,
  text,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  type Letter,
  type Look,
  type Stroke,
  balloonStyles,
  letterBalloon,
  letteringFace,
  letteringFacts,
  lookNames,
  naturalSize,
} from "../../../families/lettering/index.js"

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
  edge: "{sizing.balloon.edge}",
  shoutReach: "{sizing.balloon.shoutReach}",
  cloudReach: "{sizing.balloon.cloudReach}",
  radioReach: "{sizing.balloon.radioReach}",
  slack: "{sizing.balloon.slack}",
  textHeight: "{sizing.balloon.textHeight}",
  tailShare: "{sizing.balloon.tailShare}",
  tailLeast: "{sizing.balloon.tailLeast}",
  thoughtLeast: "{sizing.balloon.thoughtLeast}",
  tailMost: "{sizing.balloon.tailMost}",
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

const paint = { paper: { var: "background" }, ink: { var: "text" } } as const

const guidance = [
  "One balloon per line of dialogue. Give the box the balloon and its tail may fill, and the text: the balloon fits itself around the words, centred, with balanced lines and room for Vietnamese marks, and grows past a box too small for them.",
  "Style speech is a soft oval, thought a cloud with shrinking bubbles, shout a spiky burst in capitals, whisper a dashed oval, radio a jagged outline for a phone or speaker, narration a square caption box with no tail.",
  "tail is the speaker's mouth as [x, y] from the box's top left, and may lie outside the box. The tail stops halfway to it, inside the box, so leave room on the speaker's side. Leave tail [] for no tail; point it past the panel edge for a voice off panel.",
  "then adds a second beat for the same speaker: a second balloon joined by a neck, below the first.",
  "To reletter, update props text; the balloon refits.",
].join("\n\n")

const layer = (stroke: Stroke, height: number, letter: Letter | undefined, style: string) => {
  const { x, y, w, h } = stroke.bounds
  const chars = letter?.lines.join("\n") ?? ""
  return drawBlock({
    type: "shape",
    name: stroke.name,
    props: {
      geometry: { kind: "path", d: stroke.d },
      plot: { x: [x, x + w] as const, y: [height - y - h, height - y] as const },
      fills: stroke.fill === undefined ? [] : [{ kind: "solid", color: paint[stroke.fill] }],
      strokes: stroke.stroke === undefined ? [] : [{ kind: "solid", color: paint[stroke.stroke] }],
      stroke: { weight: stroke.width ?? 0, align: "center", dash: stroke.dash === true ? "dash" : "solid" },
      ...(letter === undefined
        ? {}
        : {
            text: {
              chars,
              spans: [
                {
                  end: chars.length,
                  font: letteringFace,
                  bold: true,
                  size: letterAlias(style),
                  color: paint.ink,
                  ...(letter.upper ? { case: "upper" as const } : {}),
                },
              ],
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

export const balloon = defineBlock({
  name: "balloon",
  evidence: ["A clip or a sequence of scenes"],
  layout: "plot",
  purpose: "Letter one line of manga or comic dialogue in a balloon that points at its speaker.",
  guidance,
  minimum: ({ text: words, then, style, tail }, _form, kit) =>
    naturalSize({ text: words, then, size: letterOf(style, kit), style, tail: mouthOf(tail) }, lookOf(kit)),
  props: {
    text: text("Anh đến muộn rồi.", "the words in the balloon"),
    then: text("", "a second beat for the same speaker in a joined balloon, or empty"),
    style: choice(balloonStyles, "speech"),
    tail: point,
  },
  variants: [],
  fitWidth: true,
  fitHeight: true,
  build: ({ text: words, then, style, tail }, kit, _form, width, height) => {
    const size = letterOf(style, kit)
    for (const [field, value] of [
      ["text", words],
      ["then", then],
    ] as const)
      if ([...value].length > letteringFacts.mostCharacters)
        throw new BlockPropertyError(
          field,
          `balloon: a balloon holds up to ${String(letteringFacts.mostCharacters)} characters and this has ${String([...value].length)}. Split the words into two balloons.`,
        )
    const look = lookOf(kit)
    const mouth = mouthOf(tail)
    const least = naturalSize({ text: words, then, size, style, tail: mouth }, look)
    const natural = width === undefined ? stretched(least, kit) : least
    const room = { w: Math.max(width ?? 0, natural.w), h: Math.max(height ?? 0, natural.h) }
    const lettered = letterBalloon({ text: words, then, style, tail: mouth, size }, room, look)
    if ("refused" in lettered)
      throw new BlockPropertyError(
        lettered.refused,
        `balloon: this box holds ${String(lettered.fits)} of the ${String(lettered.of)} characters. Give the balloon a larger box or split the words into two balloons.`,
      )
    const plot = {
      box: originBox(room.w, room.h),
      sizing: { w: "fixed", h: "fixed" },
      x: { kind: "linear", min: 0, max: room.w },
      y: { kind: "linear", min: 0, max: room.h },
    } as const
    return plotFrame(
      "Balloon block",
      plot,
      lettered.strokes.map((stroke) =>
        layer(
          stroke,
          room.h,
          lettered.letters.find(({ on }) => on === stroke.name),
          style,
        ),
      ),
    )
  },
})
