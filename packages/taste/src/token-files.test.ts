import { namedColor, resolveVariables } from "@airdesign/doom"
import { defineConfig, parse } from "@terrazzo/parser"
import { describe, expect, it } from "vitest"

import { tokensOf, formats, tokenLayerOf, styles, variableLayersOf, variablesOf } from "./index.js"

const looks = styles.flatMap((style) =>
  [
    { label: style.id, theme: style.theme },
    ...style.variants.map((variant) => ({ label: `${style.id} ${variant.name}`, theme: variant.theme })),
  ].flatMap((look) =>
    formats.map((format) => ({
      label: `${look.label} ${format.name}`,
      theme: look.theme,
      size: { w: format.variables["layout.slide.w"] as number, h: format.variables["layout.slide.h"] as number },
    })),
  ),
)

const wide = { w: 1920, h: 1080 }
const neutral = styles.find((style) => style.id === "neutral")!.theme
const at = (tree: unknown, path: string) =>
  path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], tree)

describe("design token files", () => {
  it.each(looks)("imports its own export of $label to the same values", ({ theme, size }) => {
    const { layer, problems } = tokenLayerOf(tokensOf(theme, size))
    expect(problems).toEqual([])
    const imported = resolveVariables([layer])
    expect(imported.problems).toEqual([])
    expect(imported.variables).toEqual(variablesOf(theme, size))
  })

  it.each(looks)("writes $label as a tree Terrazzo parses without errors", async ({ theme, size }) => {
    const { tokens } = await parse(
      { filename: new URL("file:///airdesign.tokens.json"), src: JSON.stringify(tokensOf(theme, size)) },
      { config: defineConfig({ lint: { rules: { "core/consistent-naming": "off" } } }, { cwd: new URL("file:///") }) },
    )
    const { layer } = tokenLayerOf(tokensOf(theme, size))
    expect(Object.keys(tokens).sort()).toEqual(
      Object.keys(layer)
        .filter((name) => name !== "chart.niceSteps")
        .sort(),
    )
    const rule = namedColor(variablesOf(theme, size)["color.rule"] as string)!
    expect(tokens["color.rule"]!.$value).toMatchObject({ hex: theme.colors[rule.var] })
  })

  it("writes colours, tints, sizes and letter spacing so other tools read them", () => {
    const tree = tokensOf(neutral, wide)
    const variables = variablesOf(neutral, wide)
    expect(at(tree, "color.palette.text")).toEqual({
      $type: "color",
      $value: expect.objectContaining({ colorSpace: "srgb", hex: neutral.colors.text }),
    })
    expect(at(tree, "color.rule")).toEqual({
      $type: "color",
      $value: "{color.palette.text}",
      $extensions: { "app.airdesign": { tint: 0.85 } },
    })
    expect(at(tree, "gap.group")).toEqual({ $type: "dimension", $value: "{space.300}" })
    expect(at(tree, "space.300")).toEqual({ $type: "dimension", $value: { value: 24, unit: "px" } })
    expect(at(tree, "sizing.marker.$root")).toEqual({ $type: "dimension", $value: { value: 44, unit: "px" } })
    const body = variables["text.body"] as { readonly fontSize: number; readonly letterSpacing: number }
    expect(at(tree, "tracking.body")).toEqual({
      $type: "dimension",
      $value: { value: expect.closeTo(body.letterSpacing * body.fontSize, 2), unit: "px" },
      $extensions: { "app.airdesign": { em: body.letterSpacing } },
    })
  })

  it("lets a brand file override its own names and nothing else", () => {
    const nhs = styles.find((style) => style.id === "clinical")!.theme.colors
    const components = (hex: string) =>
      [1, 3, 5].map((at) => Math.round((Number.parseInt(hex.slice(at, at + 2), 16) / 255) * 1000) / 1000)
    const brand = {
      color: {
        $type: "color",
        palette: {
          accent1: {
            $value: { colorSpace: "srgb", components: components(nhs.accent1), hex: nhs.accent1.toUpperCase() },
          },
          accent2: { $value: { colorSpace: "srgb", components: components(nhs.accent2) } },
        },
      },
      font: { heading: { $type: "fontFamily", $value: ["Frutiger", "Arial", "sans-serif"] } },
    }
    const { layer, problems } = tokenLayerOf(brand)
    expect(problems).toEqual([])
    expect(layer).toEqual({
      "color.palette.accent1": nhs.accent1,
      "color.palette.accent2": nhs.accent2,
      "font.heading": "Frutiger",
    })

    const base = variablesOf(neutral, wide)
    const branded = resolveVariables([...variableLayersOf(neutral, wide), layer])
    expect(branded.problems).toEqual([])
    const headingStyles = Object.keys(base).filter(
      (name) => (base[name] as { readonly fontFamily?: string }).fontFamily === base["font.heading"],
    )
    const changed = Object.keys(base).filter(
      (name) => JSON.stringify(base[name]) !== JSON.stringify(branded.variables[name]),
    )
    expect(changed.sort()).toEqual(
      ["color.palette.accent1", "accent1", "color.palette.accent2", "accent2", "font.heading", ...headingStyles].sort(),
    )
  })

  it("reads a typography token's weight name and letter spacing in px", () => {
    const { layer, problems } = tokenLayerOf({
      text: {
        body: {
          $type: "typography",
          $value: {
            fontFamily: "{font.body}",
            fontSize: { value: 32, unit: "px" },
            fontWeight: "semi-bold",
            lineHeight: 1.4,
            letterSpacing: { value: 0.64, unit: "px" },
          },
        },
      },
    })
    expect(problems).toEqual([])
    expect(layer).toEqual({
      "text.body": { fontFamily: "{font.body}", fontSize: 32, fontWeight: 600, lineHeight: 1.4, letterSpacing: 0.02 },
    })
  })

  it("refuses what it cannot read, naming the token's path", () => {
    const { layer, problems } = tokenLayerOf({
      color: { palette: { accent1: { $type: "color", $value: { colorSpace: "display-p3", components: [1, 0, 0] } } } },
      motion: { fast: { $type: "duration", $value: { value: 120, unit: "ms" } } },
      space: { 100: { $type: "dimension", $value: { value: 0.5, unit: "rem" } } },
      tracking: { body: { $type: "dimension", $value: { value: 1, unit: "px" } } },
      size: { 16: { $value: 16 } },
      shadow: { soft: { $type: "shadow", $value: [] } },
      radius: { small: { $type: "dimension", $value: { value: 4, unit: "px" } } },
    })
    expect(layer).toEqual({ "radius.small": 4 })
    expect(problems.map((problem) => problem.split(":")[0])).toEqual([
      "color.palette.accent1",
      "motion.fast",
      "space.100",
      "tracking.body",
      "size.16",
      "shadow.soft",
    ])
  })
})
