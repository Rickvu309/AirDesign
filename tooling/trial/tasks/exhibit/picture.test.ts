import { describe, expect, it } from "vitest"
import { screenshotScript, slidesScript, takePicture, type Ask } from "./picture.ts"

const standIn =
  (decks: number, slides: readonly unknown[], image = true, asked: string[] = []): Ask =>
  async (name, args) => {
    asked.push(String(args["script"] ?? name))
    if (name === "airdesign_get_app_state")
      return { structuredContent: { ok: true, decks: Array.from({ length: decks }, (_, at) => ({ deck: `d${at}` })) } }
    if (args["script"] === slidesScript) return { structuredContent: { ok: true, result: { slides } } }
    return {
      structuredContent: { ok: true },
      content: image ? [{ type: "image", data: Buffer.from("jpeg").toString("base64"), mimeType: "image/jpeg" }] : [],
    }
  }

describe("the exhibit picture", () => {
  it("reads only the slide list, never the whole deck, then takes one picture", async () => {
    const asked: string[] = []
    const picture = await takePicture(standIn(1, ["s1"], true, asked))
    expect(picture.fault).toBeUndefined()
    expect(picture.image?.data.toString()).toBe("jpeg")
    expect(asked).toEqual(["airdesign_get_app_state", slidesScript, screenshotScript("s1")])
  })

  it("keeps the picture but fails a deck that is not one slide", async () => {
    const picture = await takePicture(standIn(1, [{ id: "s1" }, { id: "s2" }]))
    expect(picture.image).toBeDefined()
    expect(picture.fault).toBe("the deck has 2 slides, not 1")
    expect((await takePicture(standIn(2, ["s1"]))).fault).toBe("the person has 2 decks, not 1")
  })

  it("fails with no deck, no slide or no picture", async () => {
    expect((await takePicture(standIn(0, []))).fault).toBe("the person has no deck")
    expect((await takePicture(standIn(1, []))).fault).toBe("the deck has no slide")
    expect((await takePicture(standIn(1, ["s1"], false))).fault).toBe("the screenshot answered no picture")
  })
})
