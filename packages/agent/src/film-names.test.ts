import type { DeckId } from "@airdesign/catalog"
import { expect, it } from "vitest"

import { firstName } from "./film-names.js"
import type { DeckHost } from "./index.js"
import { openFilm } from "./testing/open-film.js"

const others = (...names: readonly string[]): Pick<DeckHost, "list"> => ({
  list: async () => ({
    ok: true,
    decks: [
      ...names.map((name, index) => ({
        deck: `other${String(index)}` as DeckId,
        name,
        product: "motion" as const,
        rev: 1,
      })),
      { deck: "slides" as DeckId, name: "Latebird deck", product: "deck" as const, rev: 1 },
    ],
  }),
})
const upright = "size: { w: 1080, h: 1920 }"

it.each([
  [["Kettle launch"], 'name: "Latebird launch"', "Latebird launch"],
  [["Latebird launch"], 'name: "Latebird launch"', "Latebird launch (2)"],
  [["latebird launch ", "Latebird launch (2)"], 'name: "Latebird launch"', "Latebird launch (3)"],
  [["Latebird launch"], `name: "Latebird launch", ${upright}`, "Latebird launch, upright"],
  [["Latebird launch", "Latebird launch, upright"], `name: "Latebird launch", ${upright}`, "Latebird launch (2)"],
  [["Latebird launch"], 'name: "Latebird deck"', "Latebird deck"],
  [["Latebird 2"], 'name: "Latebird 2"', "Latebird 2 (2)"],
  [["Latebird (2)"], 'name: "Latebird (2)"', "Latebird (3)"],
])("beside films called %j, { %s } is called %j", async (names, asked, name) => {
  const { landed } = await openFilm(others(...names))
  const { result, note } = await landed(`variables({ ${asked} })`)
  expect(result.name).toBe(name)
  expect(String(note).includes("Another film of this person")).toBe(!asked.includes(`"${name}"`))
})

it("keeps a film's own name when it is given again, and any name while the other files can't be read", async () => {
  const { landed } = await openFilm()
  expect((await landed('variables({ name: "Latebird launch" })')).result.name).toBe("Latebird launch")
  expect((await landed('variables({ name: "Latebird launch" })')).result.name).toBe("Latebird launch")
  const away = await openFilm({ list: async () => Promise.reject(new Error("away")) })
  expect((await away.landed('variables({ name: "Latebird launch" })')).result.name).toBe("Latebird launch")
})

it("names a film apart from the start, and leaves a deck's name as it was given", async () => {
  const host = others("Latebird launch")
  const film = { start: { name: "Latebird launch", product: "motion" as const } }
  expect(await firstName(film, host)).toBe("Latebird launch (2)")
  expect(await firstName({ start: { name: "Latebird launch" } }, host)).toBe("Latebird launch")
  expect(await firstName({ start: { name: "Latebird launch" }, from: "other0" as DeckId }, host)).toBe(
    "Latebird launch (2)",
  )
  expect(await firstName({ start: { name: "Latebird launch" }, from: "slides" as DeckId }, host)).toBe(
    "Latebird launch",
  )
  expect(await firstName({ start: {}, from: "other0" as DeckId }, host)).toBeUndefined()
})

it("takes the name after all when it is asked for once more on a film with shots, and cuts one too long to be told apart", async () => {
  const { landed } = await openFilm(others("Latebird launch", "L".repeat(200)))
  const named = async () => (await landed('variables({ name: "Latebird launch" })')).result.name
  expect(await named()).toBe("Latebird launch (2)")
  expect(await named()).toBe("Latebird launch (2)")
  await landed('insert({ parent: insert({ kind: "shot", beats: 4 }), kind: "text", text: "Hello" })')
  expect(await named()).toBe("Latebird launch")
  expect((await landed('variables({ name: "Latebird launch", tempo: 100 })')).result.name).toBe("Latebird launch")
  expect((await landed(`variables({ name: "${"L".repeat(200)}" })`)).result.name).toBe(`${"L".repeat(180)} (2)`)
})
