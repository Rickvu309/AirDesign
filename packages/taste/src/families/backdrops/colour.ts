import { counts } from "../../tree/index.js"
import { backdropFacts as f } from "./facts.js"
import type { Inked, Ring } from "./ink.js"
import type { Paint } from "./marks.js"

export type SceneScript = {
  readonly name: string
  readonly base: string
  readonly accent: string
  readonly shadow: string
  readonly rim: string
  readonly skyTop: string
  readonly skyBottom: string
}

const c = counts({
  thin: 2.3,
  curve: 0.5523,
  rainGap: 22,
  rainLean: 0.045,
  fog: 0.36,
  edge: 0.14,
  glow: 0.55,
  lit: 0.28,
  shade: 0.48,
  far: 0.45,
  deep: 0.62,
})

const black = "#000000"
const frameOf = (w: number, h: number): readonly Ring[] => [
  {
    points: [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ],
    closed: true,
  },
]
const channel = (hex: string, at: number) => Number.parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16)
const mix = (from: string, to: string, t: number) => {
  const byte = (at: number) => Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * t)
  const text = (value: number) => value.toString(16).padStart(2, "0")
  return `#${text(byte(0))}${text(byte(1))}${text(byte(2))}`.toUpperCase()
}
const num = (value: number) => {
  const text = String(Math.round(value * f.rounding) / f.rounding)
  return text.startsWith("0.") ? text.slice(1) : text
}
const pair = (x: number, y: number) => `${num(x)} ${num(y)}`

function disc(cx: number, cy: number, r: number) {
  const k = r * c.curve
  return `M${pair(cx - r, cy)}C${pair(cx - r, cy - k)} ${pair(cx - k, cy - r)} ${pair(cx, cy - r)}C${pair(cx + k, cy - r)} ${pair(cx + r, cy - k)} ${pair(cx + r, cy)}C${pair(cx + r, cy + k)} ${pair(cx + k, cy + r)} ${pair(cx, cy + r)}C${pair(cx - k, cy + r)} ${pair(cx - r, cy + k)} ${pair(cx - r, cy)}Z`
}

function arch(w: number, h: number) {
  const cx = w * 0.5
  const half = Math.min(w, h) * 0.16
  const thick = half * 0.22
  const crown = h * 0.28
  const foot = h * 0.7
  const [left, right] = [cx - half, cx + half]
  const [innerL, innerR] = [left + thick, right - thick]
  const k = half * c.curve
  const ki = (half - thick) * c.curve
  return [
    `M${pair(left, foot)}L${pair(left, crown + half)}`,
    `C${pair(left, crown + half - k)} ${pair(cx - k, crown)} ${pair(cx, crown)}`,
    `C${pair(cx + k, crown)} ${pair(right, crown + half - k)} ${pair(right, crown + half)}`,
    `L${pair(right, foot)}L${pair(innerR, foot)}L${pair(innerR, crown + half)}`,
    `C${pair(innerR, crown + half - ki)} ${pair(cx + ki, crown + thick)} ${pair(cx, crown + thick)}`,
    `C${pair(cx - ki, crown + thick)} ${pair(innerL, crown + half - ki)} ${pair(innerL, crown + half)}`,
    `L${pair(innerL, foot)}Z`,
  ].join("")
}

const hue: Readonly<Record<Paint, (script: SceneScript) => string>> = {
  paper: (script) => mix(script.base, script.skyTop, c.lit),
  haze: (script) => mix(script.base, script.skyTop, c.far),
  mist: (script) => mix(script.base, script.shadow, c.shade),
  tone: (script) => mix(script.base, script.shadow, c.deep),
  shade: (script) => script.shadow,
  ink: (script) => script.shadow,
}

const detail = (name: string) =>
  /outline|needles|bark|leaflet|stems|rings|marks|hatching|cracks|chips|ribs|veins|grain|underside|clumps|fringe/i.test(
    name,
  )

function areaOf(layer: Inked) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const take = (x: number, y: number) => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  for (const ring of layer.rings) for (const [x, y] of ring.points) take(x, y)
  for (const d of layer.paths ?? []) {
    const nums = d.match(/-?\d*\.?\d+/g)
    if (nums === null) continue
    for (let i = 0; i + 1 < nums.length; i += 2) take(Number(nums[i]), Number(nums[i + 1]))
  }
  if (!Number.isFinite(minX)) return 0
  return Math.max(0, maxX - minX) * Math.max(0, maxY - minY)
}

function lift(color: string, script: SceneScript, area: number, page: number) {
  const share = Math.sqrt(area / page)
  const t = Math.max(0, Math.min(0.7, ((0.32 - share) / 0.32) * 0.7))
  return t < 0.06 ? color : mix(color, script.skyTop, t)
}

const spots = [
  [0.16, 0.18, 0.05],
  [0.36, 0.12, 0.09],
  [0.58, 0.2, 0.06],
  [0.78, 0.1, 0.11],
  [0.24, 0.36, 0.07],
  [0.5, 0.3, 0.12],
  [0.7, 0.38, 0.08],
  [0.88, 0.26, 0.045],
] as const

const lowSpots = [
  [0.22, 0.52, 0.07],
  [0.4, 0.6, 0.09],
  [0.62, 0.48, 0.06],
  [0.78, 0.66, 0.08],
] as const

function bokehOf(script: SceneScript, w: number, h: number): readonly Inked[] {
  const strong = script.name === "dusk" || script.name === "fire"
  const sky = mix(script.rim, script.skyTop, strong ? 0.2 : 0.5)
  const placed = strong ? [...spots, ...lowSpots] : spots.filter((_, at) => at % 2 === 0)
  return placed.map(([x, y, share], at) => {
    const r = Math.min(w, h) * share * (strong ? 0.9 : 0.7)
    const cx = Math.min(w - r - 2, Math.max(r + 2, w * x))
    const cy = Math.min(h - r - 2, Math.max(r + 2, h * y))
    return {
      name: `Bokeh ${String(at + 1)}`,
      color: at % 2 === 0 ? sky : script.rim,
      fill: "paper" as const,
      opacity: strong ? (at % 2 === 0 ? 0.45 : 0.88) : 0.1,
      blur: strong ? 4 + share * 24 : 8,
      rings: [],
      paths: [disc(cx, cy, r)],
    }
  })
}

function fogOf(script: SceneScript, outdoor: boolean, w: number, h: number): readonly Inked[] {
  const r = Math.min(w, h) * (outdoor ? 0.34 : 0.26)
  const cy = h * (outdoor ? 0.56 : 0.5)
  const glow = mix(script.rim, script.skyTop, 0.25)
  return [
    {
      name: "Fog",
      color: mix(script.skyTop, script.base, outdoor ? 0.2 : 0.4),
      fill: "paper",
      opacity: c.fog,
      blur: 34,
      rings: [],
      paths: [disc(w * 0.5, cy, r)],
    },
    {
      name: "Fog core",
      color: glow,
      fill: "paper",
      opacity: outdoor ? 0.28 : 0.12,
      blur: 18,
      rings: [],
      paths: [disc(w * 0.5, cy, r * 0.55)],
    },
  ]
}

function edgeOf(name: string, script: SceneScript, points: Ring["points"]): Inked {
  return {
    name,
    color: script.shadow,
    fill: "shade",
    opacity: c.edge,
    blur: 36,
    rings: [{ points, closed: true }],
  }
}

function inside(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
) {
  const [dx, dy] = [x1 - x0, y1 - y0]
  let [u0, u1] = [0, 1]
  const hit = (p: number, q: number) => {
    if (p === 0) return q >= 0
    const t = q / p
    if (p < 0) {
      if (t > u1) return false
      if (t > u0) u0 = t
    } else {
      if (t < u0) return false
      if (t < u1) u1 = t
    }
    return true
  }
  if (!hit(-dx, x0 - left) || !hit(dx, right - x0) || !hit(-dy, y0 - top) || !hit(dy, bottom - y0) || u1 < u0) return ""
  return `M${pair(x0 + u0 * dx, y0 + u0 * dy)}L${pair(x0 + u1 * dx, y0 + u1 * dy)}`
}

function streaks(
  script: SceneScript,
  w: number,
  h: number,
  name: string,
  gap: number,
  weight: number,
  opacity: number,
) {
  const pad = Math.max(2, weight)
  const columns = Math.ceil(w / gap)
  return {
    name,
    color: script.rim,
    opacity,
    weight,
    rings: [],
    paths: [
      Array.from({ length: columns }, (_, at) => {
        const length = h * (name === "Rain" ? 0.12 + ((at * 5) % 7) / 24 : 0.28 + ((at * 3) % 5) / 16)
        const y = pad + (((at * (name === "Rain" ? 19 : 29)) % 97) / 97) * (h - length - pad * 2)
        const x = pad + at * gap + ((at * 3) % 7)
        return inside(x, y, x - length * c.rainLean, y + length, pad, pad, w - pad, h - pad)
      }).join(""),
    ],
  }
}

function rainOf(script: SceneScript, w: number, h: number): readonly Inked[] {
  const scale = Math.hypot(w, h) / f.reference
  return [
    streaks(script, w, h, "Rain", c.rainGap, Math.max(0.4, scale * 0.22), 0.5),
    streaks(script, w, h, "Rain near", c.rainGap * 2.4, Math.max(0.9, scale * 0.55), 0.35),
  ]
}

function gateOf(script: SceneScript, w: number, h: number): readonly Inked[] {
  return [
    {
      name: "Gate glow",
      color: script.accent,
      fill: "paper",
      opacity: c.glow,
      blur: 16,
      glow: script.accent,
      rings: [],
      paths: [arch(w, h)],
    },
    {
      name: "Gate",
      color: script.rim,
      fill: "paper",
      opacity: 0.9,
      rings: [],
      paths: [arch(w * 0.92, h * 0.96)],
    },
  ]
}

function vignetteOf(script: SceneScript, w: number, h: number): readonly Inked[] {
  return [
    edgeOf("Vignette top", script, [
      [0, 0],
      [w, 0],
      [w, h * 0.12],
      [0, h * 0.12],
    ]),
    edgeOf("Vignette bottom", script, [
      [0, h * 0.88],
      [w, h * 0.88],
      [w, h],
      [0, h],
    ]),
    edgeOf("Vignette left", script, [
      [0, 0],
      [w * 0.07, 0],
      [w * 0.07, h],
      [0, h],
    ]),
    edgeOf("Vignette right", script, [
      [w * 0.93, 0],
      [w, 0],
      [w, h],
      [w * 0.93, h],
    ]),
  ]
}

export function coloured(
  layers: readonly Inked[],
  script: SceneScript,
  outdoor: boolean,
  w: number,
  h: number,
): readonly Inked[] {
  const sky: Inked = {
    name: outdoor ? "Sky" : "Wall",
    gradient: outdoor ? [script.skyTop, script.skyBottom] : [mix(script.base, script.skyTop, 0.2), script.shadow],
    rings: frameOf(w, h),
  }
  const cutoff = (Math.hypot(w, h) / f.reference) * c.thin
  const page = w * h
  const drawn = layers.flatMap((layer): readonly Inked[] => {
    if (layer.name === "Paper" || layer.name === "Sky" || layer.name === "Ground") return []
    if (layer.weight !== undefined && layer.weight < cutoff) return []
    if (layer.fill === "ink" && detail(layer.name)) return []
    if (layer.fill !== undefined) {
      const color = hue[layer.fill](script)
      return [{ ...layer, color: outdoor ? lift(color, script, areaOf(layer), page) : color }]
    }
    if (layer.weight !== undefined) return [{ ...layer, color: black }]
    return [layer]
  })
  const fills = drawn.filter((layer) => layer.weight === undefined)
  const lines = drawn.filter((layer) => layer.weight !== undefined)
  return [
    sky,
    ...fills,
    ...fogOf(script, outdoor, w, h),
    ...(outdoor ? bokehOf(script, w, h) : []),
    ...(script.name === "gate" ? gateOf(script, w, h) : []),
    ...lines,
    ...(script.name === "rain" ? rainOf(script, w, h) : []),
    ...vignetteOf(script, w, h),
  ]
}
