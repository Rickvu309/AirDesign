import { between, clamp, easeInOut, easeOut, knock, lerp, smooth, spring } from "../motion/curves"
import { partsOf } from "../motion/page-motion"
import type { SceneName } from "./hero-scenes-art"

export type Stage = {
  readonly width: number
  readonly height: number
  readonly narrow: boolean
  readonly clear: number
}

type Scene = {
  readonly fit: (stage: Stage) => void
  readonly draw: (seconds: number) => void
}

function place(picture: HTMLElement, x: number, y: number, turn = 0, wide = 1, tall = wide): void {
  picture.style.transform = `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${wide}, ${tall})`
}

const lensesOnGlasses = [
  { x: 0.2482, y: 0.1666, across: 0.1633, down: 0.1374 },
  { x: 0.7369, y: 0.1737, across: 0.1685, down: 0.1439 },
]
const glassesRatio = 0.35

function sun(root: HTMLElement): Scene {
  const part = partsOf(root)
  const glasses = part("img")
  const blurred = part("[data-blurred]")
  const sharp = part("[data-sharp]")
  const lenses = root.parentElement?.querySelectorAll("#hero-lens ellipse") ?? []
  let stage: Stage = { width: 0, height: 0, narrow: false, clear: 0 }
  let width = 0
  let wordsTop = 0
  return {
    fit: (next) => {
      stage = next
      width = Math.min(stage.width * (stage.narrow ? 0.94 : 0.6), stage.height * 1.05)
      glasses.style.width = `${width}px`
      wordsTop = blurred.offsetTop
    },
    draw: (seconds) => {
      const pass = easeInOut(between(seconds, 0.1, 1.05))
      const home = spring(seconds - 1.05, 1.15, 0.55)
      const flownX = lerp(stage.width * 1.02, stage.width * (stage.narrow ? -0.1 : 0.06), pass)
      const flownY = lerp(stage.height * 0.06, stage.height * 0.2, pass)
      const x = lerp(flownX, (stage.width - width) / 2, home)
      const y = lerp(flownY, stage.height * (stage.narrow ? 0.36 : 0.375), home)
      const turn = lerp(lerp(16, -6, pass), -7, home)
      place(glasses, x, y, turn)
      const blur = lerp(Math.min(stage.width, stage.height) * 0.03, 0, smooth(between(seconds, 1.05, 1.5)))
      blurred.style.filter = blur > 0.2 ? `blur(${blur}px)` : "none"
      sharp.style.visibility = blur > 0.2 ? "inherit" : "hidden"
      const angle = (turn * Math.PI) / 180
      const middleX = x + width / 2
      const middleY = y + (width * glassesRatio) / 2
      lensesOnGlasses.forEach((lens, index) => {
        const across = (lens.x - 0.5) * width
        const down = (lens.y - glassesRatio / 2) * width
        const cx = middleX + across * Math.cos(angle) - down * Math.sin(angle)
        const cy = middleY + across * Math.sin(angle) + down * Math.cos(angle) - wordsTop
        const shape = {
          cx,
          cy,
          rx: lens.across * width,
          ry: lens.down * width,
          transform: `rotate(${turn} ${cx} ${cy})`,
        }
        for (const [name, value] of Object.entries(shape)) lenses[index]?.setAttribute(name, String(value))
      })
    },
  }
}

function kick(root: HTMLElement): Scene {
  const shoe = partsOf(root)("img")
  const letters = [...root.querySelectorAll<HTMLElement>("i")]
  let stage: Stage = { width: 0, height: 0, narrow: false, clear: 0 }
  let width = 0
  let fromMiddle: number[] = []
  return {
    fit: (next) => {
      stage = next
      width = Math.min(stage.width * (stage.narrow ? 0.86 : 0.4), stage.height * (stage.narrow ? 0.42 : 0.64))
      shoe.style.width = `${width}px`
      fromMiddle = letters.map(
        (letter) => Math.abs(letter.offsetLeft + letter.offsetWidth / 2 - stage.width / 2) / stage.width,
      )
    },
    draw: (seconds) => {
      const run = between(seconds, 0, 0.62)
      const landed = seconds - 0.62
      const hit = knock(landed, 2.6, 6)
      const jump = Math.sin(run * Math.PI) * 0.2 - 0.05 * (1 - run)
      place(
        shoe,
        lerp(-width * 1.1, (stage.width - width) / 2, run),
        stage.height * ((stage.narrow ? 0.27 : 0.3) - jump + hit * 0.03),
        lerp(-150, -46, easeOut(run)) + hit * 9 - 8 * smooth(between(landed, 0.1, 2.6)),
        1 + hit * 0.05,
        1 - hit * 0.09,
      )
      letters.forEach((letter, index) => {
        const since = landed - (fromMiddle[index] ?? 0) * 0.26
        const lift = Math.max(-0.1, knock(since, 1.9, 5)) * stage.height * 0.16
        const turn = knock(since, 1.7, 5) * (index % 2 === 0 ? -9 : 9)
        letter.style.transform = `translateY(${-lift}px) rotate(${turn}deg)`
      })
      const edge = lerp(-20, 125, easeInOut(between(seconds, 0, 0.78)))
      root.style.clipPath = edge > 120 ? "none" : `polygon(0 0, ${edge}% 0, ${edge - 18}% 100%, 0 100%)`
    },
  }
}

function bite(root: HTMLElement): Scene {
  const part = partsOf(root)
  const burger = part("img")
  const first = part("[data-first]")
  const second = part("[data-second]")
  let stage: Stage = { width: 0, height: 0, narrow: false, clear: 0 }
  let width = 0
  return {
    fit: (next) => {
      stage = next
      width = Math.min(stage.width * (stage.narrow ? 0.92 : 0.36), stage.height * (stage.narrow ? 0.4 : 0.6))
      burger.style.width = `${width}px`
      second.style.top = stage.narrow ? `${stage.height * 0.225 + width * 0.7}px` : ""
    },
    draw: (seconds) => {
      const fall = between(seconds, 0.05, 0.5) ** 2
      const landed = seconds - 0.5
      const hit = landed > 0 ? Math.exp(-7 * landed) * Math.cos(landed * 17) : 0
      place(
        burger,
        (stage.width - width) / 2,
        lerp(-width, stage.height * (stage.narrow ? 0.225 : 0.33), fall) + hit * stage.height * 0.03,
        lerp(-14, 0, fall) + knock(landed, 2, 5) * 3,
        1 + hit * 0.13,
        1 - hit * 0.17,
      )
      const stretch = lerp(0.2, 1, spring(landed + 0.12, 1.9, 0.33))
      first.style.transform = `scaleY(${stretch}) translateY(${(1 - easeOut(between(seconds, 0.3, 0.6))) * 40}%)`
      second.style.transform = `scaleY(${1 - hit * 0.62}) scaleX(${1 + hit * 0.1})`
      const edge = easeInOut(between(seconds, 0, 0.55)) * 106
      root.style.clipPath = edge > 104 ? "none" : `inset(0 0 ${100 - edge}% 0)`
    },
  }
}

const heelRatio = 625 / 800

function couture(root: HTMLElement): Scene {
  const part = partsOf(root)
  const heel = part("img")
  const first = part("[data-first]")
  const second = part("[data-second]")
  let stage: Stage = { width: 0, height: 0, narrow: false, clear: 0 }
  let width = 0
  let x = 0
  let y = 0
  return {
    fit: (next) => {
      stage = next
      y = stage.height * (stage.narrow ? 0.36 : 0.115)
      width = stage.narrow
        ? Math.min(stage.width * 0.8, stage.height * 0.38, (stage.clear - y - 6) / heelRatio)
        : Math.min(stage.width * 0.35, stage.height * 0.6)
      x = stage.narrow ? (stage.width - width) / 2 - stage.width * 0.03 : stage.width * 0.625
      heel.style.width = `${width}px`
    },
    draw: (seconds) => {
      const down = between(seconds, 0, 0.5) ** 1.7
      const sway = knock(seconds - 0.5, 1.5, 3.4)
      const drop = lerp(-stage.height * 0.7, y, down) - Math.abs(sway) * 8
      place(heel, x + sway * 6, drop, lerp(-24, 0, down) + sway * 6)
      second.style.transform = `rotate(${sway * 3.4}deg)`
      first.style.transform = `translateX(${(1 - easeOut(between(seconds, 0.35, 1.05))) * -30}%)`
      first.style.opacity = String(between(seconds, 0.3, 0.55))
      const open = easeInOut(between(seconds, 0.02, 0.85)) * 1.35 * Math.hypot(stage.width, stage.height)
      root.style.clipPath = seconds > 0.9 ? "none" : `circle(${open}px at ${x + width * 0.12}px ${y + width * 0.74}px)`
    },
  }
}

const boardClimb = [
  70, 96, 88, 112, 104, 120, 98, 108, 150, 178, 196, 188, 214, 206, 172, 196, 226, 268, 300, 322, 356, 338, 372, 396,
  372, 402, 430, 462, 486,
]
const chartWidth = 1440
const chartHeight = 560
const chartHeadroom = 40

function board(root: HTMLElement): Scene {
  const part = partsOf(root)
  const area = part<SVGPathElement>("[data-area]")
  const line = part<SVGPathElement>("[data-line]")
  const words = part("[data-words]")
  const remark = part("[data-remark]")
  const highest = Math.max(...boardClimb)
  let heights = boardClimb
  const across = (index: number) => (index / (boardClimb.length - 1)) * chartWidth
  const heightAt = (index: number) => {
    const before = heights[Math.floor(index)] ?? 0
    return lerp(before, heights[Math.ceil(index)] ?? before, index % 1)
  }
  return {
    fit: ({ narrow }) => {
      const floor = narrow ? 275 : 180
      const room = chartHeight - chartHeadroom - floor
      heights = boardClimb.map((value) => chartHeight - floor - (value / highest) * room)
    },
    draw: (seconds) => {
      const drawn = easeInOut(between(seconds, 0.3, 1.5)) * (boardClimb.length - 1)
      const reached = [...Array(Math.floor(drawn) + 1).keys(), clamp(drawn, 0, boardClimb.length - 1)]
      const path = `M${reached.map((index) => `${across(index).toFixed(1)} ${heightAt(index).toFixed(1)}`).join("L")}`
      line.setAttribute("d", path)
      area.setAttribute("d", `${path}L${across(drawn).toFixed(1)} ${chartHeight}L0 ${chartHeight}Z`)
      words.style.transform = `translateY(${(1 - easeOut(between(seconds, 0.1, 0.9))) * 26}cqh)`
      const pop = spring(seconds - 1.35, 1.7, 0.5)
      remark.style.opacity = String(between(seconds, 1.35, 1.5))
      remark.style.transform = `translateY(${(1 - pop) * 24}px) scale(${lerp(0.9, 1, pop)})`
      const rise = easeOut(between(seconds, 0, 0.8))
      root.style.clipPath = rise > 0.999 ? "none" : `inset(${(1 - rise) * 100}% 0 0 0)`
    },
  }
}

export const sceneMakers: Record<SceneName, (root: HTMLElement) => Scene> = { sun, kick, bite, couture, board }
