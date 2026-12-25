import { describe, expect, it } from "vitest"
import { fileSets, setHolding } from "./file-sets"

const file = (deck: string, w: number, h: number, copiedFrom?: string, product: "deck" | "page" = "page") => ({
  deck,
  product,
  size: { w, h },
  ...(copiedFrom === undefined ? {} : { copiedFrom }),
})
const keys = (files: Parameters<typeof fileSets>[0]) =>
  fileSets(files).map(({ key, files: held }) => [key, held.map(({ deck }) => deck)])

describe("fileSets", () => {
  it("puts every size of an ad with the ad it was made from, in the list's order", () => {
    const files = [file("wide", 1200, 628, "ad"), file("other", 1080, 1080), file("ad", 1080, 1080)]
    expect(keys([...files, file("story", 1080, 1920, "ad")])).toEqual([
      ["ad", ["wide", "ad", "story"]],
      ["other", ["other"]],
    ])
  })

  it("follows a size made from another size back to the first ad", () => {
    const files = [file("tall", 300, 600, "story"), file("story", 1080, 1920, "ad"), file("ad", 1080, 1080)]
    expect(keys(files)).toEqual([["ad", ["tall", "story", "ad"]]])
  })

  it("starts a new set for a copy in the same size, which holds the sizes made from it", () => {
    const files = [
      file("ad", 1080, 1080),
      file("story", 1080, 1920, "ad"),
      file("again", 1080, 1080, "ad"),
      file("wide", 1200, 628, "again"),
    ]
    expect(keys(files)).toEqual([
      ["ad", ["ad", "story"]],
      ["again", ["again", "wide"]],
    ])
  })

  it("keeps the sizes together when the first ad is gone", () => {
    const [set] = fileSets([file("story", 1080, 1920, "ad"), file("wide", 1200, 628, "ad")])
    expect(set).toMatchObject({ key: "ad", first: undefined, files: [{ deck: "story" }, { deck: "wide" }] })
  })

  it("keeps two ads of one size apart when the file both came from is gone for good", () => {
    const files = [file("b", 1080, 1080, "gone"), file("a", 1080, 1080, "gone"), file("story", 1080, 1920, "gone")]
    const sets = fileSets(files).map((set) => set.files.map(({ deck }) => deck))
    expect(sets).toEqual([["b"], ["a", "story"]])
  })

  it("keeps a copy of a copy apart too, and leaves the sizes with their ad while it is in the trash", () => {
    const names = (sets: ReturnType<typeof fileSets>) => sets.map((set) => set.files.map(({ deck }) => deck))
    const first = file("a", 1080, 1080, "gone")
    expect(names(fileSets([first, file("again", 1080, 1080, "a")]))).toEqual([["a"], ["again"]])
    const others = [file("b", 1080, 1080, "gone"), file("story", 1080, 1920, "gone")]
    expect(names(fileSets(others, [first]))).toEqual([["b"], ["story"]])
  })

  it("follows a size back through one in the trash, without listing it", () => {
    const files = [file("ad", 1080, 1080), file("tall", 300, 600, "story")]
    const [set] = fileSets(files, [file("story", 1080, 1920, "ad")])
    expect(set?.files.map(({ deck }) => deck)).toEqual(["ad", "tall"])
  })

  it("leaves decks as they are, and ends on files that name each other", () => {
    expect(keys([file("a", 1440, 810, undefined, "deck"), file("b", 1440, 1080, "a", "deck")])).toHaveLength(2)
    const loop = [file("a", 1080, 1080, "b"), file("b", 1080, 1920, "a")]
    expect(fileSets(loop).flatMap(({ files }) => files)).toHaveLength(2)
  })

  it("finds the set from any file in it", () => {
    const files = [file("ad", 1080, 1080), file("story", 1080, 1920, "ad")]
    expect(setHolding(files, "story")?.first?.deck).toBe("ad")
    expect(setHolding(files, "gone")).toBeUndefined()
  })
})
