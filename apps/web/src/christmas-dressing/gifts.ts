import { inks } from "./christmas-inks-art"

type Pen = CanvasRenderingContext2D

const circle = (pen: Pen, x: number, y: number, radius: number, ink: string) => {
  pen.fillStyle = ink
  pen.beginPath()
  pen.arc(x, y, radius, 0, Math.PI * 2)
  pen.fill()
}
const box = (pen: Pen, x: number, y: number, width: number, height: number, round: number, ink: string) => {
  pen.fillStyle = ink
  pen.beginPath()
  pen.roundRect(x, y, width, height, round)
  pen.fill()
}

function snowman(pen: Pen) {
  for (const [y, radius] of [
    [-5.4, 5.6],
    [-13.6, 4],
  ] as const) {
    circle(pen, 0, y, radius, inks.edge)
    circle(pen, 0, y, radius - 0.8, inks.snow)
  }
  circle(pen, -1.4, -14.4, 0.6, inks.night)
  circle(pen, 1.4, -14.4, 0.6, inks.night)
  pen.fillStyle = inks.carrot
  pen.beginPath()
  pen.moveTo(0, -13.8)
  pen.lineTo(4.4, -12.8)
  pen.lineTo(0, -12.4)
  pen.fill()
  box(pen, -3.4, -10.8, 6.8, 1.9, 0.9, inks.blue)
  box(pen, 1, -10, 1.9, 4.2, 0.6, inks.blue)
}

function slide(pen: Pen) {
  box(pen, -11, -14, 22, 14, 2.2, inks.edge)
  box(pen, -10.2, -13.2, 20.4, 12.4, 1.6, inks.snow)
  box(pen, -7.6, -11, 8, 1.6, 0.8, inks.night)
  for (const [index, ink] of [inks.shade, inks.blue, inks.pink].entries())
    box(pen, -7.4 + index * 5.4, -5.4 - index * 1.9, 3.8, 3.4 + index * 1.9, 0.7, ink)
}

function cane(pen: Pen) {
  const hook = () => {
    pen.beginPath()
    pen.moveTo(-2.6, -1.6)
    pen.lineTo(-2.6, -12)
    pen.arc(0.8, -12, 3.4, Math.PI, 0)
    pen.lineTo(4.2, -10.6)
    pen.stroke()
  }
  pen.lineCap = "round"
  pen.lineWidth = 4
  pen.strokeStyle = inks.edge
  hook()
  pen.lineWidth = 2.8
  pen.strokeStyle = inks.snow
  hook()
  pen.lineCap = "butt"
  pen.strokeStyle = inks.pink
  pen.setLineDash([2.2, 2.4])
  hook()
  pen.setLineDash([])
}

function pie(pen: Pen) {
  circle(pen, 0, -7.4, 7.4, inks.sun)
  for (const [from, to, ink] of [
    [-1.57, 0.5, inks.pink],
    [0.5, 1.9, inks.blue],
  ] as const) {
    pen.fillStyle = ink
    pen.beginPath()
    pen.moveTo(0, -7.4)
    pen.arc(0, -7.4, 7.4, from, to)
    pen.fill()
  }
}

function tree(pen: Pen) {
  box(pen, -1.3, -3, 2.6, 3, 0.4, inks.night)
  pen.lineJoin = "round"
  pen.lineWidth = 1.6
  pen.fillStyle = pen.strokeStyle = inks.mint
  for (const [y, half, high] of [
    [-2.6, 6.6, 7],
    [-7.4, 5, 6.6],
    [-12, 3.4, 5.4],
  ] as const) {
    pen.beginPath()
    pen.moveTo(-half, y)
    pen.lineTo(half, y)
    pen.lineTo(0, y - high)
    pen.closePath()
    pen.fill()
    pen.stroke()
  }
  circle(pen, 0, -18.4, 1.9, inks.sun)
  circle(pen, -2.6, -4.6, 1.1, inks.pink)
  circle(pen, 2.2, -8.8, 1.1, inks.snow)
}

export const gifts = [snowman, slide, cane, tree, pie] as const
