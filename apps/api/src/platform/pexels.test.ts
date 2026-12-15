import { readFileSync } from "node:fs"

import { expect, it } from "vitest"

import { pexelsSearch, searchesOnce } from "./pexels.js"
import type { PinnedNet, Resolved } from "./pinned-net.js"

const recorded = new Uint8Array(readFileSync(new URL("./pexels-search.json", import.meta.url)))

type Asked = { readonly url: string; readonly headers: Readonly<Record<string, string>> }

function fakeNet(status: number, body: Uint8Array, asked: Asked[] = []): PinnedNet {
  return {
    resolve: async (): Promise<readonly Resolved[]> => [{ address: "93.184.216.34", family: 4 }],
    get: async (url, _at, _signal, headers = {}) => {
      asked.push({ url: url.href, headers })
      return {
        status,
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

it("asks Pexels with the key and answers each photo with a sized link and its photographer's credit", async () => {
  const asked: Asked[] = []
  const found = await pexelsSearch(
    "test-key",
    fakeNet(200, recorded, asked),
  )({
    query: "oak living room",
    orientation: "landscape",
    count: 4,
  })
  expect(asked).toEqual([
    {
      url: "https://api.pexels.com/v1/search?query=oak+living+room&per_page=4&orientation=landscape",
      headers: { authorization: "test-key", accept: "application/json" },
    },
  ])
  expect(found).toEqual({
    ok: true,
    photos: [
      {
        image: "https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=2400",
        width: 2400,
        height: 1600,
        alt: "Living room with an oak floor and a linen sofa",
        credit: "Photo by Vecislavas Popa on Pexels",
        page: "https://www.pexels.com/photo/living-room-with-oak-floor-1571460/",
      },
      {
        image: "https://images.pexels.com/photos/2724749/pexels-photo-2724749.jpeg?auto=compress&cs=tinysrgb&h=2400",
        width: 1600,
        height: 2400,
        alt: "Bedroom with a rattan headboard",
        credit: "Photo by Ana Phạm on Pexels",
        page: "https://www.pexels.com/photo/2724749/",
      },
      {
        image: "https://images.pexels.com/photos/3/pexels-photo-3.jpeg?auto=compress&cs=tinysrgb",
        width: 1200,
        height: 800,
        alt: "",
        credit: "Photo by Small Photo on Pexels",
        page: "https://www.pexels.com/photo/3/",
      },
    ],
  })
})

it("answers the limit when Pexels answers 429, and a server fault for any other failure", async () => {
  const ask = { query: "oak", orientation: undefined, count: 6 }
  expect(await pexelsSearch("k", fakeNet(429, new Uint8Array()))(ask)).toEqual({ ok: false, refusal: "limit" })
  expect(await pexelsSearch("k", fakeNet(401, new Uint8Array()))(ask)).toEqual({ ok: false, refusal: "server" })
  expect(await pexelsSearch("k", fakeNet(200, new TextEncoder().encode("not json")))(ask)).toEqual({
    ok: false,
    refusal: "server",
  })
})

it("searches at most three times in one call, so one script cannot spend the server's hourly searches", async () => {
  const asked: Asked[] = []
  const search = searchesOnce(pexelsSearch("k", fakeNet(200, recorded, asked)))
  const ask = { query: "oak", orientation: undefined, count: 1 }
  const answers = [await search(ask), await search(ask), await search(ask), await search(ask)]
  expect(answers.map((answer) => answer.ok)).toEqual([true, true, true, false])
  expect(answers[3]).toEqual({ ok: false, refusal: "many" })
  expect(asked).toHaveLength(3)
})
