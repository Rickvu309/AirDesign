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

const unkept = async () => {
  throw new Error("a small model is never stored")
}

function ring(): string {
  const around = 48
  const across = 16
  const at = (i: number, j: number) => 1 + (i % around) * across + (j % across)
  const lines = ["o Sofa"]
  for (let i = 0; i < around; i++)
    for (let j = 0; j < across; j++) {
      const u = (2 * Math.PI * i) / around
      const v = (2 * Math.PI * j) / across
      const r = 20 + 5 * Math.cos(v)
      lines.push(`v ${(r * Math.cos(u)).toFixed(4)} ${(r * Math.sin(u)).toFixed(4)} ${(5 * Math.sin(v)).toFixed(4)}`)
    }
  for (let i = 0; i < around; i++)
    for (let j = 0; j < across; j++) lines.push(`f ${at(i, j)} ${at(i + 1, j)} ${at(i + 1, j + 1)} ${at(i, j + 1)}`)
  return lines.join("\n")
}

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
    const made = await modelWrites(new TextEncoder().encode(obj), () => view, slide, null, mint, unkept)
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
    const made = await modelWrites(new TextEncoder().encode("v 0 0 0\nf 1 2 3"), () => view, slide, null, mint, unkept)
    expect(made).toEqual({ ok: false, notice: "model-unread" })
  })

  it("stores a large model once in the deck's media and names it by digest in the figure", async () => {
    const { view, slide, mint } = deck()
    const kept: Uint8Array[] = []
    const keep = async (bytes: Uint8Array) => {
      kept.push(bytes)
      return [...new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(bytes)))]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("")
    }
    const made = await modelWrites(new TextEncoder().encode(ring()), () => view, slide, null, mint, keep)
    if (!made.ok) throw new Error(made.notice)
    expect(kept).toHaveLength(1)
    const after = doom.applyEdit(view, {
      once: "drop",
      author: { kind: "person", id: "drop" },
      writes: made.writes,
      rev: doom.rev(view.rev + 1),
    })
    if (doom.isRefusal(after)) throw new Error(JSON.stringify(after))
    const origin = doom.propOf(after.nodes.get(made.placed), "origin")
    const parts = (origin?.props as { parts: { shape: Record<string, unknown> }[] }).parts
    expect(parts.map((part) => part.shape)).toEqual([{ kind: "mesh", stored: await keep(kept[0]!) }])
  }, 20_000)
})
