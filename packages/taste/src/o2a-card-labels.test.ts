import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { styles } from "./variables/index.js"
import { sampleOf } from "./testing/samples.js"
import { formats } from "./variables/index.js"

const { size } = formats[0]!
const names = ["dynamic-view", "auth-flow", "request-path", "cache-pattern", "data-partitioning", "edge-network"]

function drawn(name: string, id: string) {
  const { theme } = styles.find((style) => style.id === id)!
  const tree = block(name, sampleOf(name), { theme, size })
  const { doom: fold } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  return [...fold.nodes.values()].flatMap((node) => {
    const text = doom.propOf(node, "text")
    return text === undefined ? [] : [text]
  })
}

const texts = (name: string, id: string) => drawn(name, id).map(({ chars }) => chars)

describe("O2a blocks in the labelled card style", () => {
  for (const name of names)
    for (const id of ["consulting", "midnight"])
      it(`draws no brackets in ${name} in ${id}`, () => {
        expect(texts(name, id).filter((each) => /[[\]]/u.test(each))).toEqual([])
      })

  it("writes each service as its name, one role line and its kind with its technology, never in capitals", () => {
    const words = texts("request-path", "consulting")
    expect(words).toEqual(expect.arrayContaining(["Orders store", "Reads order data", "Database, Aurora"]))
    expect(words.filter((each) => each.includes("DATABASE"))).toEqual([])
  })

  it("sets edge network link protocols in bold", () => {
    const links = drawn("edge-network", "consulting").filter(({ chars }) => chars === "HTTPS" && chars.length === 5)
    const bold = links.filter(({ spans }) => spans.every(({ bold }) => bold === true))
    expect(bold.length).toBeGreaterThan(0)
  })
})
