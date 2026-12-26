import {
  AlwaysDepth,
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three"
import type { Shot } from "../film.js"
import { pathOf } from "../letters/flat.js"
import type { Letters, Line } from "../letters/letters.js"
import type { Eye } from "../pose/eye.js"
import { clamp, radians } from "../pose/numbers.js"
import { type Letter, letterSeen } from "./seen.js"

const paper = { width: 2400, height: 1600, side: 20 }
const mostCap = 400
const pitch = 1.24
const small = { share: 0.2, ahead: 0.62, high: 0.034, across: 0.84, down: 0.78 }
const reach = { over: 0.42, under: 0.36 }
const lowest = 0.94
const tallest = 0.8
const rises = { beats: 0.9, stagger: 0.42, second: 0.6 }

type Row = { readonly line: Line; readonly cap: number; readonly foot: number; readonly late: number }
type Block = {
  readonly rows: readonly Row[]
  readonly wide: number
  readonly top: number
  readonly foot: number
  readonly tail: number
}

function blockOf({ word: { text, place, line = "" } }: Shot, letters: Letters): Block | null {
  const large = place === "front" && text.trim() !== "" ? text.split("\n").map((each) => letters.line(each)) : []
  const second = line.trim() === "" ? null : letters.line(line)
  if (large.length === 0 && second === null) return null
  const inside = paper.width - 2 * paper.side
  const wide = Math.max(0.01, ...large.map((each) => each.wide))
  const high = reach.over + large.length * pitch + reach.under + (second === null ? 0 : small.ahead + small.share)
  const cap = large.length === 0 ? 0 : Math.min(mostCap, inside / wide, (paper.height - 2 * paper.side) / high)
  const rows: Row[] = []
  let foot = paper.side + (large.length === 0 ? 0 : reach.over * cap)
  const top = foot
  for (const each of large) {
    foot += cap * (rows.length === 0 ? 1 : pitch)
    rows.push({ line: each, cap, foot, late: 0 })
  }
  if (second !== null) {
    const own = Math.min(large.length === 0 ? 80 : cap * small.share, inside / Math.max(0.01, second.wide))
    foot += large.length === 0 ? 2 * own : cap * small.ahead + own
    rows.push({ line: second, cap: own, foot, late: rises.second })
  }
  const last = rows.at(-1)!
  const tail = -last.line.low * last.cap
  return { rows, wide: Math.max(...rows.map((row) => row.line.wide * row.cap)), top, foot, tail }
}

export type Sign = {
  readonly mesh: Mesh
  readonly write: (shot: Shot, letters: Letters | null, beat: number) => void
  readonly clear: () => void
  readonly hang: (shot: Shot, camera: PerspectiveCamera, eye: Eye, ratio: number) => void
  readonly seen: (camera: PerspectiveCamera) => Letter[]
}

export function signOf(): Sign {
  const canvas = new OffscreenCanvas(paper.width, paper.height)
  const pen = canvas.getContext("2d")!
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  const material = new MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthFunc: AlwaysDepth,
    alphaTest: 0.02,
  })
  const mesh = new Mesh(new PlaneGeometry(1, paper.height / paper.width), material)
  mesh.renderOrder = 9
  const ahead = new Vector3()
  const up = new Vector3()
  const right = new Vector3()
  let written = ""
  let cut: Letters | null = null
  let block: Block | null = null

  function writeRow({ line, cap, foot, late }: Row, beat: number) {
    const t = clamp((beat - late) / rises.beats)
    pen.save()
    pen.translate(paper.width / 2 - (line.wide * cap) / 2, foot)
    pen.beginPath()
    pen.rect(
      -paper.side,
      -cap * (1 + reach.over),
      line.wide * cap + 2 * paper.side,
      cap * (1 + reach.over + reach.under),
    )
    pen.clip()
    pen.scale(cap, -cap)
    for (const [at, glyph] of line.glyphs.entries()) {
      const wait = (at / line.glyphs.length) * rises.stagger
      const risen = 1 - (1 - clamp((t * 0.9 - wait) / rises.stagger)) ** 5
      if (risen === 0) continue
      pen.save()
      pen.translate(glyph.from, (risen - 1) * (1 + reach.over + reach.under))
      pen.fill(pathOf(glyph))
      pen.restore()
    }
    pen.restore()
  }

  return {
    mesh,
    write(shot, letters, beat) {
      block = letters === null || shot.word.place === "none" ? null : blockOf(shot, letters)
      mesh.visible = block !== null
      if (block === null) return
      const { text, line, place, ink, arrive } = shot.word
      const now = arrive === "whole" ? Infinity : beat
      const key = [text, line, place, ink, Math.min(now, rises.beats + rises.second), shot.id].join("|")
      if (key === written && cut === letters) return
      written = key
      cut = letters
      pen.clearRect(0, 0, paper.width, paper.height)
      pen.fillStyle = ink
      for (const row of block.rows) writeRow(row, now)
      texture.needsUpdate = true
    },
    clear() {
      block = null
      mesh.visible = false
    },
    hang({ word: { place, size, x = 0, y = 0 } }, camera, eye, ratio) {
      if (block === null) return
      const half = Math.tan((camera.fov * radians) / 2)
      const far = eye.focus
      const view = { wide: 2 * half * ratio * far, high: 2 * half * far }
      const { wide, top, foot, tail, rows } = block
      const pixel =
        place === "front"
          ? Math.min((view.wide * size) / wide, (view.high * tallest) / (foot - top))
          : Math.min((view.high * small.high) / rows[0]!.cap, (view.wide * small.across) / wide)
      const middle = (paper.height / 2 - (top + foot) / 2) * pixel
      const tall = (foot - top) * pixel
      const most = far * half * lowest - tall / 2 - tail * pixel
      const down = place === "front" ? Math.min(far * half * 0.62, most) : Math.min(far * half * small.down, most)
      const own = place === "front" ? { x, y } : { x: 0, y: 0 }
      mesh.scale.setScalar(pixel * paper.width)
      mesh.quaternion.copy(camera.quaternion)
      mesh.position
        .copy(eye.at)
        .addScaledVector(camera.getWorldDirection(ahead), far)
        .addScaledVector(up.setFromMatrixColumn(camera.matrixWorld, 1), own.y - down - middle)
        .addScaledVector(right.setFromMatrixColumn(camera.matrixWorld, 0), own.x)
    },
    seen(camera) {
      if (block === null) return []
      mesh.updateMatrixWorld()
      return block.rows.flatMap(({ line, cap, foot }) =>
        line.glyphs.flatMap(({ text, from, wide, steps }) => {
          if (text.trim() === "") return []
          const ups = steps.flatMap(({ values }) => values.filter((_, at) => at % 2 === 1))
          const [low, high] = [Math.min(...ups, 0), Math.max(...ups, 0)]
          const upTo = (at: number) => (paper.height / 2 - foot + at * cap) / paper.width
          const left = (from - line.wide / 2) * cap
          const [min, max] = [
            new Vector3(left / paper.width, upTo(low), 0),
            new Vector3((left + wide * cap) / paper.width, upTo(high), 0),
          ]
          return letterSeen(camera, text, { min, max }, mesh.matrixWorld)
        }),
      )
    },
  }
}
