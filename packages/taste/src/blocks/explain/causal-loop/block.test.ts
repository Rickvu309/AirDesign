import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const options = { theme, size }
const loops = [{ name: "Referrals", path: "Customers → Referrals" }]
const links = [
  { from: "Customers", to: "Referrals", sign: "+" },
  { from: "Referrals", to: "Customers", sign: "+" },
]

it("draws signed curves, an unboxed shared variable and separate loop marks", () => {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("causal-loop", {}, options)] }] })
  const nodes = [...grown.doom.nodes.values()]
  const named = (name: string) => nodes.find((node) => doom.propOf(node, "name") === name)
  expect(doom.propOf(named("Feedback topic"), "text")?.chars).toContain("service backlog")
  expect(nodes.filter((node) => doom.propOf(node, "text")?.chars === "Service backlog")).toHaveLength(1)
  expect(doom.propOf(named("Service backlog"), "fills") ?? []).toEqual([])
  expect(doom.propOf(named("R1"), "text")?.chars).toBe("R1")
  expect(doom.propOf(named("Loop name: R1"), "text")?.chars).toBe("Call spiral")
  expect(doom.propOf(named("Loop name: B1"), "text")?.chars).toContain("Target")
  expect(doom.propOf(named("Feedback key"), "text")?.chars).toContain("R reinforcing loop")
  expect(doom.propOf(named("Feedback key"), "text")?.chars).toContain("B balancing loop")
  const delayed = named("Staffing pressure → Staffed hours")
  expect(doom.propOf(delayed, "geometry")).toMatchObject({ kind: "line", route: "curve" })
  expect(doom.propOf(delayed, "text")?.chars).toContain("+ delay")
})

it("closes a two-variable loop and refuses an unknown sign or missing feedback link", () => {
  const props = { loops, links }
  expect(() => block("causal-loop", props, options)).not.toThrow()
  expect(() => block("causal-loop", { ...props, links: [{ ...links[0], sign: "?" }, links[1]] }, options)).toThrow(
    /links.*sign/,
  )
  expect(() => block("causal-loop", { ...props, links: links.slice(0, 1) }, options)).toThrow(/links.*close/)
})
