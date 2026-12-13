import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { loadIcon } from "./icon-nodes.js"
import { IconPreview } from "./icon-art.js"
import { NodeArt } from "./node-art.js"
import { vendor } from "./testing/vendor-colors-art.js"

const navy = testTheme.colors.accent1

const icon = (name: string, x: number, tint?: string): doom.TreeNode => ({
  type: "shape",
  name,
  props: {
    box: { x, y: 0, w: 120, h: 120, rotation: 0, flipH: false, flipV: false },
    geometry: { kind: "icon", name },
    ...(tint === undefined ? {} : { strokes: [{ kind: "solid", color: { var: tint } }] }),
  } as never,
})

async function painted(nodes: readonly doom.TreeNode[]): Promise<string> {
  await Promise.all(nodes.map((node) => loadIcon((node.props as { geometry: { name: string } }).geometry.name)))
  const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: nodes }] })
  const resolved = doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({}))
  return renderToStaticMarkup(
    createElement(
      "div",
      null,
      resolved.map((node) => createElement(NodeArt, { key: node.id, node, assetUrl: () => undefined })),
    ),
  )
}

const paintsIn = (html: string): readonly string[] =>
  [...html.matchAll(/ (?:fill|stroke|stop-color)="(#[0-9a-f]+)"/gi)].map((match) => match[1]!.toLowerCase())

const channelsOf = (hex: string): readonly [number, number, number] => {
  const long = hex.length === 4 ? `#${[...hex.slice(1)].map((part) => part + part).join("")}` : hex
  const at = (index: number) => Number.parseInt(long.slice(index, index + 2), 16)
  return [at(1), at(3), at(5)]
}

const greyPaint = (paint: string): boolean => {
  const [red, green, blue] = channelsOf(paint)
  return red === green && green === blue
}

const svgs = (html: string): readonly string[] => html.match(/<svg[\s\S]*?<\/svg>/g) ?? []
const idsIn = (html: string): readonly string[] => [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]!)
const refsIn = (html: string): readonly string[] =>
  [...html.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map((match) => match[1] ?? match[2]!)

describe("IconArt for a pack icon", () => {
  it("paints the icon in its own colours inside its own viewBox", async () => {
    const html = await painted([icon("aws/lambda", 0)])
    expect(html).toContain('viewBox="0 0 80 80"')
    expect(html).toContain(`fill="${vendor.lambdaOrange}"`)
    expect(html).toContain(`fill="${vendor.knockoutWhite}"`)
    expect(html).not.toContain("stroke=")
  })

  it("gives every copy its own ids, and every reference points inside its own copy", async () => {
    const names = ["azure/functions", "azure/functions", "aws/bedrock-agentcore", "aws/bedrock-agentcore"]
    const html = await painted(names.map((name, at) => icon(name, at * 140)))
    const ids = idsIn(html)
    expect(ids.length).toBeGreaterThanOrEqual(4)
    expect(new Set(ids).size).toBe(ids.length)
    for (const svg of svgs(html)) {
      const own = new Set(idsIn(svg))
      expect(refsIn(svg).filter((ref) => !own.has(ref))).toEqual([])
    }
  })

  it("paints a coloured icon as its symbol in that one colour, through a grey mask, with no vendor colour left", async () => {
    for (const [name, gone] of [
      ["aws/lambda", vendor.lambdaOrange],
      ["gcp/pubsub", vendor.pubsubBlue],
      ["azure/sql-database", vendor.sqlBlue],
      ["azure/functions", vendor.boltYellow],
    ] as const) {
      const html = await painted([icon(name, 0, "accent1")])
      expect(html, name).not.toContain(gone)
      expect(html, name).toMatch(new RegExp(`<rect [^>]*fill="${navy}" mask="url\\(#[^)]*pack-symbol\\)"`))
      expect(
        paintsIn(html).filter((paint) => paint !== navy && !greyPaint(paint)),
        name,
      ).toEqual([])
    }
    expect(await painted([icon("gcp/pubsub", 0, "accent1")])).toMatch(
      new RegExp(`<mask [^>]*fill="${vendor.maskBlack}"`),
    )
  })

  it("shows the white mark of a plated icon and hides its plate", async () => {
    const html = await painted([icon("aws/lambda", 0, "accent1")])
    expect(html).toContain(`<path fill="${vendor.maskHidden}" d="M0 0h80v80H0z">`)
    expect(html).toContain(`<path fill="${vendor.maskShown}" d="M28 66H15`)
  })

  it("keeps a logo's lighter tones as fainter parts of the colour, its darkest tone the full colour", async () => {
    for (const name of ["azure/virtual-machines", "azure/storage-accounts", "tech/redis", "tech/postgresql"]) {
      const html = await painted([icon(name, 0, "accent1")])
      const greys = new Set(paintsIn(html).filter(greyPaint))
      expect(greys.has(vendor.maskShown), name).toBe(true)
      expect(greys.size, name).toBeGreaterThanOrEqual(3)
    }
  })

  it("paints a name no pack or Lucide holds, or a pack AirDesign lacks, as missing", async () => {
    for (const name of ["aws/nope", "bogus/icon", "lucide/no-such-icon-anywhere"]) {
      const html = await painted([icon(name, 0)])
      expect(html).toContain("data-icon-missing")
      expect(html).not.toContain("<svg")
    }
  })
})

describe("IconPreview", () => {
  const preview = async (name: string) => {
    await loadIcon(name)
    return renderToStaticMarkup(createElement(IconPreview, { name, size: 18 }))
  }

  it("paints a pack icon in its own colours, as the canvas does", async () => {
    const html = await preview("aws/lambda")
    expect(html).toContain('viewBox="0 0 80 80"')
    expect(html).toContain('width="18"')
    expect(paintsIn(html).length).toBeGreaterThan(0)
  })

  it("draws a Lucide icon in the text colour at the stroke Lucide draws at that size", async () => {
    const html = await preview("rocket")
    expect(html).toContain('viewBox="0 0 24 24"')
    expect(html).toContain('stroke="currentColor"')
    expect(html).toContain('stroke-width="2"')
  })

  it("keeps an empty square of the same size while the icon loads", () => {
    const html = renderToStaticMarkup(createElement(IconPreview, { name: "gcp/gke", size: 18 }))
    expect(html).not.toContain("<svg")
    expect(html).toContain("width:18px")
  })
})
