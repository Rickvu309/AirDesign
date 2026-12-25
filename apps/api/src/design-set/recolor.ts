type Hsl = readonly [hue: number, saturation: number, light: number]

const hexColor = /#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi
const grey = 0.25
const deep = 0.25

function hslOf(hex: string): Hsl {
  const long = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&").slice(1) : hex.slice(1)
  const [red, green, blue] = [0, 2, 4].map((at) => Number.parseInt(long.slice(at, at + 2), 16) / 255) as [
    number,
    number,
    number,
  ]
  const most = Math.max(red, green, blue)
  const spread = most - Math.min(red, green, blue)
  const light = most - spread / 2
  if (spread === 0) return [0, 0, light]
  const turn =
    most === red ? (green - blue) / spread : most === green ? (blue - red) / spread + 2 : (red - green) / spread + 4
  return [(turn * 60 + 360) % 360, spread / (1 - Math.abs(2 * light - 1)), light]
}

function hexOf([hue, saturation, light]: Hsl): string {
  const reach = saturation * Math.min(light, 1 - light)
  const channel = (offset: number) => {
    const at = (offset + hue / 30) % 12
    const value = light - reach * Math.max(-1, Math.min(at - 3, 9 - at, 1))
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0")
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

export function withAccent(
  svg: string,
  accent: string,
  { from, to, base }: { readonly from: number; readonly to: number; readonly base: string },
): string {
  const [hue, saturation, light] = hslOf(accent)
  const [, baseSaturation, baseLight] = hslOf(base)
  return svg.replace(hexColor, (hex) => {
    const [had, rich, shade] = hslOf(hex)
    if (had < from || had > to || rich < grey || shade < deep) return hex
    const moved = shade <= baseLight ? (shade * light) / baseLight : 1 - ((1 - shade) * (1 - light)) / (1 - baseLight)
    return hexOf([hue, Math.min(1, (rich * saturation) / baseSaturation), moved])
  })
}
