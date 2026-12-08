import { isText, type Layer } from "../../../../testing/layers.js"

const frameOf = (layers: readonly Layer[]) => layers.find(({ name }) => name === "Frame")

export const video = {
  "video-aspect": (layers: readonly Layer[]) => {
    const frame = frameOf(layers)
    return frame === undefined ? [] : [frame.box.w / frame.box.h]
  },
  "video-width-share": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const frame = frameOf(layers)
    return frame === undefined ? [] : [(frame.box.w / slide.w) * 100]
  },
  "video-caption-size": (layers: readonly Layer[]) =>
    layers.filter(isText).flatMap((layer) => (layer.name === "Caption" ? [layer.fontSize] : [])),
  "video-play-share": (layers: readonly Layer[]) => {
    const frame = frameOf(layers)
    const play = layers.find(({ name }) => name === "Frame play")
    return frame === undefined || play === undefined ? [] : [(play.box.h / frame.box.h) * 100]
  },
}
