import * as doom from "@airdesign/doom"

export type Ink = { readonly color: doom.Color; readonly alpha: number }

const names = new Map(
  "aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32"
    .split(" ")
    .flatMap((name, i, words) => (i % 2 === 0 ? [[name, words[i + 1]!] as const] : [])),
)

const number = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i

export function lengthOf(raw: string | undefined, whole: number, otherwise: number): number | undefined {
  if (raw === undefined) return otherwise
  const text = raw.trim()
  const [found] = number.exec(text) ?? []
  if (found === undefined) return undefined
  const unit = text.slice(found.length)
  return unit === "%" ? (Number(found) / 100) * whole : unit === "" || unit === "px" ? Number(found) : undefined
}

export function fractionOf(raw: string | undefined): number | undefined {
  const value = lengthOf(raw, 1, 1)
  return value === undefined ? undefined : Math.min(1, Math.max(0, value))
}

export function numbersOf(raw: string | undefined): readonly number[] {
  return (raw ?? "").match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.map(Number) ?? []
}

export function hexOf(parts: readonly number[]): doom.Hex {
  const pair = (part: number) => Math.round(Math.min(255, Math.max(0, part)))
  return `#${parts.map((part) => pair(part).toString(16).padStart(2, "0")).join("")}`
}

export function inkOf(raw: string): Ink | undefined {
  const value = raw.trim()
  const theme = doom.namedColor(value)
  if (theme !== undefined) return { color: theme, alpha: 1 }
  const name = value.toLowerCase()
  if (name === "none" || name === "transparent") return { color: hexOf([0, 0, 0]), alpha: 0 }
  const known = names.get(name)
  if (known !== undefined) return { color: `#${known}`, alpha: 1 }
  const digits = /^#((?:[\da-f]{3,4}){1,2})$/.exec(name)?.[1]
  if (digits !== undefined) {
    const long = digits.length < 6 ? digits.replace(/./g, "$&$&") : digits
    return {
      color: `#${long.slice(0, 6)}`,
      alpha: long.length < 8 ? 1 : Number.parseInt(long.slice(6), 16) / 255,
    }
  }
  const parts = /^rgba?\(([^)]+)\)$/
    .exec(name)?.[1]
    ?.split(/[\s,/]+/)
    .filter((part) => part !== "")
  if (parts === undefined || parts.length < 3 || parts.length > 4) return undefined
  const channels = parts.slice(0, 3).map((part) => lengthOf(part, 255, 0))
  const alpha = fractionOf(parts[3])
  if (alpha === undefined || !channels.every((part) => part !== undefined)) return undefined
  return { color: hexOf(channels), alpha }
}

export const covers = (raw: string | undefined): boolean => /\sslice$/.test((raw ?? "").trim())

const spans = { Min: 0, Mid: 0.5, Max: 1 } as const

export function fittedView(
  raw: string | undefined,
  { x, y, w, h }: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  box: { readonly w: number; readonly h: number },
): doom.Matrix {
  const [across, down] = [box.w / w, box.h / h]
  const text = (raw ?? "").trim()
  if (text === "none") return [across, 0, 0, down, -x * across, -y * down]
  const [, left = "Mid", top = "Mid", cover] = /^x(Min|Mid|Max)Y(Min|Mid|Max)(?:\s+(?:meet|(slice)))?$/.exec(text) ?? []
  const scale = cover === undefined ? Math.min(across, down) : Math.max(across, down)
  const start = (room: number, size: number, side: string) => (room - size * scale) * spans[side as keyof typeof spans]
  return [scale, 0, 0, scale, start(box.w, w, left) - x * scale, start(box.h, h, top) - y * scale]
}

const radians = (degrees: number) => (degrees * Math.PI) / 180

const steps: Readonly<
  Record<string, readonly [least: number, most: number, of: (v: readonly number[]) => doom.Matrix]>
> = {
  matrix: [6, 6, (v) => v as unknown as doom.Matrix],
  translate: [1, 2, ([x, y = 0]) => [1, 0, 0, 1, x!, y]],
  scale: [1, 2, ([x, y = x!]) => [x!, 0, 0, y, 0, 0]],
  rotate: [
    1,
    3,
    ([turn, x = 0, y = 0]) => {
      const [cos, sin] = [Math.cos(radians(turn!)), Math.sin(radians(turn!))]
      return [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y]
    },
  ],
  skewX: [1, 1, ([turn]) => [1, 0, Math.tan(radians(turn!)), 1, 0, 0]],
  skewY: [1, 1, ([turn]) => [1, Math.tan(radians(turn!)), 0, 1, 0, 0]],
}

export function transformOf(raw: string | undefined): doom.Matrix | undefined {
  let matrix = doom.identityMatrix
  let known = true
  const rest = (raw ?? "none").replace(/\b(\w+)\s*\(([^()]*)\)/g, (_, name: string, given: string) => {
    const step = Object.hasOwn(steps, name) ? steps[name] : undefined
    const values = given
      .split(/[\s,]+/)
      .filter((part) => part !== "")
      .map((part) => Number(part.replace(/(?:px|deg)$/, "")))
    if (step === undefined || values.length < step[0] || values.length > step[1] || !values.every(Number.isFinite))
      known = false
    else matrix = doom.multiplyMatrix(matrix, step[2](values))
    return ""
  })
  return known && /^(?:[\s,]*|none)$/.test(rest) ? matrix : undefined
}
