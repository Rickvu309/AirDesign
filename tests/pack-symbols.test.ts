import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Image, createCanvas } from "@napi-rs/canvas"
import { describe, expect, it } from "vitest"
import type { IconNode } from "../packages/render/src/icon-nodes.ts"
import { packPaint } from "../packages/render/src/pack-art.ts"
import { vendor } from "../packages/render/src/testing/vendor-colors-art.ts"

const side = 64
const packs = ["aws", "azure", "gcp", "k8s", "tech"] as const
const shapes = new Set(["path", "circle", "rect", "ellipse", "polygon", "polyline"])
const kept = new Set(["defs", "linearGradient", "radialGradient", "stop", "mask", "clipPath"])
const camel = new Set(["viewBox", "gradientUnits", "gradientTransform", "maskUnits", "maskContentUnits", "href"])
const attribute = (name: string) => (camel.has(name) ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`))

type Icon = { readonly viewBox: string; readonly nodes: readonly IconNode[] }

const markup = ([tag, attributes, children]: IconNode): string =>
  `<${tag}${Object.entries(attributes)
    .map(([name, value]) => ` ${attribute(name)}="${String(value).replaceAll('"', "&quot;")}"`)
    .join("")}>${(children ?? []).map(markup).join("")}</${tag}>`

function coverage(viewBox: string, nodes: readonly IconNode[]): Float32Array {
  const image = new Image()
  image.src = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="${viewBox}">${nodes.map(markup).join("")}</svg>`,
  )
  const canvas = createCanvas(side, side)
  const context = canvas.getContext("2d")
  context.drawImage(image, 0, 0, side, side)
  const data = context.getImageData(0, 0, side, side).data
  return Float32Array.from({ length: side * side }, (_, at) => (data[at * 4 + 3] ?? 0) / 255)
}

function firstShape(nodes: readonly IconNode[]): { readonly nodes: readonly IconNode[]; readonly shapes: number } {
  let count = 0
  const keep = ([tag, attributes, children]: IconNode, inside: boolean): IconNode | undefined => {
    const shielded = inside || kept.has(tag)
    if (shapes.has(tag) && !shielded) {
      count += 1
      return count === 1 && attributes["fill"] !== "none" ? [tag, attributes] : undefined
    }
    const below = (children ?? []).map((child) => keep(child, shielded)).filter((child) => child !== undefined)
    return children === undefined ? [tag, attributes] : [tag, attributes, below]
  }
  const first = nodes.map((node) => keep(node, false)).filter((node) => node !== undefined)
  return { nodes: first, shapes: count }
}

const total = (cover: Float32Array): number => cover.reduce((sum, value) => sum + value, 0)

function overlap(a: Float32Array, b: Float32Array): number {
  let both = 0
  let either = 0
  for (let at = 0; at < a.length; at += 1) {
    both += Math.min(a[at]!, b[at]!)
    either += Math.max(a[at]!, b[at]!)
  }
  return either === 0 ? 0 : both / either
}

const icons = packs.flatMap((pack) =>
  Object.entries(
    JSON.parse(
      readFileSync(join(import.meta.dirname, `../packages/render/src/icon-packs/${pack}.json`), "utf8"),
    ) as Record<string, Icon>,
  ).map(([slug, icon]) => ({ name: `${pack}/${slug}`, icon })),
)

describe("a pack icon in one colour", () => {
  it("walks every pack icon", () => {
    expect(icons.length).toBe(244)
  })

  it("draws every pack icon as a symbol with ink, never as its plate alone", () => {
    const faults = icons.flatMap(({ name, icon }) => {
      const symbol = coverage(icon.viewBox, packPaint(icon.nodes, "s-", vendor.symbolInk as never, icon.viewBox))
      const share = total(symbol) / (side * side)
      if (share < 0.02) return [`${name} draws ${(share * 100).toFixed(1)}% ink`]
      const plate = firstShape(icon.nodes)
      const ground = coverage(icon.viewBox, plate.nodes)
      if (plate.shapes < 2 || total(ground) / (side * side) < 0.6) return []
      const same = overlap(symbol, ground)
      return same >= 0.95 ? [`${name} draws its plate alone (${(same * 100).toFixed(0)}% the same)`] : []
    })
    expect(faults).toEqual([])
  })

  it("leaves the plate out where the symbol is the white mark on it", () => {
    for (const name of ["aws/lambda", "k8s/pod", "tech/typescript"]) {
      const { icon } = icons.find((entry) => entry.name === name)!
      const symbol = coverage(icon.viewBox, packPaint(icon.nodes, "s-", vendor.symbolInk as never, icon.viewBox))
      const own = coverage(icon.viewBox, packPaint(icon.nodes, "v-", undefined, icon.viewBox))
      expect(total(symbol) / total(own), name).toBeLessThan(0.5)
    }
  })
})
