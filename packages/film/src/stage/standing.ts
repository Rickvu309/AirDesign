import { type BufferGeometry, Color, Group, Matrix4, Mesh, type PerspectiveCamera } from "three"
import type { Shot } from "../film.js"
import type { Glyph } from "../letters/letters.js"
import { solidLetter } from "../letters/solid.js"
import { look } from "../light/look.js"
import { clamp, outBack } from "../pose/numbers.js"
import { type Letter, letterSeen } from "./seen.js"
import type { Title } from "./title.js"

const heldBodies = 160
const arrives = { early: 0.25, across: 0.5, takes: 0.6 }

export function standingLetters() {
  const group = new Group()
  const surface = look({
    key: "letters",
    roughness: 0.6,
    specularIntensity: 0.4,
    clearcoat: 0.15,
    clearcoatRoughness: 0.4,
  })
  const bodies = new Map<Glyph, BufferGeometry | null>()
  const meshes: Mesh[] = []
  const at = new Matrix4()
  let title: Title | null = null
  let shown = 0

  function bodyOf(glyph: Glyph): BufferGeometry | null {
    const held = bodies.get(glyph)
    const body = held === undefined ? solidLetter(glyph) : held
    bodies.delete(glyph)
    bodies.set(glyph, body)
    return body
  }

  function forget() {
    const used = new Set(title?.letters.map(({ glyph }) => glyph))
    for (const [glyph, body] of bodies) {
      if (bodies.size <= heldBodies) return
      if (used.has(glyph)) continue
      body?.dispose()
      bodies.delete(glyph)
    }
  }

  function meshAt(at: number): Mesh {
    const found = meshes[at] ?? new Mesh(undefined, surface)
    if (meshes[at] === undefined) {
      found.receiveShadow = true
      meshes.push(found)
      group.add(found)
    }
    return found
  }

  return {
    group,
    stand(next: Title | null) {
      title = next
      shown = 0
      for (const mesh of meshes) mesh.visible = false
      if (title === null) return
      for (const { glyph, x, up } of title.letters) {
        const body = bodyOf(glyph)
        if (body === null) continue
        const mesh = meshAt(shown++)
        mesh.geometry = body
        mesh.position.set(x, up, 0)
        mesh.castShadow = title.deep === 1
      }
      group.position.copy(title.at)
      group.rotation.set(title.lies ? -Math.PI / 2 : 0, title.az, 0, "YXZ")
      group.scale.set(title.cap, title.cap, title.cap * title.deep)
      forget()
    },
    write({ word: { ink, arrive } }: Shot, beat: number) {
      if (title === null) return
      surface.color.set(ink)
      surface.emissive.copy(new Color(ink)).multiplyScalar(0.12)
      for (const [at, mesh] of meshes.entries()) {
        const late = (at / Math.max(1, shown)) * arrives.across
        const t = arrive === "whole" ? 1 : clamp((beat + arrives.early - late) / arrives.takes)
        mesh.visible = at < shown && t > 0
        mesh.scale.z = Math.max(0.01, outBack(t, 1.4))
      }
    },
    seen(camera: PerspectiveCamera): Letter[] {
      group.updateMatrixWorld()
      return (title?.letters ?? []).flatMap(({ glyph, x, up }) => {
        const body = bodies.get(glyph) ?? null
        if (body === null) return []
        if (body.boundingBox === null) body.computeBoundingBox()
        at.makeTranslation(x, up, 0).premultiply(group.matrixWorld)
        return letterSeen(camera, glyph.text, body.boundingBox!, at)
      })
    },
  }
}
