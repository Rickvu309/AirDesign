import { createHash } from "node:crypto"

import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import sharp from "sharp"
import { afterAll, expect, it } from "vitest"

import { pictureLimits, ServerPictures } from "../picture/server-pictures.js"
import { FontSource } from "../platform/font-source.js"
import { LocalOriginalStore } from "../platform/local-original-store.js"
import type { Sql } from "../platform/pool.js"
import { plainDrawing, viewSvg } from "../platform/svg-draw.js"
import { deckExporter } from "./agent-export.js"

type Fill = Omit<doom.ImagePaint, "kind" | "asset">

const deck = "deck" as DeckId
const email = "one@example.com"
const originals = new LocalOriginalStore()
const db = {
  query: async (_: string, values: readonly unknown[]) => ({
    rows: [{ key: `media/${String(values.at(-1))}`, bytes: 1, account: email, fits: true, film: false }],
  }),
} as unknown as Sql
const fonts = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})
const pictures = new ServerPictures({ ...pictureLimits, ms: 60_000 })

afterAll(async () => {
  await pictures.close()
})

const svg = (inside: string, root = `viewBox="0 0 100 100"`) =>
  new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" ${root}>${inside}</svg>`)

const stops = `<stop offset="0" stop-color="orange"/><stop offset=".6" stop-color="red"/><stop offset="1" stop-color="blue"/>`
const plain = [
  svg(`<path d="M5 5H95V95H5Z M30 30V70H70V30Z" fill="green"/><circle cx="50" cy="50" r="12" fill="red"/>`),
  svg(
    `<path d="M10 80L50 20L90 80" fill="none" stroke="blue" stroke-width="6" stroke-linecap="round" stroke-dasharray="14 9"/>`,
  ),
  svg(
    `<defs><linearGradient id="a" x1="0%" x2="100%">${stops}</linearGradient></defs><rect x="8" y="20" width="84" height="60" rx="14" fill="url(#a)"/>`,
  ),
  svg(
    `<radialGradient id="a" gradientUnits="userSpaceOnUse" cx="40" cy="40" r="50">${stops}</radialGradient><ellipse cx="50" cy="50" rx="45" ry="30" fill="url(#a)" transform="rotate(20 50 50)"/>`,
  ),
  svg(
    `<clipPath id="c"><circle cx="50" cy="50" r="40"/></clipPath><g clip-path="url(#c)"><rect width="100" height="55" fill="blue"/><rect y="55" width="100" height="45" fill="yellow"/></g>`,
  ),
  svg(
    `<g opacity=".5"><rect x="10" y="10" width="50" height="50" fill="red"/><rect x="40" y="40" width="50" height="50" fill="blue"/></g>`,
  ),
  svg(`<path d="M20 20H492V492H20Z M140 140V372H372V140Z"/>`, `width="24" height="24" viewBox="0 0 512 512"`),
  svg(
    `<g transform="translate(0,300) scale(0.1,-0.1)"><path d="M500 500L5500 500L3000 2600Z" fill="orange" stroke="black" stroke-width="150" stroke-linejoin="round"/></g>`,
    `viewBox="0 0 600 300"`,
  ),
]
const lettered = svg(`<text x="5" y="60" font-size="40">Acme</text>`)
const scripted = svg(`<script>alert(1)</script><rect width="50" height="50" onclick="alert(1)" fill="green"/>`)

function stored(bytes: Uint8Array): string {
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  originals.objects.set(`media/${sha256}`, bytes)
  return sha256
}

function slideOf(drawings: readonly Uint8Array[], fill: Fill) {
  const { doom: fold, slides } = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: drawings.map((bytes, at) => ({
          type: "shape" as const,
          props: {
            box: {
              x: 61 + (at % 4) * 463,
              y: 77 + Math.floor(at / 4) * 487,
              w: 411,
              h: 411,
              rotation: 0,
              flipH: false,
              flipV: false,
            },
            fills: [{ kind: "image" as const, asset: stored(bytes), ...fill }],
          },
        })),
      },
    ],
  })
  return { fold, slides }
}

async function pdfOf(drawings: readonly Uint8Array[], fill: Fill = { fit: "fit" }) {
  const { fold, slides } = slideOf(drawings, fill)
  let file: Uint8Array | undefined
  const exportDeck: ServerPictures["exportDeck"] = async (asked) => {
    const made = await pictures.exportDeck(asked)
    if ("bytes" in made) file = made.bytes
    return made
  }
  const deps = {
    db,
    account: email,
    pictures: { exportDeck } as ServerPictures,
    originals,
    mint: () => "file",
    fonts,
    stores: 1e12,
    exported: undefined,
  }
  await deckExporter(deps)(deck, fold, { format: "pdf", slides })
  if (file === undefined) throw new Error("no file")
  return { bytes: file.byteLength, pictures: Buffer.from(file).toString("latin1").split("/Subtype /Image").length - 1 }
}

const ways = {
  vectors: (bytes: Uint8Array) => plainDrawing(email, bytes, { width: 411, height: 411 }),
  pictures: (bytes: Uint8Array) => viewSvg(email, bytes, 1_024),
}

async function shotOf(way: keyof typeof ways) {
  const { fold, slides } = slideOf(plain, { fit: "fit" })
  const shown = new Map<string, Uint8Array>()
  for (const bytes of plain) {
    const made = await ways[way](bytes)
    if (typeof made !== "object" || "refusal" in made) throw new Error(`no ${way}`)
    expect(made.kind).toBe(way === "vectors" ? "svg" : "png")
    shown.set(stored(bytes), made.bytes)
  }
  const asset = async (name: string) => shown.get(name)
  const asked = { account: email, key: way, fold, slide: slides[0]!, width: 1_920, sources: { fonts, asset } }
  const shot = await pictures.paint(asked)
  if (typeof shot !== "string") throw new Error(JSON.stringify(shot))
  return sharp(Buffer.from(shot, "base64")).blur(1.5).removeAlpha().raw().toBuffer()
}

it("hands a person a small PDF of plain drawings, with no picture in it", async () => {
  const file = await pdfOf(plain)
  expect(file.pictures).toBe(0)
  expect(file.bytes).toBeLessThan(20_000)
}, 60_000)

it("shows an agent the same slide whether plain drawings are painted as vectors or as pictures", async () => {
  const [vectors, drawn] = [await shotOf("vectors"), await shotOf("pictures")]
  expect(vectors.length).toBe(drawn.length)
  expect(vectors.filter((value) => value < 200).length).toBeGreaterThan(500_000)
  expect(vectors.filter((value, at) => Math.abs(value - drawn[at]!) > 48).length).toBeLessThan(24)
}, 60_000)

it("keeps the picture for words, and for a drawing that is tiled or toned", async () => {
  const [mark] = plain
  expect((await pdfOf([lettered])).pictures).toBeGreaterThan(0)
  expect((await pdfOf([mark!], { fit: "tile" })).pictures).toBeGreaterThan(0)
  expect((await pdfOf([mark!], { fit: "fit", filters: { exposure: 0.5 } })).pictures).toBeGreaterThan(0)
}, 60_000)

it("paints a drawing without the script it came with", async () => {
  expect((await pdfOf([scripted])).pictures).toBe(0)
}, 60_000)
