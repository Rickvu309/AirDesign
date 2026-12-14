import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { sampleOf } from "./testing/samples.js"
import { formats, styles } from "./variables/index.js"

const house = styles.find(({ id }) => id === "house")!.theme
const wide = formats.find(({ name }) => name === "wide")!.size

const layers = (node: doom.TreeNode): readonly doom.TreeNode[] => [node, ...(node.children ?? []).flatMap(layers)]
const drawn = (name: string) => layers(block(name, sampleOf(name), { theme: house, size: wide }))
const named = (all: readonly doom.TreeNode[], name: string) => all.find((node) => node.name === name)!
const propsOf = (node: doom.TreeNode) => node.props as Record<string, any>

describe("rows and flows polish", () => {
  it("keeps a tab 52 high and flush left on its field when a person's arrow enters the first column", () => {
    const tab = propsOf(named(drawn("container-view"), "Trailwatch tab"))
    expect(tab.box.x).toBe(0)
    expect(tab.box.h).toBe(52)
    expect(tab.text.resize).toBe("fixed")
  })

  it("inks only the participants of the lit token exchange", () => {
    const all = drawn("auth-flow")
    const fill = (name: string) => propsOf(named(all, name)).fills[0].color.var
    expect([fill("Cognito"), fill("Web shop"), fill("Orders API")]).toEqual(["text", "text", "background"])
  })

  it("draws the event bus as a tile the delivered arrow leaves from", () => {
    const all = drawn("microservices-map")
    expect(propsOf(named(all, "Event bus")).fills[0].color.var).toBe("text")
  })
})
