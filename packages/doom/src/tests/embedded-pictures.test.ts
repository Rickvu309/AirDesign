import { expect, it } from "vitest"
import { type Write, doomFromTree, embeddedPictures, nodeId, withStoredPictures } from "../index.js"
import { embeddedPngArt, testTheme } from "../testing/index.js"

const sha = "a".repeat(64)
const image = (asset: string) => ({ kind: "image", asset, fit: "fill" }) as const
const fold = doomFromTree({
  theme: testTheme,
  slides: [
    { children: [{ type: "shape", name: "Shown", props: { geometry: { kind: "rect" }, fills: [image(sha)] } }] },
  ],
}).doom
const shown = [...fold.nodes.values()].find((node) => "name" in node && node.name === "Shown")!.id
const fills = (node: typeof shown, asset: string): Write => ({ node, prop: "fills", value: [image(asset)] }) as Write

it("finds each embedded picture once, and names it by its file wherever it is written", () => {
  const other = nodeId("new:1")
  const writes = [fills(other, embeddedPngArt), fills(nodeId("new:2"), embeddedPngArt), fills(nodeId("new:3"), sha)]
  expect([...embeddedPictures(writes).keys()]).toEqual([embeddedPngArt])
  const named = withStoredPictures(fold, writes, new Map([[embeddedPngArt, sha]]))
  expect(named).toEqual(writes.map((write) => ({ ...write, value: [image(sha)] })))
})

it("leaves out a write that only says the picture the layer already shows", () => {
  const names = new Map([[embeddedPngArt, sha]])
  expect(withStoredPictures(fold, [fills(shown, embeddedPngArt)], names)).toEqual([])
  const twice = [fills(shown, "b".repeat(64)), fills(shown, embeddedPngArt)]
  expect(withStoredPictures(fold, twice, names)).toEqual([twice[0], fills(shown, sha)])
})
