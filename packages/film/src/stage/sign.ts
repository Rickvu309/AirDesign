import {
  AlwaysDepth,
  CanvasTexture,
  LessEqualDepth,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three"
import type { Shot } from "../film.js"
import type { Eye } from "../pose/eye.js"
import { clamp, mix, radians } from "../pose/numbers.js"
import { wordFace } from "../pose/word-points.js"

const paper = { width: 2400, height: 900, base: 640 }
const letters = 520
const tail = 0.2
const lowest = 0.94
const tallest = 0.8
const rises = { beats: 0.9, stagger: 0.42 }

export type Sign = {
  readonly mesh: Mesh
  readonly write: (shot: Shot, beat: number) => void
  readonly hang: (shot: Shot, camera: PerspectiveCamera, eye: Eye, ratio: number) => void
}

export function signOf(): Sign {
  const canvas = new OffscreenCanvas(paper.width, paper.height)
  const pen = canvas.getContext("2d")!
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  const material = new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  const mesh = new Mesh(new PlaneGeometry(1, paper.height / paper.width), material)
  const ahead = new Vector3()
  const up = new Vector3()
  let written = ""
  let filled = 1
  let under = 0
  let high = 1
  return {
    mesh,
    write({ word: { text, ink, place } }, beat) {
      mesh.visible = place !== "none" && text !== ""
      if (!mesh.visible) return
      const t = clamp(beat / rises.beats)
      const key = [text, ink, t].join("|")
      if (key === written) return
      written = key
      pen.clearRect(0, 0, paper.width, paper.height)
      pen.font = `900 ${letters}px ${wordFace}, sans-serif`
      pen.fillStyle = ink
      const wide = pen.measureText(text).width
      const fit = Math.min(1, (paper.width - 40) / wide)
      filled = (wide * fit) / paper.width
      high = (letters * fit) / paper.width
      under = (paper.base - paper.height / 2 + letters * tail * fit) / paper.width
      pen.save()
      pen.translate(paper.width / 2, paper.base)
      pen.scale(fit, fit)
      pen.translate(-wide / 2, 0)
      pen.beginPath()
      pen.rect(-20, -letters * 0.86, wide + 40, letters * 1.08)
      pen.clip()
      let before = ""
      for (const letter of text) {
        const late = (before.length / text.length) * rises.stagger
        const risen = 1 - (1 - clamp((t * 0.9 - late) / rises.stagger)) ** 5
        const from = pen.measureText(before + letter).width - pen.measureText(letter).width
        pen.fillText(letter, from, (1 - risen) * letters * 1.02)
        before += letter
      }
      pen.restore()
      texture.needsUpdate = true
    },
    hang({ word: { place, size }, camera: { from, to }, actors: [lead] }, camera, eye, ratio) {
      if (!mesh.visible) return
      const half = Math.tan((camera.fov * radians) / 2)
      const viewAt = (far: number) => (2 * half * ratio * far * size) / filled
      const near = Math.min(from.far, to.far) * eye.step
      const az = ((from.az + to.az) / 2) * radians
      const front = place === "front"
      material.depthFunc = front ? AlwaysDepth : LessEqualDepth
      material.depthWrite = front
      material.alphaTest = front ? 0.02 : 0
      mesh.renderOrder = front ? 9 : 1
      if (place === "behind") {
        const back = 1.15 * lead.size
        const toward = mix(from.az, to.az, 0.72) * radians
        mesh.scale.setScalar(viewAt(near + back))
        mesh.rotation.set(0, az, 0)
        mesh.position.set(
          (from.x + to.x) / 2 - Math.sin(toward) * back,
          (from.y + to.y) / 2 + 0.16 * lead.size,
          -Math.cos(toward) * back,
        )
      } else if (place === "floor") {
        const reach = 0.95 * lead.size
        mesh.scale.setScalar(viewAt(near - reach) * 0.94)
        mesh.rotation.set(-Math.PI / 2, az, 0, "YXZ")
        mesh.position.set(Math.sin(az) * reach, 0.003, Math.cos(az) * reach)
      } else {
        const far = eye.focus
        const wide = Math.min(viewAt(far), (2 * far * half * tallest) / high)
        const down = Math.min(far * half * 0.62, far * half * lowest - wide * under)
        mesh.scale.setScalar(wide)
        mesh.quaternion.copy(camera.quaternion)
        mesh.position
          .copy(eye.at)
          .addScaledVector(camera.getWorldDirection(ahead), far)
          .addScaledVector(up.setFromMatrixColumn(camera.matrixWorld, 1), -down)
      }
    },
  }
}
