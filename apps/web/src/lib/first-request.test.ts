import { afterEach, expect, it, vi } from "vitest"

const memory = new Map<string, string>()

function installStorage() {
  memory.clear()
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value)
    },
    removeItem: (key: string) => {
      memory.delete(key)
    },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

async function fresh() {
  vi.resetModules()
  return import("./first-request")
}

it("keeps the words across a reload and drops them once they are cleared", async () => {
  installStorage()
  const first = await fresh()
  first.handFirstRequest("A Q3 board update")
  const reloaded = await fresh()
  expect(reloaded.peekFirstRequest()).toBe("A Q3 board update")
  reloaded.clearFirstRequest()
  expect((await fresh()).peekFirstRequest()).toBeUndefined()
})

function unavailableStorage() {
  vi.stubGlobal("sessionStorage", {
    getItem() {
      throw new Error("denied")
    },
    setItem() {
      throw new Error("denied")
    },
    removeItem() {
      throw new Error("denied")
    },
  })
}

it("keeps the words in memory when storage is unavailable", async () => {
  unavailableStorage()
  const api = await fresh()
  expect(() => api.handFirstRequest("kept")).not.toThrow()
  expect(api.peekFirstRequest()).toBe("kept")
  api.clearFirstRequest()
  expect(api.peekFirstRequest()).toBeUndefined()
})

it("keeps the opening deck in memory when storage is unavailable", async () => {
  unavailableStorage()
  const api = await fresh()
  expect(() => api.noteOpeningDeck("deck")).not.toThrow()
  expect(api.openingDecks()).toEqual(["deck"])
  api.forgetOpeningDeck("deck")
  expect(api.openingDecks()).toEqual([])
})

it("remembers the last four opening decks across reloads and forgets each by name", async () => {
  installStorage()
  const api = await fresh()
  api.noteOpeningDeck("one")
  expect((await fresh()).openingDecks()).toEqual(["one"])
  const next = await fresh()
  next.noteOpeningDeck("two")
  next.noteOpeningDeck("one")
  expect((await fresh()).openingDecks()).toEqual(["two", "one"])
  next.forgetOpeningDeck("two")
  expect((await fresh()).openingDecks()).toEqual(["one"])
  for (const deck of ["a", "b", "c", "d"]) next.noteOpeningDeck(deck)
  expect((await fresh()).openingDecks()).toEqual(["a", "b", "c", "d"])
})

it("keeps words nobody sent yet with their own file across a reload, and notes pictures that never arrived", async () => {
  installStorage()
  const api = await fresh()
  api.keepDraft("one", "A launch video")
  api.keepDraft("two", "Louder")
  api.keepDraft("two", "")
  api.notePicturesComing("one", true)
  const reloaded = await fresh()
  expect([reloaded.keptDraft("one"), reloaded.keptDraft("two")]).toEqual(["A launch video", ""])
  expect([reloaded.picturesCutShort("one"), reloaded.picturesCutShort("two")]).toEqual([true, false])
  reloaded.notePicturesComing("one", false)
  expect((await fresh()).picturesCutShort("one")).toBe(false)
})
