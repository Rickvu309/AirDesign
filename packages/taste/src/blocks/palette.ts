import type { Hex } from "@airdesign/doom"
import { BlockPropertyError, type Entry, counts, filled, keysOf, records, text } from "../block-props.js"
import { type Child, columnFrame, drawBlock, originBox, rowFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { inkOn, isPale, rgbOf } from "../swatch-ink.js"
import { defineBlock } from "./define-block.js"
import { paletteSample } from "./palette-art.js"

export const paletteRules = counts({ fewest: 3, most: 8, inRow: 5, listed: 12 })

type Colour = { readonly name: string; readonly hex: Hex; readonly role: string; readonly use: string }

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `palette: ${note}`)
}

function hexOf(raw: string, at: number): Hex {
  const given = raw.trim().replace(/^#?/, "#").toUpperCase()
  if (!/^#[0-9A-F]{6}$/.test(given))
    refuse(
      `colours.${String(at)}.hex`,
      `give colour ${String(at + 1)} as a six-digit hex value, such as ${paletteSample[0].hex}.`,
    )
  return given as Hex
}

function coloursOf(colours: readonly Entry[]): readonly Colour[] {
  if (colours.length < paletteRules.fewest)
    refuse("colours", "give three colours or more. Name one or two colours in the text instead.")
  if (colours.length > paletteRules.most)
    refuse(
      "colours",
      `${String(colours.length)} colours are too many to tell apart. Keep the ${String(paletteRules.most)} a deck uses, or split core and extended colours over two slides.`,
    )
  return colours.map(({ name = "", hex = "", role = "", use = "" }, at) => ({
    name: name.trim(),
    hex: hexOf(hex, at),
    role: role.trim(),
    use: use.trim(),
  }))
}

function chip({ hex, role }: Colour, key: string, compact: boolean): Child {
  const ink = inkOn(hex)
  const pale = isPale(hex)
  return drawBlock({
    type: "shape",
    name: `Colour: ${key} swatch`,
    props: {
      geometry: { kind: "rect" },
      sizing: { w: "fill", h: "fixed" },
      box: originBox(0, compact ? "{part.palette.chip.compact}" : "{part.palette.chip.h}"),
      fills: [{ kind: "solid", color: hex }],
      ...(pale
        ? {
            strokes: [{ kind: "solid", color: { var: "text2" } }],
            stroke: { weight: "{part.palette.outline}", align: "inside", dash: "solid" },
          }
        : {}),
      text: {
        chars: role,
        spans: [{ end: role.length, color: ink, bold: true }],
        paras: [{}],
        style: "label",
        resize: "fixed",
        alignV: "top",
        wrap: "words",
        padding: {
          t: "{part.palette.inset}",
          r: "{part.palette.inset}",
          b: "{part.palette.inset}",
          l: "{part.palette.inset}",
        },
      },
    },
  })
}

function column(kit: Kit, colour: Colour, key: string, compact: boolean): Child {
  return columnFrame(`Colour: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" }, [
    chip(colour, key, compact),
    columnFrame(`Colour: ${key} values`, { sizing: { w: "fill", h: "hug" }, gap: "{space.050}" }, [
      kit.part("label", { name: `Colour: ${key} name`, text: colour.name, size: "heading-compact" }),
      kit.part("key-value", {
        name: `Colour: ${key} hex`,
        key: "HEX",
        value: colour.hex,
        treatment: "identifier",
      }),
      kit.part("key-value", {
        name: `Colour: ${key} rgb`,
        key: "RGB",
        value: rgbOf(colour.hex),
        treatment: "identifier",
      }),
      ...(colour.use === ""
        ? []
        : [
            kit.part("caption", {
              name: `Colour: ${key} use`,
              text: colour.use,
              size: compact ? "compact" : "regular",
            }),
          ]),
    ]),
  ])
}

export const palette = defineBlock({
  name: "palette",
  need: "show",
  purpose: "Show a set of colours with their names, values and where each is used.",
  guidance: `Give ${String(paletteRules.fewest)} to ${String(paletteRules.most)} colours in the order a deck leans on them, most used first. Each colour has a name, its six-digit hex value, a one-word role such as Primary, Accent, Text or Background, and a short line on where it is used. The block works out the RGB values and sets each role on its swatch in an ink that passes 4.5:1 against it. Swatches keep their own colours when the style changes, so an off-palette note on a swatch needs no fix. Up to ${String(paletteRules.inRow)} sit in one row; six to eight sit in two equal rows. Say in the slide title what the palette is for. For a sequential or diverging ramp use a chart's colour scale; for logos use logo-wall.`,
  layout: "grid",
  minimum: { w: "{sizing.palette.minimum.w}" },
  props: {
    colours: {
      ...records(
        { name: filled("Harbour navy"), hex: filled(paletteSample[0].hex), role: text(""), use: text("") },
        paletteSample,
        { min: 1, max: paletteRules.listed },
      ),
      type: `${String(paletteRules.fewest)} to ${String(paletteRules.most)} colour records with name, hex (six digits, such as ${paletteSample[0].hex}), role (one word) and use (where it appears, one short line)`,
    },
  },
  variants: [],
  build: ({ colours }, kit) => {
    const shown = coloursOf(colours)
    const keys = keysOf(shown.map(({ name }) => name))
    const rows = Math.ceil(shown.length / paletteRules.inRow)
    const perRow = Math.ceil(shown.length / rows)
    const compact = rows > 1
    return columnFrame(
      "Palette",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      Array.from({ length: rows }, (_, row) => {
        const placed = shown.slice(row * perRow, (row + 1) * perRow)
        return rowFrame(`Row ${String(row + 1)}`, { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [
          ...placed.map((colour, at) => column(kit, colour, keys[row * perRow + at]!, compact)),
          ...Array.from({ length: perRow - placed.length }, (_, spare) =>
            columnFrame(`Row ${String(row + 1)} spare ${String(spare + 1)}`, { sizing: { w: "fill", h: "hug" } }, []),
          ),
        ])
      }),
    )
  },
  advice: "Give fewer colours, shorter names, or a wider box.",
})
