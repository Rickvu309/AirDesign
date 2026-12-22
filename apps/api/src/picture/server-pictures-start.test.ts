import { sheetBytes } from "@airdesign/catalog"
import sharp from "sharp"
import { afterAll, describe, expect, it } from "vitest"

import { pictureLimits, ServerPictures, type PictureLimits } from "./server-pictures.js"

const painters: ServerPictures[] = []
function painter(limits: Partial<PictureLimits>, file: URL) {
  const made = new ServerPictures({ ...pictureLimits, ...limits }, file)
  painters.push(made)
  return made
}

afterAll(async () => {
  await Promise.all(painters.map((each) => each.close()))
})

const oneTile = async (pictures: ServerPictures) =>
  pictures.sheet({
    account: "one@example.com",
    size: { w: 1920, h: 1080 },
    tiles: [
      {
        number: 1,
        data: (
          await sharp({ create: { width: 1280, height: 720, channels: 3, background: { r: 40, g: 80, b: 220 } } })
            .jpeg()
            .toBuffer()
        ).toString("base64"),
      },
    ],
    bytes: sheetBytes,
  })

describe("the server's painter counts its time from when it has loaded", () => {
  it("starts the paint limit once the painter has loaded, so a slow start costs no picture", async () => {
    const slow = painter({ ms: 2_000 }, new URL("./testing/slow-start-child.ts", import.meta.url))
    const sheet = await oneTile(slow)
    if (sheet === undefined) throw new Error("no sheet")
    expect((await sharp(Buffer.from(sheet, "base64")).metadata()).format).toBe("jpeg")
  }, 30_000)

  it("gives up on a painter that never loads, so the queue keeps moving", async () => {
    const silent = painter({ startMs: 500 }, new URL("./testing/silent-child.ts", import.meta.url))
    expect(await oneTile(silent)).toBeUndefined()
    expect(silent.painting()).toBe(0)
  }, 30_000)
})
