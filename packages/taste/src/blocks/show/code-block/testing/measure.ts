import { isText, type Layer } from "../../../../testing/layers.js"

export const codeBlock = {
  "code-block-exhibit-proportion": (layers: readonly Layer[]) => {
    const exhibit = layers.find(({ name }) => name === "Code block")
    return exhibit === undefined ? [] : [exhibit.box.w / exhibit.box.h]
  },
  "code-block-longest-line": (layers: readonly Layer[]) => {
    const code = layers.filter(isText).filter(({ name }) => /^Code line \d+ text$/u.test(name))
    return code.length === 0 ? [] : [Math.max(...code.map(({ chars }) => [...chars].length))]
  },
}
