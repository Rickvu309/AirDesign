import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"
import { isModelFile, modelBytes, modelWrites } from "./model-drop"

const obj = [
  "o Lid",
  "v 0 0 0",
  "v 4 0 0",
  "v 4 4 0",
  "v 0 4 0",
  "v 0 0 1",
  "v 4 0 1",
  "v 4 4 1",
  "v 0 4 1",
  "f 1 3 2",
  "f 1 4 3",
  "f 5 6 7",
  "f 5 7 8",
  "f 1 2 6",
  "f 1 6 5",
  "f 2 3 7",
  "f 2 7 6",
  "f 3 4 8",
  "f 3 8 7",
  "f 4 1 5",
  "f 4 5 8",
].join("\n")

function deck() {
  const view = doom.doomFromTree({ theme: styles[0]!.theme, slides: [{ children: [] }] }).doom
  const [slide] = doom.slidesOf(view)
  let n = 0
  return { view, slide: slide!.id, mint: () => doom.nodeId(`m:${String((n += 1))}`) }
}

describe("dropping a model file on a slide", () => {
  it("knows a model file by its name", () => {
    expect(["a.glb", "b.GLTF", "c.stl", "d.obj", "e.png"].map((name) => isModelFile(new File([], name)))).toEqual([
      true,
      true,
      true,
      true,
      false,
    ])
  })

  it("places one figure block whose parts come from the file, in one edit", async () => {
    const { view, slide, mint } = deck()
    const made = await modelWrites(new TextEncoder().encode(obj), () => view, slide, null, mint)
    if (!made.ok) throw new Error(made.notice)
    const after = doom.applyEdit(view, {
      once: "drop",
      author: { kind: "person", id: "drop" },
      writes: made.writes,
      rev: doom.rev(view.rev + 1),
    })
    if (doom.isRefusal(after)) throw new Error(JSON.stringify(after))
    const origin = doom.propOf(after.nodes.get(made.placed), "origin")
    expect(origin?.block).toBe("figure")
    expect((origin?.props as { parts: { name: string }[] }).parts.map((part) => part.name)).toEqual(["Lid"])
    expect(made.simplified).toBe(false)
  }, 20_000)

  it("reads at most 64 MB plus one byte of a dropped file", async () => {
    const file = new (class extends Blob {
      end = -1
      override slice(start?: number, end?: number): Blob {
        this.end = end ?? this.size
        return super.slice(start, 1)
      }
    })(["tiny"])
    const bytes = await modelBytes(file)
    expect(file.end).toBe(64_000_001)
    expect(bytes).toEqual(new TextEncoder().encode("t"))
  })

  it("says so when the file cannot be read", async () => {
    const { view, slide, mint } = deck()
    const made = await modelWrites(new TextEncoder().encode("v 0 0 0\nf 1 2 3"), () => view, slide, null, mint)
    expect(made).toEqual({ ok: false, notice: "model-unread" })
  })
})
