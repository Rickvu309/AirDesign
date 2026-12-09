import { isText, type Layer } from "../../../../testing/layers.js"

const nameInkEm = new Map([
  ["Geist", 742 / 1000],
  ["Inter", 1534 / 2048],
  ["Source Sans 3", 684 / 1000],
  ["IBM Plex Sans", 722 / 1000],
])
const scale = (slide: { readonly w: number; readonly h: number }) => Math.min(1920 / slide.w, 1080 / slide.h)
const boxOf = (layers: readonly Layer[], name: string) => layers.find((layer) => layer.name === name)?.box

export const landingZone = {
  "landing-zone-element-name-size": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) =>
    layers.filter(isText).flatMap(({ name, fontSize, fontFamily, lines }) => {
      const ratio = fontFamily === undefined ? undefined : nameInkEm.get(fontFamily)
      return name === "Account: Network title" && lines === 1 && ratio !== undefined
        ? [fontSize * ratio * scale(slide)]
        : []
    }),
  "landing-zone-part-gap": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const first = boxOf(layers, "Group: Security")
    const next = boxOf(layers, "Group: Infrastructure")
    return first === undefined || next === undefined ? [] : [(next.x - first.x - first.w) * scale(slide)]
  },
  "landing-zone-zone-inset": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const group = boxOf(layers, "Group: Security")
    const account = boxOf(layers, "Account: Log Archive")
    return group === undefined || account === undefined ? [] : [(account.x - group.x) * scale(slide)]
  },
}
