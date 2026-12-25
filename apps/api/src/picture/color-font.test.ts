import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { afterAll, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import { ServerPictures } from "./server-pictures.js"

const painters = [new ServerPictures(), new ServerPictures()] as const

afterAll(async () => {
  await Promise.all(painters.map((each) => each.close()))
})

const geist = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})

function colored(font: Buffer): Buffer {
  const bytes = Buffer.from(font)
  bytes.write("COLR", bytes.indexOf("meta"))
  return bytes
}

async function paint(pictures: ServerPictures, color: boolean, whole?: true) {
  const { doom: fold, slides } = doom.doomFromTree({
    theme: { ...testTheme, fonts: { heading: "Geist", body: "Geist" } },
    slides: [
      {
        children: [
          {
            type: "shape",
            props: {
              box: { x: 100, y: 100, w: 900, h: 200, rotation: 0, flipH: false, flipV: false },
              text: doom.textFromMarkdown("Launch day", "heading"),
            },
          },
        ],
      },
    ],
  })
  return pictures.paint({
    account: "one@example.com",
    key: String(whole),
    fold,
    slide: slides[0]!,
    ...(whole === undefined ? {} : { whole }),
    sources: {
      fonts: {
        family: (name) => geist.family(name),
        file: async (name, file) => {
          const bytes = await geist.file(name, file)
          return bytes === undefined || !color ? bytes : colored(bytes)
        },
      },
      asset: async () => undefined,
    },
  })
}

it("refuses a whole picture of a slide whose font has colors, which the server draws in one color, and paints it for an agent with no open tab", async () => {
  const [plain, color] = painters
  expect(typeof (await paint(plain, false, true))).toBe("string")
  expect(await paint(color, true, true)).toMatchObject({ failure: "refused" })
  expect(typeof (await paint(color, true))).toBe("string")
}, 30_000)
