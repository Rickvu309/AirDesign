import { isText, type Layer } from "../../../../testing/layers.js"

const callouts = (layers: readonly Layer[]) => layers.filter(({ name }) => /^Callout [0-9]+$/.test(name))

export const screenshot = {
  "screenshot-width-share": (layers: readonly Layer[], slide: { readonly w: number }) =>
    layers.filter(({ name }) => name === "Device").map(({ box }) => (box.w / slide.w) * 100),
  "screenshot-callouts": (layers: readonly Layer[]) => [callouts(layers).length],
  "screenshot-callout-size": (layers: readonly Layer[]) =>
    layers.filter(isText).flatMap(({ name, fontSize }) => (/^Callout [0-9]+ tag$/.test(name) ? [fontSize] : [])),
}
