import * as doom from "@airdesign/doom"
import { block, formats, modelOf, styles } from "@airdesign/taste"
import { expect, it } from "vitest"
import { loadMeshes, meshesIn } from "./stored-meshes"

const box = { box: { x: 0, y: 0, w: 10, h: 10, rotation: 0, flipH: false, flipV: false } }
const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

const stl = (() => {
  const triangles = [
    [0, 0, 0, 10, 0, 0, 0, 10, 0],
    [0, 0, 0, 0, 10, 0, 0, 0, 10],
    [0, 0, 0, 0, 0, 10, 10, 0, 0],
    [10, 0, 0, 0, 0, 10, 0, 10, 0],
  ]
  const bytes = new Uint8Array(84 + triangles.length * 50)
  const view = new DataView(bytes.buffer)
  view.setUint32(80, triangles.length, true)
  triangles.forEach((corners, at) => corners.forEach((v, i) => view.setFloat32(84 + at * 50 + 12 + i * 4, v, true)))
  return bytes
})()

async function storedFigure() {
  const result = modelOf(stl, { format: "stl" })
  if (!result.ok) throw new Error(result.reason)
  const part = result.parts[0]!
  const bytes = Uint8Array.from(atob(String((part.shape as { data: string }).data)), (char) => char.charCodeAt(0))
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
  const sha256 = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("")
  const props = JSON.parse(
    JSON.stringify({
      camera: { azimuth: 30, elevation: 30 },
      studio: result.studio,
      parts: [{ ...part, shape: { kind: "mesh", stored: sha256 } }],
    }),
  ) as doom.Props["origin"]["props"]
  return { props, bytes, sha256 }
}

const drawn = (props: Record<string, unknown>) => {
  try {
    block("figure", props, deck)
    return "drawn"
  } catch (error) {
    return error instanceof Error ? error.message : "thrown"
  }
}

it("finds the stored models a deck's figures reference, and only those", async () => {
  const { props, sha256 } = await storedFigure()
  const grown = doom.doomFromTree({
    ...deck,
    slides: [
      {
        children: [
          { type: "frame", name: "Engine", props: { ...box, origin: { block: "figure", props } } },
          { type: "frame", name: "Twin", props: { ...box, origin: { block: "figure", props } } },
          {
            type: "frame",
            name: "Note",
            props: { ...box, origin: { block: "callout", props: { parts: props.parts ?? null } } },
          },
        ],
      },
    ],
  })
  expect(meshesIn(grown.doom)).toEqual([sha256])
})

it("lets a figure redraw once the editor has read its stored model, and reports a model it could not read", async () => {
  const { props, bytes, sha256 } = await storedFigure()
  const missing = "0".repeat(64)
  expect(drawn(props)).toMatch(/is not loaded, so the figure keeps its last drawing/)
  const asked: [string, readonly string[]][] = []
  const read = async (
    deckId: string,
    wanted: readonly string[],
    arrived?: (sha: string, bytes: Uint8Array) => void,
  ) => {
    asked.push([deckId, wanted])
    arrived?.(sha256, bytes)
    return new Map([[sha256, bytes]])
  }
  expect(await loadMeshes("deck-1", [sha256, missing], read)).toEqual([missing])
  expect(asked).toEqual([["deck-1", [sha256, missing]]])
  expect(drawn(props)).toBe("drawn")
})
