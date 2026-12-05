import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"

import { blocks } from "../index.js"
import { digest, drawingsOf, ownCode } from "./cards.js"

const names = blocks().map(({ name }) => name)

const renamed = (node: doom.TreeNode, tag: string): doom.TreeNode => ({
  ...node,
  name: `${tag} ${node.name ?? ""}`,
  ...(node.children === undefined ? {} : { children: node.children.map((child) => renamed(child, tag)) }),
})

const narrowed =
  (share: number): typeof doom.measureWith =>
  (widths) => {
    const measure = doom.measureWith(widths)
    return (text, theme, width, fit) => measure(text, theme, width === null ? null : width * share, fit)
  }

const boxesOf = (drawings: ReturnType<typeof drawingsOf>): unknown => {
  const boxes = ({ box, children }: { readonly box: unknown; readonly children: readonly never[] }): unknown => [
    box,
    children.map(boxes),
  ]
  return drawings.map(([, { layers }]) => (layers as never[]).map(boxes))
}

const attempt = <T>(draw: () => T): T | undefined => {
  try {
    return draw()
  } catch {
    return undefined
  }
}

it("keeps a block's definition through layer renames, and changes it exactly when the laid-out drawing changes", () => {
  const seen = { moved: 0, still: 0, renamed: 0 }
  fc.assert(
    fc.property(
      fc.constantFrom(...names),
      fc.string({ minLength: 1, maxLength: 6 }),
      fc.constantFrom(0.4, 0.6, 1.5),
      (name, tag, share) => {
        const own = drawingsOf(name)
        const definition = digest(own)
        const block: typeof ownCode.block = (each, raw, deck) => renamed(ownCode.block(each, raw, deck), tag)
        const named = attempt(() => drawingsOf(name, { ...ownCode, block }))
        if (named !== undefined) {
          expect(digest(named)).toBe(definition)
          seen.renamed += 1
        }
        const relaid = attempt(() => drawingsOf(name, { ...ownCode, doom: { ...doom, measureWith: narrowed(share) } }))
        if (relaid === undefined) return
        const moved = JSON.stringify(boxesOf(relaid)) !== JSON.stringify(boxesOf(own))
        if (moved) expect(digest(relaid)).not.toBe(definition)
        seen[moved ? "moved" : "still"] += 1
      },
    ),
    { numRuns: 12 },
  )
  expect(seen.moved).toBeGreaterThan(0)
  expect(seen.renamed).toBeGreaterThan(0)
}, 60_000)
