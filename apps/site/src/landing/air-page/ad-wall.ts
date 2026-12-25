import { between, easeOut } from "../motion/curves"

export type AdPicture = {
  readonly name: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export type AdLayout = "wide" | "compact"

type View = { readonly width: number; readonly height: number }

const adGap = 30
const adHeights: Record<string, number> = { sun: 0.8, cream: 1, mango: 1 }
const adWidth = 520
const page = { width: 540, height: 675 }
const shortBelow = 500
const wallShare = 0.61
const wallTurn = -9

export const layoutFor = ({ width, height }: View): AdLayout => (width < 760 || width < height ? "compact" : "wide")

function column(x: number, top: number, names: readonly string[]): AdPicture[] {
  let y = top
  return names.map((name) => {
    const h = adWidth * (adHeights[name] ?? 1.25)
    const ad = { name, x, y, w: adWidth, h }
    y += h + adGap
    return ad
  })
}

const campaign = ["burger", "spritz", "shoe", "cake", "heel", "flask", "sofa", "mango", "drip", "sun", "cream"]

function columnDown(x: number, top: number, bottom: number, first: number): AdPicture[] {
  const names = Array.from({ length: 9 }, (_, index) => campaign[(first + index) % campaign.length] ?? "")
  return column(x, top, names).filter((ad) => ad.y < bottom)
}

export const campaignAds: Record<AdLayout, readonly AdPicture[]> = {
  wide: [
    ...columnDown(-2750, -1050, 1700, 4),
    ...columnDown(-2200, -1300, 1700, 6),
    ...columnDown(-1650, -1200, 1700, 0),
    ...columnDown(-1100, -900, 1700, 7),
    ...columnDown(-550, -990, 1900, 3),
    ...column(0, -1360, ["spritz", "burger"]),
    ...column(550, -1126, ["sofa", "sun"]),
    ...column(1100, -1360, ["shoe", "heel"]),
    ...columnDown(0, 935, 2100, 10),
    ...columnDown(550, 935, 2100, 5),
    ...columnDown(1100, 935, 2100, 8),
    ...columnDown(1650, -790, 2300, 10),
    ...columnDown(2200, -1000, 2300, 5),
    ...columnDown(2750, -1200, 2400, 7),
    ...columnDown(3300, -700, 2400, 1),
    ...columnDown(3850, -900, 2400, 9),
  ],
  compact: [
    ...columnDown(-1100, -1200, 2700, 7),
    ...columnDown(-550, -1400, 2700, 2),
    ...column(-25, -1360, ["heel", "burger"]),
    ...column(525, -1126, ["spritz", "sun"]),
    ...columnDown(-25, 1217, 2800, 10),
    ...columnDown(525, 1217, 2800, 5),
    ...columnDown(1075, -1100, 2800, 8),
    ...columnDown(1625, -900, 1000, 3),
  ],
}

export const sizeAds: Record<AdLayout, readonly AdPicture[]> = {
  wide: [
    { name: "story", x: 570, y: 0, w: 380, h: 675 },
    { name: "land", x: 980, y: 0, w: 640, h: 335 },
    { name: "square", x: 980, y: 365, w: 310, h: 310 },
    { name: "sky", x: 1320, y: 365, w: 155, h: 310 },
    { name: "lead", x: 0, y: 705, w: 1620, h: 200 },
  ],
  compact: [
    { name: "story", x: 570, y: 0, w: 380, h: 675 },
    { name: "land", x: 0, y: 705, w: 640, h: 335 },
    { name: "square", x: 670, y: 705, w: 280, h: 280 },
    { name: "lead", x: 0, y: 1070, w: 950, h: 117 },
  ],
}

export const wallMiddle: Record<AdLayout, { readonly x: number; readonly y: number }> = {
  wide: { x: 810, y: 452 },
  compact: { x: 475, y: 593 },
}

export const adLetters = [
  { name: "letter-s", x: 14, w: 88 },
  { name: "letter-h", x: 111, w: 78 },
  { name: "letter-n", x: 351, w: 78 },
  { name: "letter-e", x: 438, w: 88 },
] as const

export const flyingFruit = [
  { name: "half", w: 150, x: -430, y: -250, scale: 2.1, turn: -80 },
  { name: "lime", w: 90, x: 420, y: -330, scale: 2.6, turn: 120 },
  { name: "passion", w: 90, x: 480, y: 60, scale: 2.4, turn: -140 },
  { name: "lemon", w: 100, x: -480, y: 90, scale: 2.3, turn: 100 },
  { name: "orange", w: 130, x: 330, y: 400, scale: 2, turn: 60 },
  { name: "lime", w: 80, x: -300, y: 420, scale: 2.4, turn: -90 },
  { name: "lemon", w: 90, x: 130, y: -480, scale: 2.5, turn: 150 },
  { name: "half", w: 110, x: -140, y: -470, scale: 1.9, turn: 110 },
  { name: "passion", w: 80, x: 60, y: 470, scale: 2.2, turn: -60 },
] as const

const campaignStarts = 0.72

export const adSteps = ["photo", "cut", "ad", "sizes", "campaign"] as const

export function adStepAt(progress: number): number {
  return [0.13, 0.27, 0.5, campaignStarts].filter((start) => progress >= start).length
}

const isShort = ({ height }: View) => height < shortBelow

export function wallDrift(progress: number): { readonly x: number; readonly y: number } {
  const away = easeOut(between(progress, campaignStarts, 1) / 2)
  return { x: away * 330, y: away * -260 }
}

export function pageScale(view: View): number {
  const compact = layoutFor(view) === "compact"
  return Math.min(
    (view.width * (compact ? 0.82 : 0.5)) / page.width,
    (view.height * (compact ? 0.58 : isShort(view) ? 0.58 : 0.68)) / page.height,
  )
}

export function adCamera(view: View, step: number): string {
  const layout = layoutFor(view)
  const compact = layout === "compact"
  const alone = step < adSteps.indexOf("sizes")
  const { x, y } = alone ? { x: page.width / 2, y: page.height / 2 } : wallMiddle[layout]
  const everySize = Math.min(
    (view.width * 0.92) / (compact ? 950 : 1620),
    (view.height * (compact ? 0.7 : isShort(view) ? 0.56 : 0.68)) / (compact ? 1187 : 905),
  )
  const onWall = step === adSteps.indexOf("campaign")
  const scale = alone
    ? pageScale(view) * (step === adSteps.indexOf("ad") ? 1.06 : 1)
    : everySize * (onWall ? wallShare : 1)
  const low = isShort(view) ? 0.03 : 0
  const top = view.height * (onWall ? 0.5 : low + (alone && compact ? 0.53 : 0.49))
  return `translate(${view.width / 2}px, ${top}px) rotate(${onWall ? wallTurn : 0}deg) scale(${scale}) translate(${-x}px, ${-y}px)`
}
