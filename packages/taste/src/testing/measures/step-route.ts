import { isText, type Layer } from "../layers.js"

const capitalC = new Map([
  ["Source Sans 3", 676 / 1000],
  ["IBM Plex Sans", 722 / 1000],
  ["Inter", 1534 / 2048],
  ["Geist", 742 / 1000],
])

export const nameInk = (layers: readonly Layer[], name: string, slide: { readonly h: number }) => {
  const text = layers.find(
    (layer) =>
      (layer.name === `${name} words` || layer.name === `${name} label` || layer.name === name) && isText(layer),
  )
  const named = text?.chars?.split("\n").includes(name) === true
  if (text?.fontFamily === undefined || text.fontSize === undefined || !named || !name.startsWith("C")) return []
  const height = capitalC.get(text.fontFamily)
  return height === undefined ? [] : [(text.fontSize * height * 1080) / slide.h]
}

export const clearGap = (layers: readonly Layer[], from: string, to: string) => {
  const a = layers.find(({ name }) => name === from)
  const b = layers.find(({ name }) => name === to)
  return a === undefined || b === undefined ? [] : [b.box.x - (a.box.x + a.box.w)]
}
