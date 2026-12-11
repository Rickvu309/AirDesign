import { readFileSync } from "node:fs"

import sharp from "sharp"
import { expect, it } from "vitest"

import { logoDevLogo } from "./logo-dev.js"
import { art } from "./testing/logo-color-art.js"
import type { PinnedNet, Resolved } from "./pinned-net.js"

const recorded = readFileSync(new URL("./logo-dev-deere.json", import.meta.url))

function fakeNet(files: Readonly<Record<string, Uint8Array>>, asked: string[]): PinnedNet {
  return {
    resolve: async (): Promise<readonly Resolved[]> => [{ address: "93.184.216.34", family: 4 }],
    get: async (url) => {
      asked.push(url.href)
      const body = files[url.href] ?? new Uint8Array()
      return {
        status: body.byteLength > 0 ? 200 : 404,
        location: undefined,
        length: body.byteLength,
        body: (async function* () {
          yield body
        })(),
        cancel: () => {},
      }
    },
  }
}

const square = async (side: number) =>
  new Uint8Array(
    await sharp({ create: { width: side, height: side, channels: 3, background: art.deere } })
      .png()
      .toBuffer(),
  )

const answerUrl = "https://api.logo.dev/v2/brands?domain=deere.com"
const download = "https://img.logo.dev/assets/recorded-logo-signed-path?size=800&format=png"

it("takes the signed download from a recorded Logo.dev answer, with its first brand colour", async () => {
  const asked: string[] = []
  const net = fakeNet({ [answerUrl]: new Uint8Array(recorded), [download]: await square(400) }, asked)
  const found = await logoDevLogo(
    "deere.com",
    { key: "test-key", net, image: net },
    Date.now() + 5_000,
    "test@example.com",
  )
  expect(found).toMatchObject({ ok: true, color: art.deere, icon: { type: "image/png", width: 400, height: 400 } })
  expect(asked).toEqual([answerUrl, download])
})

it("refuses a download under 64 px", async () => {
  const net = fakeNet({ [answerUrl]: new Uint8Array(recorded), [download]: await square(32) }, [])
  expect(
    await logoDevLogo("deere.com", { key: "test-key", net, image: net }, Date.now() + 5_000, "test@example.com"),
  ).toEqual({
    ok: false,
    miss: "small",
  })
})

it("never fetches the publishable-key CDN or another host", async () => {
  for (const url of ["https://img.logo.dev/deere.com?token=pk_x", "https://elsewhere.example/logo.png"]) {
    const answer = JSON.parse(recorded.toString("utf8")) as { data: { logo: { url: string } } }
    answer.data.logo.url = url
    const asked: string[] = []
    const net = fakeNet({ [answerUrl]: new TextEncoder().encode(JSON.stringify(answer)) }, asked)
    expect(
      await logoDevLogo("deere.com", { key: "test-key", net, image: net }, Date.now() + 5_000, "test@example.com"),
    ).toEqual({
      ok: false,
      miss: "none",
    })
    expect(asked).toEqual([answerUrl])
  }
})
