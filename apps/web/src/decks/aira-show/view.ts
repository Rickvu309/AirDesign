import type { Costume } from "@/christmas/season"
import { clamp, easeInOut, lerp, mixInk } from "@/motion/motion"
import { bodyOf, poseAt } from "./character"
import { drawShow } from "./show"
import { createShowHands } from "./show-hands"
import { baseline, buildStage, letterSize, middle, type Inks } from "./stage"

const wide = 1240
const above = 620
const below = 220
const needed = 480
const margins = 120

function inksOf(pen: CanvasRenderingContext2D, style: CSSStyleDeclaration): Inks {
  const token = (name: string) => {
    pen.fillStyle = style.getPropertyValue(name).trim()
    return String(pen.fillStyle)
  }
  const paper = token("--background")
  const blue = token("--primary")
  return {
    paper,
    blue,
    hands: token("--aira-hands"),
    ink: token("--foreground"),
    soft: mixInk(paper, blue, 0.3),
    crowd: token("--dot"),
    coral: token("--claude"),
    glow: token("--glow-blue"),
    guide: token("--snap-guide"),
    shade: token("--black-20"),
  }
}

export type Parts = {
  readonly root: HTMLElement
  readonly canvas: HTMLCanvasElement
  readonly picture: HTMLElement
}

function partsOf({ root, canvas, picture }: Parts) {
  const heading = root.querySelector("h1")
  const icon = root.querySelector("svg")
  const pen = canvas.getContext("2d")
  return heading && icon && pen ? { root, canvas, picture, heading, icon, pen } : null
}

function frameOf({ root, canvas, picture, heading, icon, pen }: NonNullable<ReturnType<typeof partsOf>>) {
  const style = getComputedStyle(heading)
  const box = root.getBoundingClientRect()
  const line = heading.getBoundingClientRect()
  const mark = icon.getBoundingClientRect()
  const room = root.parentElement?.getBoundingClientRect() ?? box
  const scale = Number.parseFloat(style.fontSize) / letterSize
  pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const { fontBoundingBoxAscent: rise, fontBoundingBoxDescent: drop } = pen.measureText("x")
  const foot = line.top + (line.height + rise - drop) / 2
  const floor = baseline + (box.bottom - foot) / scale
  const density = window.devicePixelRatio || 1
  canvas.width = Math.round(wide * scale * density)
  canvas.height = Math.round((above + below) * scale * density)
  canvas.style.width = `${String(wide * scale)}px`
  canvas.style.height = `${String((above + below) * scale)}px`
  canvas.style.bottom = `${String(-below * scale)}px`
  const size = mark.width / 24 / scale
  const stage = buildStage(pen, {
    font: style.fontFamily,
    inks: inksOf(pen, style),
    floor,
    home: { x: middle, y: baseline + (mark.top + mark.height / 2 - foot) / scale - 0.95 * size, size },
  })
  const fit = clamp(Math.min((box.bottom - room.top) / needed, (room.width + margins) / 1080) / scale)
  picture.style.width = `${String(stage.block.width * scale * fit)}px`
  picture.style.height = `${String(needed * scale * fit)}px`
  return { stage, scale: scale * density, fit }
}

export function openView(parts: Parts) {
  const found = partsOf(parts)
  if (!found) return null
  const { pen, canvas } = found
  let frame = frameOf(found)
  let drawn = 0
  let hands = createShowHands()
  return {
    measure: () => {
      frame = frameOf(found)
      hands = createShowHands()
    },
    draw: (time: number, costume: Costume | undefined) => {
      const { stage, scale, fit } = frame
      if (time > drawn) costume?.step(time - drawn, bodyOf(poseAt(stage, time)))
      drawn = time
      const zoom = scale * lerp(1, fit, easeInOut(clamp(time / 0.9)))
      pen.setTransform(1, 0, 0, 1, 0, 0)
      pen.clearRect(0, 0, canvas.width, canvas.height)
      pen.setTransform(zoom, 0, 0, zoom, canvas.width / 2 - middle * zoom, above * scale - stage.floor * zoom)
      drawShow(pen, stage, time, hands, costume)
    },
  }
}
