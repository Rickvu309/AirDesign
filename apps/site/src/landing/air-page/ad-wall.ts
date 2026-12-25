export type AdPicture = {
  readonly name: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export type AdLayout = "wide" | "compact"

export type CameraView = {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly turn: number
  readonly left: number
  readonly top: number
}

type Shot = "page" | "near" | "sizes" | "wall"

export const heroCentre = { x: 270, y: 337 }

export const cameraViews: Record<AdLayout, Record<Shot, CameraView>> = {
  wide: {
    page: { ...heroCentre, scale: 0.9, turn: 0, left: 850, top: 350 },
    near: { ...heroCentre, scale: 0.97, turn: 0, left: 850, top: 350 },
    sizes: { x: 770, y: 447, scale: 0.7, turn: 0, left: 624, top: 350 },
    wall: { x: 770, y: 447, scale: 0.4, turn: -9, left: 624, top: 350 },
  },
  compact: {
    page: { ...heroCentre, scale: 0.5, turn: 0, left: 179, top: 192 },
    near: { ...heroCentre, scale: 0.54, turn: 0, left: 179, top: 192 },
    sizes: { x: 475, y: 593, scale: 0.35, turn: 0, left: 179, top: 295 },
    wall: { x: 500, y: 540, scale: 0.24, turn: -9, left: 179, top: 295 },
  },
}

export function cameraTransform({ x, y, scale, turn, left, top }: CameraView): string {
  return `translate(${left}px, ${top}px) rotate(${turn}deg) scale(${scale}) translate(${-x}px, ${-y}px)`
}

export const driftedWall = "translate(110px, -88px)"

const adGap = 30
const adShapes: Record<string, number> = { sun: 0.8, cream: 1, mango: 1 }

function column(x: number, w: number, names: readonly string[], top: number): AdPicture[] {
  let y = top
  return names.map((name) => {
    const h = Math.round(w * (adShapes[name] ?? 1.25))
    const ad = { name, x, y, w, h }
    y += h + adGap
    return ad
  })
}

function columnAbove(x: number, w: number, names: readonly string[]): AdPicture[] {
  const ads = column(x, w, names, 0)
  const last = ads.at(-1)
  const lift = last === undefined ? 0 : last.y + last.h + adGap
  return ads.map((ad) => ({ ...ad, y: ad.y - lift }))
}

export const campaignAds: Record<AdLayout, readonly AdPicture[]> = {
  wide: [
    ...column(-1046, 493, ["mango", "drip", "flask", "heel"], -680),
    ...column(-523, 493, ["cake", "shoe", "spritz", "sofa"], -940),
    ...columnAbove(0, 493, ["spritz", "burger"]),
    ...column(0, 493, ["cream", "cake"], 925),
    ...columnAbove(523, 493, ["sofa", "sun"]),
    ...column(523, 493, ["flask", "burger"], 925),
    ...columnAbove(1046, 493, ["shoe", "heel"]),
    ...column(1046, 493, ["drip", "sun"], 925),
    ...column(1569, 493, ["cream", "cake", "mango", "burger"], -760),
    ...column(2092, 493, ["flask", "sofa", "spritz", "shoe"], -950),
  ],
  compact: [
    ...column(-490, 460, ["cake", "shoe", "spritz", "sofa", "drip"], -880),
    ...columnAbove(0, 460, ["heel", "burger"]),
    ...column(0, 460, ["cream", "cake"], 1217),
    ...columnAbove(490, 460, ["spritz", "sun"]),
    ...column(490, 460, ["flask", "burger"], 1217),
    ...column(980, 460, ["drip", "heel", "mango", "cake", "shoe"], -980),
  ],
}

export const sizeAds: Record<AdLayout, readonly AdPicture[]> = {
  wide: [
    { name: "story", x: 570, y: 0, w: 380, h: 675 },
    { name: "land", x: 980, y: 0, w: 559, h: 292 },
    { name: "square", x: 980, y: 322, w: 353, h: 353 },
    { name: "sky", x: 1363, y: 322, w: 176, h: 353 },
    { name: "lead", x: 0, y: 705, w: 1539, h: 190 },
  ],
  compact: [
    { name: "story", x: 570, y: 0, w: 380, h: 675 },
    { name: "land", x: 0, y: 705, w: 640, h: 335 },
    { name: "square", x: 670, y: 705, w: 280, h: 280 },
    { name: "lead", x: 0, y: 1070, w: 950, h: 117 },
  ],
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
