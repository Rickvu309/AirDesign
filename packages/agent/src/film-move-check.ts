import * as doom from "@airdesign/doom"
import { filmSounds } from "@airdesign/taste"

import { type Fields, listed, wrongIn } from "./film-photos.js"
import type { OperationContext } from "./operation.js"

const feel = `Give ${listed(doom.feels)}, { spring: 0 to 1 }, or the four numbers of a curve, the first and third from 0 to 1.`
const share = "Give a number from 0 to 1."
const beats = "Give beats, a number from 0 to 256."
const factor = "Give a number from 0 to 100, where 1 is the design."
const color = "Give a hex of six digits, or one of the film's colors."
const flag = "Give true, or leave it out."

const close = "Give a number from 0.01 to 10: 0.7 is most of the picture."

const layerSounds: readonly string[] = [
  ...filmSounds,
  ...["click", "keys", "tick", "ding", "land", "pop", "swish", "name"],
]

const forms: Readonly<Record<string, string>> = {
  feel,
  at: beats,
  for: beats,
  every: beats,
  plus: "Give beats, a number from -256 to 256.",
  by: `Give ${listed(doom.partings)}.`,
  order: `Give ${listed(doom.partOrders)}.`,
  side: `Give ${listed(doom.moveSides)}.`,
  look: `Give ${listed(doom.grounds)}.`,
  colors: "Give 1 to 5 colors, each a hex of six digits or one of the film's colors.",
  turns: "Give at most 16 turns.",
  how: `Give ${listed(doom.joins)}, or "cut".`,
  part: 'Give the words, or { words: "faster", nth: 2 }.',
  word: 'Give the words, or { words: "faster", nth: 2 }.',
  also: "See at most 64 layers.",
  pivot: "Give two numbers from 0 to 1, across and down: [0, 0] is the top left.",
  pin: "Give two numbers from 0 to 1, across and down: [0, 0] is the top left.",
  steps: "Give 2 to 64 steps, each with at, its beat from the move's start.",
  text: "Give the words it changes to, up to 2,000 characters.",
  repeat: "Give a whole number from 0 to 1,000: how many times more it plays.",
  scale: factor,
  scaleX: factor,
  scaleY: factor,
  opacity: share,
  reveal: share,
  typed: share,
  mark: share,
  weight: 'Give a number from 100 to 900, or a name such as "Bold".',
  fill: color,
  ink: color,
  stroke: color,
  markFill: color,
  mask: flag,
  back: flag,
  caret: flag,
  press: 'Give true for a pointer that presses, or "own" for a layer that gives way by itself.',
  out: flag,
  stay: flag,
  follow: flag,
  bend: "Give a number from -4 to 4: 0.3 is a gentle arc, and a minus goes round the other side.",
  depth: "Give a number from -10 to 10: 0 is the plane of the design, above it is nearer.",
  plays: "Give { from, speed, hold }: seconds, a factor, and true to hold the last frame.",
  beats: "Give 0.5 to 256 beats, in halves.",
  camera: "Give at most 64 moves.",
  moves: "Give a layer at most 32 moves.",
  sound: `Give one of ${listed(layerSounds)}. On a move also { play, loud, plus }.`,
  sounds: "Give at most 32 sounds, each { play, at }, with loud from 0 to 2 and plus in beats.",
  bed: "Give how loud the music is in this shot: 0 is silent, 1 is usual, 2 is the most.",
  loud: "Give a number from 0 to 2: 1 is how loud it usually is.",
}

const reads = (reader: (raw: unknown) => unknown, value: unknown) => {
  try {
    reader(value)
    return true
  } catch {
    return false
  }
}

function holds(name: string, field: string, value: unknown, alone: (field: string, value: unknown) => boolean) {
  if (name !== "steps" || (field !== "at" && field !== "feel")) return alone("to", { [field]: value })
  return field === "at" ? alone("at", value) : alone("feel", value)
}

const starts: ReadonlySet<string> = new Set(["at", "with", "after", "before"])

function sounds({ sound }: Pick<doom.Move, "sound">) {
  const play = typeof sound === "object" && sound !== null ? sound.play : sound
  return play === undefined || layerSounds.includes(play)
}

function wrongField(
  fields: Fields,
  alone: (field: string, value: unknown) => boolean,
): readonly [string, string] | undefined {
  for (const [name, value] of Object.entries(fields)) {
    if (alone(name, value)) continue
    const inside: readonly (readonly [string, Fields])[] =
      name === "steps" && Array.isArray(value)
        ? value.map((step: Fields, index) => [`steps.${String(index)}`, step] as const)
        : name === "from" || name === "to"
          ? [[name, value as Fields]]
          : []
    for (const [path, pose] of inside)
      for (const [field, each] of Object.entries(pose))
        if (!holds(name, field, each, alone)) return [`${path}.${field}`, forms[field] ?? "Give a number."]
    return [name, forms[name] ?? "Give a number."]
  }
  return undefined
}

export function checkMotion(at: OperationContext, motion: doom.Motion) {
  if (motion.moves.some((move) => !sounds(move))) wrongIn(at)("sound", forms.sound!)
  if (reads(doom.readMotion, motion)) return
  const { moves, ...beside } = motion
  const found =
    wrongField(beside, (name, value) => reads(doom.readMotion, { moves: [], [name]: value })) ??
    moves
      .map(({ id, ...move }) =>
        wrongField(move, (name, value) => reads(doom.readMotion, { moves: [{ id, [name]: value }] })),
      )
      .find((fault) => fault !== undefined)
  wrongIn(at)(...(found ?? (["moves", forms.moves!] as const)))
}

const plainColors = [{ var: "background" }]

function groundParts({ turns = [], ...ground }: NonNullable<doom.Timing["ground"]>, alone: (made: Fields) => boolean) {
  const among = (more: Fields) => alone({ ground: { look: "plain", colors: plainColors, ...more } })
  return [
    ["ground.", ground, (name: string, value: unknown) => among({ [name]: value })],
    ...turns.map((turn, index) => {
      const holds = (name: string, value: unknown) => among({ turns: [{ colors: plainColors, [name]: value }] })
      return [`ground.turns.${String(index)}.`, turn, holds] as const
    }),
    ["ground.", { turns }, (name: string, value: unknown) => among({ [name]: value })],
  ] as const
}

export function checkTiming(at: OperationContext, timing: doom.Timing) {
  const lists = [timing, timing.join ?? {}, ...(timing.camera ?? [])]
  if (!lists.every(sounds)) wrongIn(at)("sound", forms.sound!)
  const strange = (timing.sounds ?? []).findIndex(({ play }) => play === "none" || !layerSounds.includes(play))
  if (strange >= 0) wrongIn(at)(`sounds.${String(strange)}.play`, forms.sound!)
  if (reads(doom.readTiming, timing)) return
  const { camera = [], join = {}, sounds: extra = [], ground, ...rest } = timing
  const alone = (made: Fields) => reads(doom.readTiming, { beats: 1, ...made })
  const inside: readonly (readonly [string, Fields, (name: string, value: unknown) => boolean])[] = [
    ["", rest, (name, value) => alone({ [name]: value })],
    ["join.", join, (name, value) => alone({ join: { how: "fade", [name]: value } })],
    ...(ground === undefined ? [] : groundParts(ground, alone)),
    ...camera.map((look, index) => {
      const holds = (name: string, value: unknown) => alone({ camera: [{ at: 0, [name]: value }] })
      return [`moves.${String(index)}.`, look, holds] as const
    }),
    ...extra.map((one, index) => {
      const holds = (name: string, value: unknown) =>
        alone({ sounds: [{ play: "hit", ...(starts.has(name) ? {} : { at: 0 }), [name]: value }] })
      return [`sounds.${String(index)}.`, one, holds] as const
    }),
  ]
  for (const [path, fields, holds] of inside) {
    const found = wrongField(fields, holds)
    if (found !== undefined) wrongIn(at)(`${path}${found[0]}`, found[0] === "fill" ? close : found[1])
  }
  const bare = camera.findIndex(({ at: when }) => when === undefined)
  if (bare < 0 && extra.length > 32) wrongIn(at)("sounds", forms.sounds!)
  wrongIn(at)(bare < 0 ? "moves" : `moves.${String(bare)}.at`, bare < 0 ? forms.camera! : beats)
}
