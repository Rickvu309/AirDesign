import { readdirSync, readFileSync } from "node:fs"

import { sheetBytes } from "@airdesign/catalog"
import sharp from "sharp"
import { afterAll, describe, expect, it } from "vitest"

import { pictureLimits, ServerPictures, type PictureLimits } from "./server-pictures.js"

const painters: ServerPictures[] = []
function painter(limits: Partial<PictureLimits>, file?: URL) {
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

const paintersOf = (pid: number) =>
  readdirSync(`/proc/${String(pid)}/task`)
    .flatMap((task) =>
      readFileSync(`/proc/${String(pid)}/task/${task}/children`, "utf8")
        .trim()
        .split(" "),
    )
    .filter(Boolean)

describe("the server's painter between two calls of an agent", () => {
  it("stays for the next picture when it is small, and leaves when it is large or only exports", async () => {
    await Promise.all(painters.splice(0).map((each) => each.close()))
    await expect.poll(() => paintersOf(process.pid), { timeout: 10_000 }).toEqual([])
    const small = painter({ idleMs: 100, restMb: 100_000 })
    expect(await oneTile(small)).toEqual(expect.any(String))
    const [kept] = paintersOf(process.pid)
    const large = painter({ idleMs: 200, restMb: 1 })
    const exports = new ServerPictures({ ...pictureLimits, idleMs: 200, restMb: 100_000 }, undefined, small)
    painters.push(exports)
    expect(await Promise.all([large, exports].map(oneTile))).toEqual([expect.any(String), expect.any(String)])
    await expect.poll(() => paintersOf(process.pid), { timeout: 10_000 }).toEqual([kept])
    const brief = painter({ idleMs: 100, restMs: 100, restMb: 100_000 })
    expect(await oneTile(brief)).toEqual(expect.any(String))
    await expect.poll(() => paintersOf(process.pid), { timeout: 10_000 }).toEqual([kept])
  }, 60_000)
})
