import { renderToStaticMarkup } from "react-dom/server"
import { beforeAll, expect, it, vi } from "vitest"
import { specOf } from "@/daydream/families"
import { figures, laysOf } from "@/daydream/figures/registry"
import { looks } from "@/daydream/looks"
import { CardBody } from "@/daydream/slide-card"

beforeAll(() => {
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => null }) })
  return () => vi.unstubAllGlobals()
})

const families = Object.keys(figures) as (keyof typeof figures)[]

it.each(families)("draws %s in every look and layout, with the typed word kept as text", (family) => {
  const word = "<b>Growth</b>"
  for (const look of Object.values(looks))
    for (const lay of laysOf(family))
      for (const say of [0, 1, 2]) {
        const spec = specOf(word, family, `${word} 42`)
        const drawn = renderToStaticMarkup(<CardBody spec={spec} look={look} lay={lay} say={say} hand />)
        expect(drawn).not.toMatch(/NaN|undefined|Infinity|<b>/)
        expect(drawn.length).toBeGreaterThan(100)
      }
})
