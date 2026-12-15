import * as doom from "@airdesign/doom"
import { block, formats, refitBlocks, startRules, styles, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { faceWrites, shownFace } from "./face-writes"

const { theme } = styles[0]!
const { size } = formats[0]!
const measure = doom.measureWith({})
const room = { w: 1200, h: 700 }

function opened(name: string, props: Record<string, unknown>) {
  const tree = block(name, props, { theme, size, room })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const root = [...grown.doom.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === name)!
  return { view: grown.doom, root }
}

function chars(fold: doom.Doom) {
  return [...fold.nodes.values()].flatMap((node) => doom.propOf(node, "text")?.chars ?? [])
}

it("writes initials onto a team with no photo, and hides the choice on an organisation", () => {
  const { view, root } = opened("team-grid", {})
  expect(shownFace(view, root.id)).toBe("bust")
  let minted = 0
  const made = faceWrites(view, () => doom.nodeId(`face:${String(++minted)}`), root.id, "initials")
  expect(made).not.toBeNull()
  const landed = doom.land(view, made!.writes, {
    author: { kind: "person", id: "quan" },
    once: "face",
    measure,
    starts: startRules,
    variables: variablesOf,
    refit: refitBlocks,
  })
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  expect(chars(landed.after)).toContain("RW")
  expect(shownFace(landed.after, root.id)).toBe("initials")

  const organisation = opened("profile", { subject: "Northwind", subjectKind: "organisation" })
  expect(shownFace(organisation.view, organisation.root.id)).toBeUndefined()
  expect(faceWrites(organisation.view, () => doom.nodeId("org"), organisation.root.id, "initials")).toBeNull()
})
