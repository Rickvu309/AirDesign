import { CylinderGeometry, Color, Group, Mesh, RingGeometry, CircleGeometry } from "three"
import { look } from "../light/look.js"
import { textureOf } from "../photo/skins.js"
import { blankPaper } from "../photo/picture.js"
import { circle } from "../pose/numbers.js"

export const thick = 0.24
const finest = 2048
const petals = 5

function printed(wide: number, high: number, colour: string, paint: (pen: OffscreenCanvasRenderingContext2D) => void) {
  const canvas = new OffscreenCanvas(wide, high)
  const pen = canvas.getContext("2d")!
  pen.fillStyle = colour
  pen.fillRect(0, 0, wide, high)
  paint(pen)
  return textureOf(canvas)
}

const topOf = (stripe: string) =>
  printed(finest, finest, blankPaper, (pen) => {
    const half = finest / 2
    pen.translate(half, half)
    pen.fillStyle = stripe
    for (let petal = 0; petal < petals; petal++) {
      pen.rotate(circle / petals)
      pen.beginPath()
      pen.ellipse(half * 0.23, 0, half * 0.17, half * 0.085, 0, 0, circle)
      pen.fill()
    }
    pen.strokeStyle = stripe
    for (const [out, wide] of [
      [0.5, 0.012],
      [0.965, 0.02],
    ] as const) {
      pen.lineWidth = half * wide
      pen.beginPath()
      pen.arc(0, 0, half * out, 0, circle)
      pen.stroke()
    }
  })

export function tableOf() {
  const gloss = { roughness: 0.42, specularIntensity: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.16, leak: 0.25 }
  const plate = new Mesh(new CircleGeometry(1, 160).rotateX(-Math.PI / 2), look({ key: "tray", ...gloss }))
  const edge = new Mesh(new CylinderGeometry(1, 1, thick, 160, 1, true), look({ key: "tray", ...gloss }))
  const lip = new Mesh(new RingGeometry(0, 1, 160).rotateX(Math.PI / 2), look({ key: "tray", ...gloss }))
  let marked = ""
  edge.position.y = -thick / 2
  lip.position.y = -thick
  for (const mesh of [plate, edge, lip]) {
    mesh.castShadow = true
    mesh.receiveShadow = true
  }
  const group = new Group().add(plate, edge, lip)
  return {
    group,
    shape(wide: number, many: number, colour: Color) {
      const stripe = colour.getStyle()
      const marks = `${many} ${stripe}`
      for (const mesh of [plate, edge, lip]) mesh.scale.set(wide, 1, wide)
      if (marked === marks) return
      marked = marks
      lip.material.color.copy(colour)
      for (const { material } of [plate, edge]) {
        material.map?.dispose()
        material.needsUpdate = true
      }
      plate.material.map = topOf(stripe)
      edge.material.map = printed(finest * 2, 96, stripe, (pen) => {
        pen.fillStyle = blankPaper
        const all = many * 4
        for (let mark = 0; mark < all; mark++) {
          pen.beginPath()
          pen.roundRect(((mark + 0.3) / all) * finest * 2, 30, (0.4 / all) * finest * 2, 36, 8)
          pen.fill()
        }
      })
    },
    free() {
      for (const mesh of [plate, edge, lip]) {
        mesh.material.map?.dispose()
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    },
  }
}
