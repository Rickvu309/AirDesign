import "../../src/test-home.ts"
import { createCanvas } from "@napi-rs/canvas"
import { mkdtempSync, readdirSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { loadTask } from "../../src/task.ts"
import type { Ask } from "../deck-bench/deck.ts"
import { slidesScript } from "../exhibit/picture.ts"
import { keepDeck, takeDeck } from "./deck.ts"

const jpeg = createCanvas(16, 9).toBuffer("image/jpeg").toString("base64")

const standIn =
  (decks: number, slides: readonly unknown[], lost = 0): Ask =>
  async (name, args) => {
    if (name === "airdesign_get_app_state")
      return { structuredContent: { decks: Array.from({ length: decks }, (_, at) => ({ deck: `d${at}`, rev: at })) } }
    if (args["script"] === slidesScript) return { structuredContent: { result: { slides } } }
    const asked = String(args["script"]).split("screenshot(").length - 1
    return { content: Array.from({ length: asked - lost }, () => ({ type: "image", data: jpeg })) }
  }

describe("the explaining decks", () => {
  it("holds 12 briefs and asks the judge about contact sheets without naming whose they are", () => {
    const task = loadTask(path.join(import.meta.dirname, "task.json"))
    expect(Object.keys(task.briefs ?? {})).toHaveLength(12)
    expect(task.pictureQuestion).toContain("contact sheets")
    expect(task.pictureQuestion).not.toMatch(/reference|published|AirDesign|agent/i)
  })

  it("keeps a picture of every slide and their contact sheet", async () => {
    const run = mkdtempSync(path.join(homedir(), "deck-"))
    const { shots, fault } = await takeDeck(standIn(2, ["s1", { id: "s2" }, "s3", "s4", "s5"]))
    expect(fault).toBeUndefined()
    await keepDeck(run, shots)
    expect(readdirSync(run).toSorted()).toEqual([
      "slide-01.jpg",
      "slide-02.jpg",
      "slide-03.jpg",
      "slide-04.jpg",
      "slide-05.jpg",
      "slide.jpg",
    ])
  })

  it("fails with no deck, no slide or a picture missing", async () => {
    expect((await takeDeck(standIn(0, []))).fault).toBe("the person has no deck")
    expect((await takeDeck(standIn(1, []))).fault).toBe("the deck has no slide")
    expect((await takeDeck(standIn(1, ["s1", "s2"], 1))).fault).toBe("1 pictures came back for 2 slides")
  })
})
