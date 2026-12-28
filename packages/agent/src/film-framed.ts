import * as doom from "@airdesign/doom"
import { say, type Said } from "@airdesign/taste"
import { named } from "./layer-words.js"

const framedWords = {
  tiny: say`these words stay smaller than 26 px, so nobody reads them on a phone. Make them larger, bring the camera close, or hide them in this format.`,
  cut: say`the edge of the picture cuts these words while they stand still, and they are never seen whole. Move them, break the line, or give the camera more room.`,
  top: say`TikTok, Reels and Shorts draw their name and search bar over the top 220 px, where these words rest. Move them down, or the camera up.`,
  bottom: say`TikTok, Reels and Shorts draw the caption over everything below 1536 px, where these words rest. Move them up, or the camera down.`,
  right: say`TikTok, Reels and Shorts draw their buttons right of 920 px, below 1150 px, where these words rest. Move them left or up.`,
} as const
type Framed = keyof typeof framedWords
const leastUsed = { alone: 0.55, small: 2 / 3, words: 40 / 1080 } as const
const mostNames = 3

export type FramedShot = {
  readonly framed: readonly {
    readonly layer: string
    readonly why: Framed
    readonly beat: number
    readonly high: number
  }[]
  readonly used: number
  readonly smallest: number
}
export type FramedCode =
  | "words-cut"
  | "words-tiny"
  | "words-under"
  | "shot-small"
  | "shot-same"
  | "shot-flat"
  | "picture-bars"
type FramedProblem = { readonly code: FramedCode; readonly node: doom.NodeId; readonly note: Said }

const rounded = (value: number) => Math.round(value * 10) / 10
const codeOf = (why: Framed) => (why === "tiny" || why === "cut" ? (`words-${why}` as const) : "words-under")

export function listed(all: readonly Said[]): Said {
  const more = all.length > mostNames ? say` and ${all.length - mostNames} more` : ""
  return say`${all.slice(0, mostNames).reduce((said, one) => say`${said}, ${one}`)}${more}`
}

export const namesOf = (fold: doom.Doom, layers: readonly string[]): Said =>
  listed(layers.map((id) => named(fold, id as doom.NodeId)))

export function framedIn(
  fold: doom.Doom,
  node: doom.NodeId,
  shot: FramedShot,
  toldCut: ReadonlySet<string | undefined>,
): readonly FramedProblem[] {
  const { w, h } = doom.deckOf(fold).size
  const found: FramedProblem[] = []
  const add = (code: FramedCode, note: Said, at = node) => found.push({ code, node: at, note })
  for (const why of Object.keys(framedWords) as Framed[]) {
    const all = shot.framed.filter((each) => each.why === why && !(why === "cut" && toldCut.has(each.layer)))
    const layers = all.map(({ layer }) => layer)
    const [first] = all
    if (first === undefined) continue
    const seen = why === "tiny" ? say`${rounded(first.high * w)} px` : say`beat ${rounded(first.beat)}`
    add(codeOf(why), say`${namesOf(fold, layers)} (${seen}): ${framedWords[why]}`, first.layer as doom.NodeId)
  }
  const small = shot.smallest < leastUsed.words
  if (h > w && shot.used < (small ? leastUsed.small : leastUsed.alone))
    add(
      "shot-small",
      say`The things in this shot use ${Math.round(shot.used * 100)}% of the picture's height, so most of the tall picture stays empty.${small ? say` Its smallest words are ${Math.round(shot.smallest * 1080)} px, and there is room to make them larger.` : say``} Lay it out for a tall picture: stack what stood side by side, make it larger, break the lines.`,
    )
  return found
}

export const notLaid = (shot: doom.NodeId, format: Said): FramedProblem => ({
  code: "shot-same",
  node: shot,
  note: say`Nothing in this shot was laid out for ${format}: it is the source film at another size. Make things larger, stack what stood side by side, and bring the camera close.`,
})

type Nearer = ReadonlyMap<doom.NodeId, number>
const great = { least: 1.6, kept: 2 / 3 } as const

export function flatter(source: Nearer, here: Nearer): readonly FramedProblem[] {
  return [...here].flatMap(([node, nearer]) => {
    const was = source.get(node) ?? 1
    if (was < great.least || nearer - 1 >= (was - 1) * great.kept) return []
    return [
      {
        code: "shot-flat",
        node,
        note: say`The camera comes ${rounded(was)} times closer in the film and only ${rounded(nearer)} times here, so its great moment got small. Let a few words or one thing fill the picture where the film is close, and stay far where it is far.`,
      } as const,
    ]
  })
}

export const barred = (fold: doom.Doom, layers: readonly doom.NodeId[]): FramedProblem => ({
  code: "picture-bars",
  node: layers[0]!,
  note: say`${namesOf(fold, layers)}: the box has another shape here, and the picture in it still shows whole, so it leaves bars. In a call without format, set fit: "fill", or give the box the shape of the picture.`,
})
