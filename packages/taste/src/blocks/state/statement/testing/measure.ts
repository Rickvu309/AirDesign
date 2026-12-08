import { isText, type Layer } from "../../../../testing/layers.js"

const sentence = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => name === "Statement")

export const statement = {
  "statement-type-size": (layers: readonly Layer[]) => sentence(layers).map(({ fontSize }) => fontSize),
  "statement-words": (layers: readonly Layer[]) =>
    sentence(layers).map(({ chars }) => chars.split(/\s+/).filter((word) => word !== "").length),
  "statement-lines": (layers: readonly Layer[]) => sentence(layers).map(({ lines }) => lines),
}
