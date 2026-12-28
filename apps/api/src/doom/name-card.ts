import * as doom from "@airdesign/doom"
import { newDeckTheme, startRules } from "@airdesign/taste"

import { markColor, markSlash } from "./name-card-art.js"

const size = { w: 1_200, h: 630 } as const
const edge = 64
const room = { x: edge, y: 130, w: size.w - 2 * edge, h: size.h - 130 - edge } as const
const letters = [144, 120, 96, 80, 64, 52, 44] as const
const line = 1.08
const fancy = /[\u{1D400}-\u{1D7FF}\u{FF01}-\u{FF5E}\u{FFE0}-\u{FFE6}]/gu
const seen = /[\p{L}\p{N}\p{P}\p{S}]/u
const drawn =
  /^[\p{Script=Common}\p{Script=Inherited}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Thai}\p{Script=Devanagari}]+$/u
const tall = /[\p{Script=Arabic}\p{Script=Thai}\p{Script=Devanagari}]/u
const eastern = /[\p{Script=Greek}\p{Script=Cyrillic}]/u
const wide = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}]/u
const themeOf = (name: string): doom.Theme => ({
  ...newDeckTheme,
  colors: { ...newDeckTheme.colors, text: markColor },
  fonts: { heading: eastern.test(name) ? "Source Serif 4" : "Newsreader", body: "Geist" },
})
const flat = { rotation: 0, flipH: false, flipV: false } as const

function widthOf(letter: string): number {
  if (wide.test(letter)) return 1
  if (/[MWmw]/.test(letter)) return 0.98
  if (/\p{Lu}/u.test(letter)) return 0.76
  return /\p{L}/u.test(letter) && !/\p{Script=Latin}/u.test(letter) ? 0.66 : 0.52
}

function emsOf(words: string): number {
  return [...doom.graphemes(words)].reduce((sum, { segment }) => sum + widthOf(segment), 0)
}

function linesOf(name: string, most: number): number {
  let [lines, used] = [1, 0]
  for (const word of name.split(" ")) {
    const width = emsOf(word)
    if (used > 0 && used + width > most) [lines, used] = [lines + 1, 0]
    lines += Math.ceil((used + width) / most) - 1
    used = ((used + width) % most) + 0.3
  }
  return lines
}

function letterSize(name: string): number {
  const longest = Math.max(...name.split(" ").map((word) => (wide.test(word) ? 1 : emsOf(word))))
  const high = tall.test(name) ? 1.5 : line
  const fits = (px: number) => longest * px <= room.w && (linesOf(name, room.w / px) * high + 0.3) * px <= room.h
  return letters.find(fits) ?? letters.at(-1)!
}

const words = (chars: string, px: number, given: Partial<doom.Text>): doom.Text => ({
  chars,
  spans: [{ end: chars.length, size: px }],
  paras: [{ lineHeight: line }],
  style: "title",
  resize: "fixed",
  alignV: "center",
  ...given,
})

const stroke = (d: string, weight: number, color: doom.Color): doom.TreeNode => ({
  type: "shape",
  props: {
    box: { x: edge, y: 50, w: 32, h: 32, ...flat },
    geometry: { kind: "path", d },
    strokes: [{ kind: "solid", color }],
    stroke: { weight, align: "center", dash: "solid" },
  },
})

export function nameCard(given: string) {
  const name = given
    .replace(fancy, (letter) => letter.normalize("NFKC"))
    .replace(/\s+/g, " ")
    .trim()
  if (!seen.test(name) || !drawn.test(name) || name === startRules.deckName.motion) return undefined
  const { doom: fold, slides } = doom.doomFromTree({
    theme: themeOf(name),
    size: { ...size, product: "motion" },
    slides: [
      {
        props: { timing: { beats: 4 } },
        children: [
          stroke("M0.203 0.891L0.5 0.109L0.797 0.891", 3.5, { var: "text" }),
          stroke("M0.094 0.688L0.906 0.469", 2.5, markSlash),
          {
            type: "shape",
            props: {
              box: { x: 108, y: 48, w: 400, h: 36, ...flat },
              text: words("AirDesign", 24, { style: "label", spans: [{ end: 9, size: 24, tracking: -0.5 }] }),
            },
          },
          {
            type: "shape",
            props: { box: { ...room, ...flat }, text: words(name, letterSize(name), { overflow: "ellipsis" }) },
          },
        ],
      },
    ],
  })
  return { key: JSON.stringify(["name", name]), fold, shots: slides }
}
