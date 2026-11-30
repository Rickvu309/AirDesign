import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import type { LayoutFrame } from "./block-tree.js"
import { definePart, type Kit } from "./parts/define-part.js"
import { kitFor, parts } from "./parts/index.js"
import { emphasis, text } from "./block-props.js"

const sourcesIn = (folder: string) => {
  const dir = fileURLToPath(new URL(folder, import.meta.url))
  return readdirSync(dir)
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .map((file) => ({ file: `${folder}/${file}`, source: readFileSync(`${dir}/${file}`, "utf8") }))
}

const importedValues = (source: string) =>
  [...source.matchAll(/^import (?!type )\{([^}]*)\} from "([^"]+)"/gm)].flatMap(([, names, from]) =>
    names!
      .split(",")
      .map((each) => each.trim())
      .filter((each) => each !== "" && !each.startsWith("type "))
      .map((name) => ({ name, from: from! })),
  )

const valueIn = async (file: string, from: string, name: string) => {
  const module: Readonly<Record<string, unknown>> = await import(
    new URL(from.replace(/\.js$/, ".ts"), new URL(file, import.meta.url)).href
  )
  return module[name]
}

const definitions: ReadonlySet<unknown> = new Set(parts)
const drawingCode = (value: unknown) => typeof value === "function" || definitions.has(value)

describe("only parts draw layers", () => {
  it("never builds a shape or text layer in a block file, nor reaches the code a part draws with", async () => {
    const reached: string[] = []
    for (const { file, source } of sourcesIn("blocks").filter(({ file }) => file !== "blocks/index.ts")) {
      if (/type: "shape"/.test(source)) reached.push(`${file} builds a shape`)
      for (const { name, from } of importedValues(source)) {
        const parted = from.startsWith("../parts/") && drawingCode(await valueIn(file, from, name))
        const marked = from === "../block-tree.js" && name !== "checkLayout"
        if (parted || marked) reached.push(`${file} imports ${name} from ${from}`)
      }
    }
    expect(reached).toEqual([])
  })

  it("never builds one part from another part's definition", async () => {
    const reached: string[] = []
    for (const { file, source } of sourcesIn("parts").filter(({ file }) => file !== "parts/index.ts"))
      for (const { name, from } of importedValues(source))
        if (from.startsWith("./") && definitions.has(await valueIn(file, from, name)))
          reached.push(`${file} imports ${name} from ${from}`)
    expect(reached).toEqual([])
  })

  const compound = (frame: (kit: Kit) => LayoutFrame) =>
    definePart({
      name: "pair",
      group: "text",
      tier: "compound",
      props: { name: text("Pair"), emphasis },
      variants: [],
      settings: {},
      build: (_props, _settings, kit) => frame(kit),
    })
  const column = { mode: "column", gap: "{space.100}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" } as const

  it("builds a compound part from simple parts in a layout frame, and refuses one that draws a layer itself", () => {
    const kit = kitFor({ name: "pair", tier: "compound" })
    const held = compound((parts) => ({
      type: "frame",
      name: "Pair",
      props: { layout: column },
      children: [parts.part("label", { text: "Revenue" }), parts.part("caption", { text: "FY26" })],
    }))
    expect(held.build({}, kit)).toMatchObject({ name: "Pair", children: [{ name: "Label" }, { name: "Caption" }] })
    const strokes = [{ kind: "solid", color: { var: "text" } }]
    const drawn = compound(() => ({
      type: "frame",
      name: "Pair",
      props: { layout: column, strokes } as never,
      children: [],
    }))
    expect(() => drawn.build({}, kit)).toThrow("Pair: draw strokes with a part")
  })
})
