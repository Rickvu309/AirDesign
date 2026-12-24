import { Script } from "node:vm"
import { describe, expect, it } from "vitest"

import type { Product } from "@airdesign/doom"

import { guides } from "./index.js"

const fence = /```[a-z]*\n([\s\S]*?)```/g

const scriptsOf = (product: Product) =>
  guides(product).flatMap((each) =>
    [...each.markdown.matchAll(fence)]
      .map((found) => ({ guide: each.name, code: found[1]!.trimEnd() }))
      .filter(({ code }) => /\b(insert|get|update|findings)\(/.test(code)),
  )

const scripts = scriptsOf("deck")
const pageScripts = scriptsOf("page").filter(({ code }) => !scripts.some((each) => each.code === code))

function complete(code: string): boolean {
  try {
    new Script(code)
    return true
  } catch {
    return false
  }
}

function openLines(code: string): readonly string[] {
  const lines = code.split("\n")
  const open: string[] = []
  lines.slice(0, -1).forEach((line, at) => {
    const text = line.trim()
    if (text !== "" && !text.endsWith(";") && complete(lines.slice(0, at + 1).join("\n")))
      open.push(`line ${String(at + 1)}: ${text.slice(0, 60)}`)
  })
  return open
}

describe("the scripts the guides show", () => {
  it("are found", () => {
    expect(scripts.map(({ guide }) => guide).sort()).toEqual([
      "archetype-branching",
      "archetype-cutaway",
      "archetype-elevation",
      "archetype-exploded",
      "archetype-house",
      "archetype-landform",
      "archetype-layers",
      "archetype-linkage",
      "archetype-linkage",
      "archetype-loft",
      "archetype-process",
      "archetype-room",
      "archetype-room",
      "construction-steel",
      "construction-stud",
      "execute",
      "figure",
      "finish-board",
      "home",
      "home",
      "manga",
      "manga-colour",
      "mechanism-bearing",
      "mechanism-brake",
      "mechanism-cam",
      "mechanism-centrifugal-pump",
      "mechanism-differential",
      "mechanism-door-lock",
      "mechanism-escapement",
      "mechanism-gearbox",
      "mechanism-piston-engine",
      "mechanism-piston-pump",
      "mechanism-refrigerator",
      "mechanism-scissor-jack",
      "mechanism-steering",
      "mechanism-turbofan",
      "mechanism-universal-joint",
      "mood-board",
      "mood-board",
      "photo",
      "plan",
      "product-camera",
      "product-chair",
      "product-computer-keyboard",
      "product-drone",
      "product-earbuds",
      "product-espresso",
      "product-game-controller",
      "product-headphones",
      "product-kettle",
      "product-lamp",
      "product-phone",
      "product-smartwatch",
      "product-sneaker",
      "product-speaker",
      "product-toothbrush",
      "product-watch",
      "room-spreads",
      "room-spreads",
      "room-spreads",
      "room-spreads",
      "small-room",
      "studio",
      "studio",
      "studio",
      "studio",
      "studio-explain",
      "studio-explain",
      "studio-explain",
      "studio-explain",
      "studio-explain",
      "studio-fixtures",
      "studio-forms",
      "studio-forms",
      "studio-forms",
      "studio-furniture",
      "studio-light",
      "studio-light",
      "studio-machined",
      "studio-machined",
      "studio-machined",
      "studio-machined",
      "studio-machined",
      "studio-materials",
      "studio-materials",
      "studio-materials",
      "studio-shapes",
      "studio-shapes",
      "studio-shapes",
      "study-animal-cell",
      "study-atom",
      "study-brain",
      "study-chloroplast",
      "study-circuit",
      "study-digestion",
      "study-dna",
      "study-earth-layers",
      "study-eye",
      "study-flower",
      "study-heart",
      "study-hip",
      "study-leaf",
      "study-lens",
      "study-meander",
      "study-motor",
      "study-nephron",
      "study-neuron",
      "study-optics",
      "study-plant-cell",
      "study-salt",
      "study-sarcomere",
      "study-sound",
      "study-strata",
      "study-subduction",
      "study-transformer",
      "study-volcano",
      "study-water-cycle",
    ])
  })

  it.each(scripts)("end every statement of the $guide guide's example with a semicolon", ({ code }) => {
    expect(openLines(code)).toEqual([])
  })

  it.each(pageScripts)("end every statement of the $guide guide's page example with a semicolon", ({ code }) => {
    expect(openLines(code)).toEqual([])
  })

  it("read a line that begins with a parenthesis or bracket as a new statement", () => {
    expect(openLines("const d = get()\n({ slides: d.slides })")).toEqual(["line 1: const d = get()"])
    expect(openLines("const d = get();\n({ slides: d.slides })")).toEqual([])
    expect(openLines("const a = [\n  1,\n  2,\n];\na")).toEqual([])
  })
})
