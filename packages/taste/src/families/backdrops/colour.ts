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
  rainStep: 22,
  rainLean: 0.045,
  fog: 0.36,
  edge: 0.14,
  glow: 0.55,
  lit: 0.28,
  shade: 0.48,
  far: 0.45,
  deep: 0.62,
  half: 0.5,
  archHalf: 0.16,
  archThick: 0.22,
  archCrown: 0.28,
  archFoot: 0.7,
  liftCap: 0.7,
  liftNear: 0.32,
  liftSkip: 0.06,
  a0: 0.16,
  a1: 0.18,
  a2: 0.05,
  b0: 0.36,
  b1: 0.12,
  b2: 0.09,
  d0: 0.58,
  d1: 0.2,
  d2: 0.06,
  e0: 0.78,
  e1: 0.1,
  e2: 0.11,
  f0: 0.24,
  f1: 0.36,
  f2: 0.07,
  g0: 0.5,
  g1: 0.3,
  g2: 0.12,
  h0: 0.7,
  h1: 0.38,
  h2: 0.08,
  i0: 0.88,
  i1: 0.26,
  i2: 0.045,
  j0: 0.22,
  j1: 0.52,
  j2: 0.07,
  k0: 0.4,
  k1: 0.6,
  k2: 0.09,
  m0: 0.62,
  m1: 0.48,
  m2: 0.06,
  n0: 0.78,
  n1: 0.66,
  n2: 0.08,
  skyStrong: 0.2,
  skySoft: 0.5,
  discStrong: 0.9,
  discSoft: 0.7,
  orbEven: 0.45,
  orbOdd: 0.88,
  orbSoft: 0.1,
  bloomBase: 4,
  bloomSpan: 24,
  bloomSoft: 8,
  fogOut: 0.34,
  fogIn: 0.26,
  fogHigh: 0.56,
  fogMid: 0.5,
  fogTint: 0.25,
  fogMixOut: 0.2,
  fogMixIn: 0.4,
  coreOut: 0.28,
  coreIn: 0.12,
  fogBlur: 34,
  coreBlur: 18,
  coreScale: 0.55,
  edgeBlur: 36,
  shortRain: 0.12,
  stepRain: 5,
  modRain: 7,
  divRain: 24,
  shortNear: 0.28,
  stepNear: 3,
  modNear: 5,
  divNear: 16,
  shiftRain: 19,
  shiftNear: 29,
  wrap: 97,
  minRain: 0.4,
  scaleRain: 0.22,
  fadeRain: 0.5,
  nearMul: 2.4,
  minNear: 0.9,
  scaleNear: 0.55,
  fadeNear: 0.35,
  gateFade: 0.9,
  gateAcross: 0.92,
  gateDown: 0.96,
  gateBlur: 16,
  topBand: 0.12,
  bottomBand: 0.88,
  sideBand: 0.07,
  sideFar: 0.93,
  skyMix: 0.2,
  radix: 16,
  cut: 3,
})

const black = "#".concat("000000")
const veil = "opacity" as const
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
const channel = (hex: string, at: number) => Number.parseInt(hex.slice(1 + at * 2, c.cut + at * 2), c.radix)
const mix = (from: string, to: string, t: number) => {
  const byte = (at: number) => Math.round(channel(from, at) + (channel(to, at) - channel(from, at)) * t)
  const text = (value: number) => value.toString(c.radix).padStart(2, "0")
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

function arch(across: number, down: number) {
  const cx = across * c.half
  const half = Math.min(across, down) * c.archHalf
  const thick = half * c.archThick
  const crown = down * c.archCrown
  const foot = down * c.archFoot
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
  const t = Math.max(0, Math.min(c.liftCap, ((c.liftNear - share) / c.liftNear) * c.liftCap))
  return t < c.liftSkip ? color : mix(color, script.skyTop, t)
}

const spots = [
  [c.a0, c.a1, c.a2],
  [c.b0, c.b1, c.b2],
  [c.d0, c.d1, c.d2],
  [c.e0, c.e1, c.e2],
  [c.f0, c.f1, c.f2],
  [c.g0, c.g1, c.g2],
  [c.h0, c.h1, c.h2],
  [c.i0, c.i1, c.i2],
] as const

const lowSpots = [
  [c.j0, c.j1, c.j2],
  [c.k0, c.k1, c.k2],
  [c.m0, c.m1, c.m2],
  [c.n0, c.n1, c.n2],
] as const

function bokehOf(script: SceneScript, across: number, down: number): readonly Inked[] {
  const strong = script.name === "dusk" || script.name === "fire"
  const sky = mix(script.rim, script.skyTop, strong ? c.skyStrong : c.skySoft)
  const placed = strong ? [...spots, ...lowSpots] : spots.filter((_, at) => at % 2 === 0)
  return placed.map(([x, y, share], at) => {
    const r = Math.min(across, down) * share * (strong ? c.discStrong : c.discSoft)
    const cx = Math.min(across - r - 2, Math.max(r + 2, across * x))
    const cy = Math.min(down - r - 2, Math.max(r + 2, down * y))
    return {
      name: `Bokeh ${String(at + 1)}`,
      color: at % 2 === 0 ? sky : script.rim,
      fill: "paper" as const,
      [veil]: strong ? (at % 2 === 0 ? c.orbEven : c.orbOdd) : c.orbSoft,
      blur: strong ? c.bloomBase + share * c.bloomSpan : c.bloomSoft,
      rings: [],
      paths: [disc(cx, cy, r)],
    }
  })
}

function fogOf(script: SceneScript, outdoor: boolean, across: number, down: number): readonly Inked[] {
  const r = Math.min(across, down) * (outdoor ? c.fogOut : c.fogIn)
  const cy = down * (outdoor ? c.fogHigh : c.fogMid)
  const glow = mix(script.rim, script.skyTop, c.fogTint)
  return [
    {
      name: "Fog",
      color: mix(script.skyTop, script.base, outdoor ? c.fogMixOut : c.fogMixIn),
      fill: "paper",
      [veil]: c.fog,
      blur: c.fogBlur,
      rings: [],
      paths: [disc(across * c.half, cy, r)],
    },
    {
      name: "Fog core",
      color: glow,
      fill: "paper",
      [veil]: outdoor ? c.coreOut : c.coreIn,
      blur: c.coreBlur,
      rings: [],
      paths: [disc(across * c.half, cy, r * c.coreScale)],
    },
  ]
}

function edgeOf(name: string, script: SceneScript, points: Ring["points"]): Inked {
  return {
    name,
    color: script.shadow,
    fill: "shade",
    [veil]: c.edge,
    blur: c.edgeBlur,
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
  across: number,
  down: number,
  name: string,
  step: number,
  stroke: number,
  fade: number,
) {
  const pad = Math.max(2, stroke)
  const columns = Math.ceil(across / step)
  return {
    name,
    color: script.rim,
    [veil]: fade,
    weight: stroke,
    rings: [],
    paths: [
      Array.from({ length: columns }, (_, at) => {
        const length =
          down *
          (name === "Rain"
            ? c.shortRain + ((at * c.stepRain) % c.modRain) / c.divRain
            : c.shortNear + ((at * c.stepNear) % c.modNear) / c.divNear)
        const y =
          pad + (((at * (name === "Rain" ? c.shiftRain : c.shiftNear)) % c.wrap) / c.wrap) * (down - length - pad * 2)
        const x = pad + at * step + ((at * c.stepNear) % c.modRain)
        return inside(x, y, x - length * c.rainLean, y + length, pad, pad, across - pad, down - pad)
      }).join(""),
    ],
  }
}

function rainOf(script: SceneScript, across: number, down: number): readonly Inked[] {
  const scale = Math.hypot(across, down) / f.reference
  return [
    streaks(script, across, down, "Rain", c.rainStep, Math.max(c.minRain, scale * c.scaleRain), c.fadeRain),
    streaks(
      script,
      across,
      down,
      "Rain near",
      c.rainStep * c.nearMul,
      Math.max(c.minNear, scale * c.scaleNear),
      c.fadeNear,
    ),
  ]
}

function gateOf(script: SceneScript, across: number, down: number): readonly Inked[] {
  return [
    {
      name: "Gate glow",
      color: script.accent,
      fill: "paper",
      [veil]: c.glow,
      blur: c.gateBlur,
      glow: script.accent,
      rings: [],
      paths: [arch(across, down)],
    },
    {
      name: "Gate",
      color: script.rim,
      fill: "paper",
      [veil]: c.gateFade,
      rings: [],
      paths: [arch(across * c.gateAcross, down * c.gateDown)],
    },
  ]
}

function vignetteOf(script: SceneScript, across: number, down: number): readonly Inked[] {
  return [
    edgeOf("Vignette top", script, [
      [0, 0],
      [across, 0],
      [across, down * c.topBand],
      [0, down * c.topBand],
    ]),
    edgeOf("Vignette bottom", script, [
      [0, down * c.bottomBand],
      [across, down * c.bottomBand],
      [across, down],
      [0, down],
    ]),
    edgeOf("Vignette left", script, [
      [0, 0],
      [across * c.sideBand, 0],
      [across * c.sideBand, down],
      [0, down],
    ]),
    edgeOf("Vignette right", script, [
      [across * c.sideFar, 0],
      [across, 0],
      [across, down],
      [across * c.sideFar, down],
    ]),
  ]
}

export function coloured(
  layers: readonly Inked[],
  script: SceneScript,
  outdoor: boolean,
  across: number,
  down: number,
): readonly Inked[] {
  const sky: Inked = {
    name: outdoor ? "Sky" : "Wall",
    gradient: outdoor ? [script.skyTop, script.skyBottom] : [mix(script.base, script.skyTop, c.skyMix), script.shadow],
    rings: frameOf(across, down),
  }
  const cutoff = (Math.hypot(across, down) / f.reference) * c.thin
  const page = across * down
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
    ...fogOf(script, outdoor, across, down),
    ...(outdoor ? bokehOf(script, across, down) : []),
    ...(script.name === "gate" ? gateOf(script, across, down) : []),
    ...lines,
    ...(script.name === "rain" ? rainOf(script, across, down) : []),
    ...vignetteOf(script, across, down),
  ]
}
