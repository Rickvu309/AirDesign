import { createHash } from "node:crypto"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, sketchAt } from "../../../catalog/index.js"
import { keepStoredMesh, storedModelsIn, storeModels, waitingMeshesOf } from "../../../families/figures/index.js"
import { importModel } from "../../../families/models/index.js"
import { binaryStl, ringMesh } from "../../../testing/model-files.js"
import { BlockPropertyError } from "../../../tree/index.js"
import { deck } from "../../../testing/laid-block.js"

type Node = { readonly name?: string; readonly props?: Record<string, unknown>; readonly children?: readonly Node[] }

const flat = (node: Node): readonly Node[] => [node, ...(node.children ?? []).flatMap(flat)]

function importedRing(tube: number) {
  const result = importModel(binaryStl(ringMesh(20, tube, 48, 16)))
  if (!result.ok) throw new Error(result.reason)
  const part = result.parts[0]!
  const data = String((part.shape as { data: string }).data)
  const bytes = Uint8Array.from(Buffer.from(data, "base64"))
  return { result, part, data, bytes, sha256: createHash("sha256").update(bytes).digest("hex") }
}

const sceneOf = (ring: ReturnType<typeof importedRing>, shape: Record<string, unknown>) => ({
  camera: { azimuth: 40, elevation: 25 },
  studio: ring.result.studio,
  parts: [{ ...ring.part, shape }],
})

const picture = (props: Record<string, unknown>) => {
  const model = flat(block("figure", props, deck) as Node).find((node) => node.name === "Model")
  return JSON.stringify(model?.props?.fills)
}

const refusal = (props: Record<string, unknown>) => {
  try {
    picture(props)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return "drawn"
}

const sketched = (props: Record<string, unknown>) =>
  sketchAt({ block: "figure", props } as doom.Props["origin"], deck, { w: 600, h: 400 })

const live = (props: Record<string, unknown>) => Buffer.from(sketched(props)!.bitmap!.pixels)

describe("a figure part whose mesh is stored once by its digest", { timeout: 60_000 }, () => {
  it("draws the same picture as the mesh given inline, once the deck's stored model is loaded", () => {
    const ring = importedRing(5)
    const stored = sceneOf(ring, { kind: "mesh", stored: ring.sha256 })
    expect(refusal(stored)).toBe(
      `figure: Model: its stored model ${ring.sha256.slice(0, 8)} is not loaded, so the figure keeps its last drawing. Give the mesh as data from importModel`,
    )
    keepStoredMesh(ring.sha256, ring.bytes)
    expect(picture(stored)).toBe(picture(sceneOf(ring, { kind: "mesh", data: ring.data })))
  })

  it("turns live with a placeholder while the stored model is not loaded, and with the model once it is", () => {
    const ring = importedRing(7)
    const stored = sceneOf(ring, { kind: "mesh", stored: ring.sha256 })
    const waiting = live(stored)
    expect(waiting.some((value) => value !== 0)).toBe(true)
    keepStoredMesh(ring.sha256, ring.bytes)
    const loaded = live(stored)
    expect(loaded.equals(waiting)).toBe(false)
    expect(loaded.equals(live(sceneOf(ring, { kind: "mesh", data: ring.data })))).toBe(true)
  })

  it("keeps the drawing when the missing stored model sits inside a boolean", () => {
    const ring = importedRing(3)
    const cut = {
      kind: "boolean",
      op: "subtract",
      shapes: [
        { kind: "mesh", stored: ring.sha256 },
        { kind: "box", size: [2, 2, 40] },
      ],
    }
    expect(refusal(sceneOf(ring, cut))).toMatch(/^figure: Model: its stored model \w{8} is not loaded/)
  })

  it("refuses a stored name that is not a digest, and a mesh that gives both data and stored", () => {
    const ring = importedRing(6)
    expect(refusal(sceneOf(ring, { kind: "mesh", stored: "lamp.glb" }))).toBe(
      "figure: Model: a mesh's stored names a stored model by its 64-letter sha256 digest",
    )
    expect(refusal(sceneOf(ring, { kind: "mesh", stored: ring.sha256, data: ring.data }))).toBe(
      "figure: Model: a mesh takes data or stored, not both",
    )
  })

  it("names each stored model a figure waits for, once, and none once it is loaded", () => {
    const ring = importedRing(4)
    const props = sceneOf(ring, { kind: "mesh", stored: ring.sha256 })
    const twice = { ...props, parts: [...props.parts, { ...props.parts[0], name: "Copy" }] }
    expect(waitingMeshesOf(twice)).toEqual([ring.sha256])
    expect(waitingMeshesOf(sceneOf(ring, { kind: "mesh", data: ring.data }))).toEqual([])
    keepStoredMesh(ring.sha256, ring.bytes)
    expect(waitingMeshesOf(twice)).toEqual([])
  })

  it("stores a large mesh once by its digest, so the scene holds a short name and draws the same picture", async () => {
    const ring = importedRing(8)
    const inline = { ...sceneOf(ring, { kind: "mesh", data: ring.data }) }
    const twin = { ...inline, parts: [...inline.parts, { ...inline.parts[0], name: "Twin" }] }
    const kept: Uint8Array[] = []
    const keep = async (bytes: Uint8Array) => {
      kept.push(bytes)
      return createHash("sha256").update(bytes).digest("hex")
    }
    const stored = (await storeModels(twin, keep)) as typeof twin
    expect(kept).toEqual([ring.bytes])
    expect(stored.parts.map((part) => part.shape)).toEqual([
      { kind: "mesh", stored: ring.sha256 },
      { kind: "mesh", stored: ring.sha256 },
    ])
    expect(JSON.stringify(stored).length).toBeLessThan(JSON.stringify(twin).length - 2 * ring.data.length + 400)
    expect(waitingMeshesOf(stored)).toEqual([])
    expect(live(stored).equals(live(twin))).toBe(true)
  })

  it("keeps a small mesh, a mesh it could not store and bytes that are no mesh, inline", async () => {
    const ring = importedRing(9)
    const props = sceneOf(ring, { kind: "mesh", data: ring.data })
    expect(await storeModels(props, async () => undefined)).toEqual(props)
    const garbled = sceneOf(ring, { kind: "mesh", data: "A".repeat(2048) })
    expect(await storeModels(garbled, async () => "f".repeat(64))).toEqual(garbled)
    const small = sceneOf(ring, { kind: "mesh", data: ring.data.slice(0, 400) })
    let asked = 0
    expect(await storeModels(small, async () => String(++asked))).toEqual(small)
    expect(asked).toBe(0)
  })

  it("lists the stored models a deck's figures name, and nothing else", () => {
    const ring = importedRing(2)
    const box = { box: { x: 0, y: 0, w: 10, h: 10, rotation: 0, flipH: false, flipV: false } }
    const props = sceneOf(ring, { kind: "mesh", stored: ring.sha256 }) as doom.Props["origin"]["props"]
    const grown = doom.doomFromTree({
      theme: deck.theme,
      size: deck.size,
      slides: [
        {
          children: [
            { type: "frame", name: "Sofa", props: { ...box, origin: { block: "figure", props } } },
            {
              type: "frame",
              name: "Note",
              props: { ...box, origin: { block: "callout", props: { parts: props.parts ?? null } } },
            },
          ],
        },
      ],
    })
    expect([...storedModelsIn(grown.doom.nodes.values())]).toEqual([ring.sha256])
  })
})
