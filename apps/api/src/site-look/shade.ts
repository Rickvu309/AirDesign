type Rgb = readonly [number, number, number]

const named: Readonly<Record<string, Rgb>> = {
  white: [255, 255, 255],
  black: [0, 0, 0],
  red: [255, 0, 0],
  navy: [0, 0, 128],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
}

const byte = (value: number) => Math.min(255, Math.max(0, Math.round(value)))
const hexOf = (rgb: Rgb) => `#${rgb.map((value) => byte(value).toString(16).padStart(2, "0")).join("")}`

const gamma = (value: number) => 255 * (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055)

function fromOklab(light: number, a: number, b: number): Rgb {
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    gamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}

function fromLab(light: number, a: number, b: number): Rgb {
  const y = (light + 16) / 116
  const open = (value: number) => (value ** 3 > 216 / 24389 ? value ** 3 : (116 * value - 16) / (24389 / 27))
  const x = 0.3457 / 0.3585
  const z = (1 - 0.3457 - 0.3585) / 0.3585
  const [X, Y, Z] = [open(y + a / 500) * x, light > 8 ? y ** 3 : light / (24389 / 27), open(y - b / 200) * z]
  return [
    gamma(3.1341359 * X - 1.6173863 * Y - 0.4906619 * Z),
    gamma(-0.978795 * X + 1.9162543 * Y + 0.0334427 * Z),
    gamma(0.0719554 * X - 0.2289768 * Y + 1.4053861 * Z),
  ]
}

function fromHsl(hue: number, saturation: number, light: number): Rgb {
  const at = (step: number) => {
    const turn = (step + hue / 30) % 12
    return 255 * (light - saturation * Math.min(light, 1 - light) * Math.max(-1, Math.min(turn - 3, 9 - turn, 1)))
  }
  return [at(0), at(8), at(4)]
}

const partOf = (text: string | undefined, whole: number) =>
  text === undefined || text === "none"
    ? 0
    : text.endsWith("%")
      ? (Number.parseFloat(text) / 100) * whole
      : Number.parseFloat(text)

function angleOf(text = "0"): number {
  const units = [
    ["turn", 360],
    ["grad", 0.9],
    ["rad", 180 / Math.PI],
  ] as const
  const [, whole] = units.find(([unit]) => text.endsWith(unit)) ?? ["deg", 1]
  return ((((Number.parseFloat(text) || 0) * whole) % 360) + 360) % 360
}

const turned = (chroma: number, hue: number): readonly [number, number] => [
  chroma * Math.cos((hue * Math.PI) / 180),
  chroma * Math.sin((hue * Math.PI) / 180),
]

function drawn(kind: string, parts: readonly string[]): Rgb | undefined {
  const [first, second, third] = parts
  if (kind.startsWith("rgb")) return [partOf(first, 255), partOf(second, 255), partOf(third, 255)]
  if (kind.startsWith("hsl")) return fromHsl(angleOf(first), partOf(second, 100) / 100, partOf(third, 100) / 100)
  if (kind === "oklab") return fromOklab(partOf(first, 1), partOf(second, 0.4), partOf(third, 0.4))
  if (kind === "oklch") return fromOklab(partOf(first, 1), ...turned(partOf(second, 0.4), angleOf(third)))
  if (kind === "lab") return fromLab(partOf(first, 100), partOf(second, 125), partOf(third, 125))
  if (kind === "lch") return fromLab(partOf(first, 100), ...turned(partOf(second, 150), angleOf(third)))
  return undefined
}

function sumOf(text: string): string | undefined {
  const parts = text.match(/[\d.]+%?|[-+*/()]/g) ?? []
  const isPlain = /^[\d.%\s+*/()-]+$/.test(text)
  const isShare = parts.some((part) => part.endsWith("%"))
  let at = 0
  const one = (): number => {
    const part = parts[at] ?? ""
    at += 1
    if (part === "-") return -one()
    if (part !== "(") return Number.parseFloat(part)
    const inner = sum()
    at += 1
    return inner
  }
  const product = (): number => {
    let value = one()
    for (; parts[at] === "*" || parts[at] === "/";) value = parts[at++] === "*" ? value * one() : value / one()
    return value
  }
  const sum = (): number => {
    let value = product()
    for (; parts[at] === "+" || parts[at] === "-";) value = parts[at++] === "+" ? value + product() : value - product()
    return value
  }
  const value = isPlain && parts.length <= 60 ? sum() : Number.NaN
  return Number.isFinite(value) && at >= parts.length ? `${String(value)}${isShare ? "%" : ""}` : undefined
}

const worked = (text: string) =>
  text.replace(/calc(\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))/g, (whole, inside: string) => sumOf(inside) ?? whole)

export function shadeOf(text: string): { readonly color: string; readonly alpha: number } | undefined {
  const value = worked(text.trim().toLowerCase())
  const plain = named[value]
  if (plain !== undefined) return { color: hexOf(plain), alpha: 1 }
  const [, digits] = /^#([0-9a-f]{3,8})$/.exec(value) ?? []
  if (digits !== undefined && [3, 4, 6, 8].includes(digits.length)) {
    const full = digits.length < 6 ? [...digits].map((digit) => digit + digit).join("") : digits
    return { color: `#${full.slice(0, 6)}`, alpha: full.length === 8 ? Number.parseInt(full.slice(6), 16) / 255 : 1 }
  }
  const [, kind = "", inside = ""] = /^(rgba?|hsla?|oklch|oklab|lab|lch)\(([^()]*)\)$/.exec(value) ?? []
  const parts = inside.split(/[\s,/]+/).filter((part) => part !== "")
  const rgb = parts.length < 3 ? undefined : drawn(kind, parts)
  if (rgb === undefined || rgb.some((one) => !Number.isFinite(one))) return undefined
  return { color: hexOf(rgb), alpha: parts[3] === undefined ? 1 : partOf(parts[3], 1) }
}
