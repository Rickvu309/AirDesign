import { afterEach, expect, it, vi } from "vitest"
import { airaNow } from "@/aira/aira-remote"
import { forgetOpeningDeck, noteOpeningDeck, openingDecks } from "@/lib/first-request"
import { onceAsked } from "./once-asked"

afterEach(() => openingDecks().forEach(forgetOpeningDeck))

it("leaves a new film to be dropped until somebody asks Aira for something", () => {
  noteOpeningDeck("film")
  const onNow = vi.fn()
  const told = onceAsked("film", onNow)
  const quiet = airaNow({ exchanges: [] }, false, true)
  told(quiet)
  expect(openingDecks()).toEqual(["film"])
  told({ ...quiet, count: 1 })
  expect(openingDecks()).toEqual([])
  expect(onNow).toHaveBeenCalledTimes(2)
})
