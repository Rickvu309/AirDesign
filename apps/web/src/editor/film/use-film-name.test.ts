import { expect, it } from "vitest"
import { airaNow } from "@/aira/aira-remote"
import { filmCopy } from "@/copy/film-copy"
import { filmNameFrom } from "./use-film-name"

const said = (...asked: readonly string[]) =>
  asked.map((text) => ({ asked: text, steps: [], runs: [] })) as unknown as Parameters<typeof airaNow>[0]["exchanges"]
const named = (...asked: readonly string[]) => filmNameFrom(airaNow({ exchanges: said(...asked) }, false, false))

it("names a video after the first message, cut at a word", () => {
  expect(named("Launch our kettle. It sings when it boils")).toBe("Launch our kettle")
  expect(named("https://kettle.example")).toBe("kettle.example")
  const long = named("Ứng dụng nhắc uống nước cho những người hay quên uống nước cả ngày") ?? ""
  expect("Ứng dụng nhắc uống nước cho những người hay quên uống nước cả ngày").toContain(`${long} `)
  expect(long.length).toBeLessThanOrEqual(48)
})

it("names a video after what follows a greeting, and not after a greeting alone", () => {
  expect(named("hi! i made lendbook, it remembers who has your drill")).toBe(
    "i made lendbook, it remembers who has your drill",
  )
  expect(named("Chào bạn 👋")).toBeUndefined()
})

it("never cuts a sign in two", () => {
  expect(encodeURIComponent(named(`x${"🎬".repeat(60)}`) ?? "")).toMatch(/^x/)
  expect(encodeURIComponent(named(`x${"🎬".repeat(200)}`) ?? "")).toMatch(/^x/)
})

it("leaves the name alone after a ready idea, a later message, and once Aira is done", () => {
  const [idea = ""] = filmCopy.start.opening.ideas
  expect(named(idea)).toBeUndefined()
  expect(named(idea, "Yes, the second one")).toBeUndefined()
  expect(filmNameFrom(airaNow({ exchanges: said("A kettle that sings") }, false, true))).toBeUndefined()
  expect(filmNameFrom(null)).toBeUndefined()
})
