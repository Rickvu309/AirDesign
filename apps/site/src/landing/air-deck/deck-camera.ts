import { between, easeInOut, lerp, smooth } from "../motion/curves"

type Spot = { readonly x: number; readonly y: number }
type View = { readonly width: number; readonly height: number }

const slide = { width: 1200, height: 675 }
const gap = 26
const cell = { width: (slide.width + gap) / 2, height: (slide.height - (gap * 9) / 16) / 2 + gap }
const smallScale = (slide.width - gap) / 2 / slide.width

const wideGrid = [
  [1, 0],
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [3, 2],
  [3, 1],
  [3, 0],
] as const
const narrowGrid = [
  [0, 0],
  [0, 2],
  [1, 2],
  [0, 3],
  [1, 3],
  [0, 4],
  [1, 4],
  [0, 5],
  [1, 5],
] as const

const shortBelow = 500
const narrowTop = 90
const narrowChrome = 205

const isNarrow = ({ width, height }: View) => width < height

function spots(view: View): Spot[] {
  return (isNarrow(view) ? narrowGrid : wideGrid).map(([column, row]) => ({
    x: column * cell.width,
    y: row * cell.height,
  }))
}

function wholeDeck(view: View): View {
  const [columns, rows] = isNarrow(view) ? [2, 6] : [4, 3]
  return { width: columns * cell.width - gap, height: rows * cell.height - gap }
}

export function deckCamera(view: View, progress: number): string {
  const { width, height } = view
  const narrow = isNarrow(view)
  const short = !narrow && height < shortBelow
  const home = spots(view)[0] ?? { x: 0, y: 0 }
  const all = wholeDeck(view)
  const near = narrow
    ? (height * 0.56) / slide.height
    : Math.min((width * 0.86) / slide.width, (height * (short ? 0.6 : 0.74)) / slide.height)
  const far = Math.min(
    (width * (narrow ? 0.92 : 0.94)) / all.width,
    (narrow ? height - narrowChrome : height * (short ? 0.58 : 0.7)) / all.height,
  )
  const rise = easeInOut(between(progress, 0.02, 0.24))
  const back = easeInOut(between(progress, 0.66, 0.93))
  const across = smooth(between(progress, 0.26, 0.6))
  const halfSeen = width / near / 2 - 10
  const lookedAt = narrow ? lerp(halfSeen, slide.width - halfSeen, across) : slide.width / 2
  const x = lerp(home.x + lookedAt, all.width / 2, back)
  const y = lerp(home.y + slide.height / 2, all.height / 2, back)
  const low = height * 0.82 + (slide.height * near) / 2
  const nearTop = lerp(low, height * (narrow ? 0.47 : short ? 0.52 : 0.485), rise)
  const farTop = narrow ? narrowTop + (height - narrowChrome) / 2 : height * (short ? 0.51 : 0.47)
  const turn = Math.sin(back * Math.PI) * -5
  return `translate(${width / 2}px, ${lerp(nearTop, farTop, back)}px) rotate(${turn}deg) scale(${lerp(near, far, back)}) translate(${-x}px, ${-y}px)`
}

export function slidePlace(view: View, index: number, progress: number): { transform: string; shown: boolean } {
  const places = spots(view)
  const home = places[0] ?? { x: 0, y: 0 }
  const place = places[index] ?? home
  if (index === 0) return { transform: `translate(${place.x}px, ${place.y}px)`, shown: true }
  const back = easeInOut(between(progress, 0.66, 0.93))
  const out = easeInOut(between(back, 0.02 + index * 0.045, 0.6 + index * 0.045))
  const x = lerp(home.x + (slide.width * (1 - smallScale)) / 2, place.x, out)
  const y = lerp(home.y + (slide.height * (1 - smallScale)) / 2, place.y, out)
  const turn = (1 - out) * (index % 2 === 0 ? -22 : 24)
  return { transform: `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${smallScale})`, shown: out > 0.001 }
}
