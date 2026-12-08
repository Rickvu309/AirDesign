import { describe, expect, it } from "vitest"
import { acceptedMedia } from "../media/media-bytes.js"
import { activeParts, logoCorpus } from "../testing/logo-corpus.js"

const corpus = await logoCorpus()

describe("the logo corpus at the gate every image passes", () => {
  it("holds twenty files: thirteen a deck takes and nine that attack it", () => {
    expect(corpus).toHaveLength(20)
    expect(corpus.filter((file) => !file.hostile)).toHaveLength(13)
  })

  it.each(corpus.filter((file) => !file.hostile).map((file) => [file.name, file] as const))(
    "takes %s with its type and size",
    (_name, file) => {
      const taken = acceptedMedia(file.bytes)
      if (typeof taken === "string") throw new Error(`${file.name} refused: ${taken}`)
      expect({ type: taken.type, width: taken.width, height: taken.height }).toEqual({ type: file.type, ...file.size })
      expect(activeParts(taken.bytes)).toEqual([])
    },
  )

  it.each(corpus.filter((file) => file.hostile).map((file) => [file.name, file] as const))(
    "refuses %s or keeps nothing active or outside in it",
    (_name, file) => {
      const taken = acceptedMedia(file.bytes)
      if (typeof taken !== "string") expect(activeParts(taken.bytes)).toEqual([])
      expect(activeParts(file.bytes).length + (typeof taken === "string" ? 1 : 0)).toBeGreaterThan(0)
    },
  )

  it("refuses the oversize file and the twenty-thousand-element file for their size", () => {
    const refusal = (name: string) => acceptedMedia(corpus.find((file) => file.name === name)!.bytes)
    expect(refusal("hostile-oversize.svg")).toBe("size")
    expect(refusal("hostile-stress.svg")).toBe("size")
    expect(refusal("hostile-entity-art.svg")).toBe("type")
  })
})
