import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import {
  blocks,
  guide,
  placementRules,
  rebuildOf,
  refitBlocks,
  roomOfLayer,
  startRules,
  variablesOf,
} from "../../index.js"
import { layersOf, measure, placed, rootOf, textOf } from "../../testing/hand-edits.js"
import { bustLook } from "./bust.js"

const people = ["team-grid", "profile", "persona", "contact"] as const
const calm = [
  "awe",
  "bigsmile",
  "blank",
  "calm",
  "cheeky",
  "cute",
  "driven",
  "explaining",
  "serious",
  "smile",
  "smile-big",
  "smile-teeth",
  "smile-teeth-gap",
  "solemn",
]
const shirts = ["{color.series.2}", "{color.series.3}", "{color.series.4}", "{color.series.5}", "{color.text.muted}"]
const photo = "e".repeat(64)

const namesOf = (fold: doom.Doom) => layersOf(fold).map((node) => doom.propOf(node, "name") ?? "")
const charsOf = (fold: doom.Doom) => layersOf(fold).flatMap((node) => textOf(node) ?? [])

function faceOf(name: string) {
  return blocks().find((block) => block.name === name)!.props.face
}

describe("a person with no photo", () => {
  it.each(people)("offers %s the same face choice, a bust unless initials are chosen", (name) => {
    const face = faceOf(name)
    expect(face?.type).toBe("bust, initials")
    expect(face?.default).toBe("bust")
    expect(guide(`kit/${name}`)?.markdown).toContain('Set face to "initials"')
  })

  it("draws a bust from the name, and initials when face is initials", () => {
    const bust = placed("team-grid", {})
    expect(namesOf(bust).some((name) => name.startsWith("Person: Reid Wiseman photo ") && name.endsWith(" Body"))).toBe(
      true,
    )
    const letters = placed("team-grid", { face: "initials" })
    expect(charsOf(letters)).toContain("RW")
    expect(namesOf(letters).some((name) => name.includes(" Body"))).toBe(false)
    const photoNode = layersOf(placed("team-grid", { face: "initials", people: crewWithPhoto() })).find(
      (node) => doom.propOf(node, "name") === "Person: Reid Wiseman photo",
    )
    expect(doom.propOf(photoNode, "fills")?.[0]).toMatchObject({ kind: "image", asset: photo })
  })

  it("keeps a profile photo, an organisation name, and a contact photo", () => {
    expect(namesOf(placed("profile", {})).some((name) => name.startsWith("Picture ") && name.endsWith(" Body"))).toBe(
      true,
    )
    expect(charsOf(placed("profile", { face: "initials" }))).toContain("CK")
    const organisation = placed("profile", { subject: "Northwind", subjectKind: "organisation", face: "initials" })
    expect(charsOf(organisation)).toContain("Northwind")
    expect(namesOf(organisation).some((name) => name.endsWith(" Body"))).toBe(false)
    expect(
      doom.propOf(
        layersOf(placed("profile", { face: "initials", picture: photo })).find(
          (node) => doom.propOf(node, "name") === "Picture",
        ),
        "fills",
      )?.[0],
    ).toMatchObject({ kind: "image", asset: photo })
    expect(charsOf(placed("contact", { face: "initials" }))).toContain("MC")
    expect(charsOf(placed("persona", { face: "initials" }))).toContain("MO")
    expect(namesOf(placed("persona", {})).some((name) => name.startsWith("Portrait ") && name.endsWith(" Body"))).toBe(
      true,
    )
  })

  it("keeps initials when a saved team has no face", () => {
    const start = placed("team-grid", { face: "initials" })
    const root = rootOf(start)
    const origin = doom.propOf(root, "origin")!
    const props = Object.fromEntries(Object.entries(origin.props).filter(([key]) => key !== "face"))
    const { theme, size } = doom.deckOf(start)
    const { base, next } = rebuildOf({ ...origin, props }, {}, { theme, size, room: roomOfLayer(root) })
    let minted = 0
    const compiled = doom.intentWrites(start, [{ op: "rebuild", target: root.id, base, next }], {
      mint: () => doom.nodeId(`saved:${String(++minted)}`),
      placement: placementRules,
      starts: startRules,
      measure,
    })
    if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
    const made = doom.land(start, compiled.writes, {
      author: { kind: "person", id: "quan" },
      once: "face-saved",
      measure,
      starts: startRules,
      variables: variablesOf,
      refit: refitBlocks,
    })
    if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
    expect(charsOf(made.after)).toContain("RW")
    expect(namesOf(made.after).some((name) => name.endsWith(" Body"))).toBe(false)
  })

  it("puts the bust back when the initials choice is undone", () => {
    const start = placed("team-grid", {})
    const before = namesOf(start)
    const root = rootOf(start)
    const { theme, size } = doom.deckOf(start)
    const { base, next } = rebuildOf(
      doom.propOf(root, "origin")!,
      { face: "initials" },
      {
        theme,
        size,
        room: roomOfLayer(root),
      },
    )
    let minted = 0
    const compiled = doom.intentWrites(start, [{ op: "rebuild", target: root.id, base, next }], {
      mint: () => doom.nodeId(`face:${String(++minted)}`),
      placement: placementRules,
      starts: startRules,
      measure,
    })
    if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
    const made = doom.land(start, compiled.writes, {
      author: { kind: "person", id: "quan" },
      once: "face-initials",
      measure,
      starts: startRules,
      variables: variablesOf,
      refit: refitBlocks,
    })
    if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
    expect(charsOf(made.after)).toContain("RW")
    const back = doom.undo(
      made.after,
      { before: start, step: { ...made.edit, rev: made.after.rev } },
      {
        author: { kind: "person", id: "quan" },
        once: "face-undo",
        measure,
        owned: new Set([made.after.rev]),
        variables: variablesOf,
      },
    )
    if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
    expect(namesOf(back.after)).toEqual(before)
  })
})

describe("the bust", () => {
  it("is fixed from the name: a calm face, a theme shirt, and the slide's text colour", () => {
    const one = bustLook("Reid Wiseman", false)
    expect(bustLook("Reid Wiseman", false)).toEqual(one)
    expect(calm).toContain(one.face)
    expect(shirts).toContain(one.clothes)
    expect(one.ink).toBe("{color.text.default}")
    expect(one.hair).not.toBe("bear")
    const dark = bustLook("Reid Wiseman", true)
    expect(["blonde", "gray", "auburn", "{color.text.muted}"]).toContain(dark.hairInk)
    expect(["black", "brown"]).not.toContain(dark.hairInk)
  })
})

function crewWithPhoto() {
  return [
    { name: "Reid Wiseman", role: "Commander", picture: photo },
    { name: "Victor Glover", role: "Pilot" },
  ]
}
