import { readFileSync } from "node:fs"
import path from "node:path"
import { loadFontLayout } from "@airdesign/fonts"
import { blocks } from "@airdesign/taste"
import { beforeAll, expect, it } from "vitest"
import { parse } from "yaml"

import { slideFindings } from "./findings-corpus.js"

export type Exception = { readonly block: string; readonly finds: string; readonly because?: string }

export const exceptions = parse(
  readFileSync(path.join(import.meta.dirname, "../findings-kit-exceptions.yml"), "utf8"),
) as readonly Exception[]

const titled = (place: string) => `const s = slide()
title(s, "Freight costs took three points of margin this year")
${place}
source(s)`

const placings = (name: string, fills: string | undefined): readonly (readonly [string, string])[] =>
  fills === "slide"
    ? [["alone on its slide", `const s = slide()\ninsert({ kind: "block", block: "${name}", parent: s })`]]
    : [
        ["at its default size", titled(`insert({ kind: "block", block: "${name}", parent: s })`)],
        [
          "given the whole body",
          titled(
            `insert({ kind: "block", block: "${name}", parent: s, box: { x: left, y: v["layout.region.body.y"], w: width, h: v["layout.region.body.h"] } })`,
          ),
        ],
      ]

export function testKitQuiet(style: string): void {
  const excused = new Set(exceptions.map(({ block, finds }) => `${block} ${finds}`))
  const used = new Set<string>()

  beforeAll(async () => {
    await loadFontLayout()
  })

  it.for(blocks())(
    `$name alone on a slide in ${style} gets no finding`,
    { timeout: 60_000 },
    async ({ name, fills }) => {
      const faults: string[] = []
      for (const [placed, script] of placings(name, fills)) {
        const heard = await slideFindings(script, style)
        if ("refused" in heard) {
          faults.push(`${placed}: refused: ${heard.refused}`)
          continue
        }
        for (const kind of heard.kinds) used.add(`${name} ${kind}`)
        const kept = heard.said.filter((said) => {
          const kind = said.split(":")[0]!
          return !excused.has(`${name} ${kind}`) && !(placed === "at its default size" && kind === "empty-band")
        })
        faults.push(...kept.map((said) => `${placed}: ${said}`))
        if (heard.kinds.length === 0 && !heard.clean) faults.push(`${placed}: findings did not check the slide`)
      }
      expect(faults, `${name} in ${style} (an exception goes in findings-kit-exceptions.yml)`).toEqual([])
    },
  )

  it(`uses every exception in findings-kit-exceptions.yml in ${style}`, () => {
    expect(
      [...excused].filter((each) => !used.has(each)).map((each) => `${each} no longer happens: remove it`),
    ).toEqual([])
  })
}
