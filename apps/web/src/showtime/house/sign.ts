import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  PlaneGeometry,
  SphereGeometry,
} from "three"
import { rand } from "../curves"
import { paintedPoints, pixelsOf } from "./picture-points"
import { flatVertex } from "./room-art"
import { addMesh, perCopy, type House } from "./set"
import { bulbFragment, bulbVertex, letterFragment, letterVertex, ropeFragment } from "./sign-art"

export type Letter = {
  readonly pivot: Group
  readonly middle: number
  readonly home: number
  readonly watt: { value: number }
  up: number
  upSpeed: number
  swing: number
  swingSpeed: number
  turn: number
  turnSpeed: number
  wait: number
  landed: boolean
}

const inkSize = 320
const gap = 24
const edge = 44
const joinedScripts = /[\u0590-\u08ff\u0900-\u0dff\u0e00-\u0eff]/u

function lettersOf(name: string): readonly string[] {
  if (joinedScripts.test(name)) return [name]
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(name)].map(({ segment }) => segment)
}

const fontOf = (family: string) => `800 ${String(inkSize)}px ${family}`

function drawLetter(text: string, width: number, family: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = Math.ceil(width + edge * 2)
  canvas.height = Math.ceil(inkSize * 1.5)
  const context = canvas.getContext("2d", { willReadFrequently: true })!
  context.font = fontOf(family)
  context.textBaseline = "alphabetic"
  context.fillStyle = "black"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = "red"
  context.fillText(text, edge, inkSize * 1.12)
  return canvas
}

function bulbSpots(letter: HTMLCanvasElement) {
  const { width, height } = letter
  const pixels = pixelsOf(letter)
  const inside = (x: number, y: number) => {
    let lit = 0
    for (let dy = -10; dy < 10; dy += 1)
      for (let dx = -10; dx < 10; dx += 1)
        lit += pixels[((Math.floor(y) + dy) * width + Math.floor(x) + dx) * 4]! > 128 ? 1 : 0
    return lit > 360
  }
  return paintedPoints(letter, (width * height) / 700, (ink, at) => ink[at]! > 200).filter(({ x, y }) =>
    inside(x * width, y * height),
  )
}

export function hangSign({ paint, stage, lamps, half, tall, lite, still }: House, family: string) {
  const sign = new Group()
  stage.add(sign)
  const letters: Letter[] = []
  const place = new Matrix4()
  const build = (canvas: HTMLCanvasElement, scale: number, size: number, seed: number) => {
    const group = new Group()
    const watt = { value: 0 }
    const texture = new CanvasTexture(canvas)
    texture.generateMipmaps = true
    texture.minFilter = LinearMipmapLinearFilter
    const [w, h] = [canvas.width * scale, canvas.height * scale]
    const slices = lite ? 10 : 16
    const face = paint(letterVertex, letterFragment, { t: { value: texture }, watt }, { alphaToCoverage: true })
    const body = new InstancedMesh(new PlaneGeometry(w, h), face, slices)
    for (let slice = 0; slice < slices; slice += 1)
      body.setMatrixAt(slice, place.makeTranslation(0, 0, (slice / (slices - 1)) * 0.2))
    const spots = bulbSpots(canvas)
    const bulbs = new InstancedMesh(
      new SphereGeometry(0.026 * Math.max(0.7, size), 10, 8),
      paint(bulbVertex, bulbFragment, { watt, chase: { value: 1 } }),
      Math.max(1, spots.length),
    )
    for (const [index, { x, y }] of spots.entries())
      bulbs.setMatrixAt(index, place.makeTranslation((x - 0.5) * w, (0.5 - y) * h, 0.215))
    perCopy(bulbs, "seed", 1, (index) => [rand(index + seed * 50) * 0.7])
    bulbs.visible = spots.length > 0
    body.frustumCulled = bulbs.frustumCulled = false
    group.add(body, bulbs)
    const rope = addMesh(new CylinderGeometry(0.012, 0.012, 6, 6), paint(flatVertex, ropeFragment), group)
    rope.position.y = 3 + size * 0.36
    group.position.y = -3
    return { group, watt }
  }
  return {
    letters,
    spell(name: string, y: number, landed: (letter: Letter) => void) {
      const parts = lettersOf(name)
      const ruler = document.createElement("canvas").getContext("2d")!
      ruler.font = fontOf(family)
      const widths = parts.map((part) => ruler.measureText(part).width)
      const total = widths.reduce((sum, width) => sum + width + gap, 0)
      const size = Math.min(tall ? 0.86 : 1.12, ((half * (tall ? 1.75 : 1.5)) / total) * inkSize)
      const scale = size / inkSize
      let x = (-total * scale) / 2
      for (const [index, part] of parts.entries()) {
        const width = widths[index]!
        const middle = x + (width * scale) / 2
        x += (width + gap) * scale
        if (part.trim() === "") continue
        const { group, watt } = build(drawLetter(part, width, family), scale, size, index)
        const pivot = new Group()
        pivot.add(group)
        pivot.position.set(middle, y + 10, -2.3)
        sign.add(pivot)
        letters.push({
          pivot,
          middle,
          home: y + 3,
          watt,
          up: 7,
          upSpeed: 0,
          swing: (rand(index + 7) - 0.5) * 0.5,
          swingSpeed: 0,
          turn: (rand(index + 17) - 0.5) * 0.9,
          turnSpeed: 0,
          wait: 0.12 + index * 0.075 + rand(index) * 0.05,
          landed: false,
        })
      }
      lamps.uSignPos.value.set(0, y, -1.5)
      this.onLanded = landed
    },
    onLanded: undefined as ((letter: Letter) => void) | undefined,
    draw(dt: number, time: number) {
      const glow = lamps.uSign.value.setRGB(0, 0, 0)
      const sway = still ? 0 : 1
      for (const letter of letters) {
        letter.wait -= dt
        if (still) letter.up = letter.swing = letter.turn = 0
        else if (letter.wait <= 0 && swung(letter, dt)) this.onLanded?.(letter)
        const { pivot, middle, home, up, swing, turn, watt } = letter
        pivot.position.y = home + up
        pivot.rotation.set(
          turn * 0.18 + Math.sin(time * 0.8 + middle) * 0.006 * sway,
          turn * 0.7,
          swing * 0.5 + Math.sin(time * 0.7 + middle * 2) * 0.008 * sway,
        )
        const share = (watt.value * 1.5) / letters.length
        glow.r += 1.5 * share
        glow.g += 1.05 * share
        glow.b += 0.62 * share
      }
    },
  }
}

const swingSteps = 4

function swung(letter: Letter, dt: number): boolean {
  const step = dt / swingSteps
  for (let each = 0; each < swingSteps; each += 1) {
    letter.upSpeed += (-letter.up * 62 - letter.upSpeed * 8.2) * step
    letter.up += letter.upSpeed * step
    letter.swingSpeed += (-letter.swing * 7 - letter.swingSpeed * 0.9) * step
    letter.swing += letter.swingSpeed * step
    letter.turnSpeed += (-letter.turn * 11 - letter.turnSpeed * 0.8) * step
    letter.turn += letter.turnSpeed * step
  }
  if (letter.landed || letter.up >= 0) return false
  letter.landed = true
  letter.swingSpeed += (rand(letter.middle) - 0.5) * 0.7
  return true
}
