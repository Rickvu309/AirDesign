import { readFileSync } from "node:fs"

import { expect, it } from "vitest"

import { stockPhotos } from "./stock.js"
import { type Asked, fakeNet } from "./testing/fake-net.js"

const recorded = new Uint8Array(readFileSync(new URL("./stock-answer.json", import.meta.url)))

it("asks Pexels with the key and answers each photo with a sized link and its photographer's credit", async () => {
  const asked: Asked[] = []
  const found = await stockPhotos(
    "test-key",
    fakeNet(() => ({ body: recorded }), asked),
  )({
    query: "oak living room",
    orientation: "landscape",
    count: 4,
  })
  expect(asked.map(({ url, headers }) => ({ url: url.href, headers }))).toEqual([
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
        preview: "https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=400",
        width: 2400,
        height: 1600,
        alt: "Living room with an oak floor and a linen sofa",
        credit: "Photo by Vecislavas Popa on Pexels",
        licence: "Pexels licence",
        page: "https://www.pexels.com/photo/living-room-with-oak-floor-1571460/",
      },
      {
        image: "https://images.pexels.com/photos/2724749/pexels-photo-2724749.jpeg?auto=compress&cs=tinysrgb&h=2400",
        preview: "https://images.pexels.com/photos/2724749/pexels-photo-2724749.jpeg?auto=compress&cs=tinysrgb&w=400",
        width: 1600,
        height: 2400,
        alt: "Bedroom with a rattan headboard",
        credit: "Photo by Ana Phạm on Pexels",
        licence: "Pexels licence",
        page: "https://www.pexels.com/photo/2724749/",
      },
      {
        image: "https://images.pexels.com/photos/3/pexels-photo-3.jpeg?auto=compress&cs=tinysrgb",
        preview: "https://images.pexels.com/photos/3/pexels-photo-3.jpeg?auto=compress&cs=tinysrgb&w=400",
        width: 1200,
        height: 800,
        alt: "",
        credit: "Photo by Small Photo on Pexels",
        licence: "Pexels licence",
        page: "https://www.pexels.com/photo/3/",
      },
    ],
  })
})

it("answers the limit when Pexels answers 429, and a server fault for any other failure", async () => {
  const ask = { query: "oak", orientation: undefined, count: 6 }
  expect(
    await stockPhotos(
      "k",
      fakeNet(() => ({ status: 429, body: {} })),
    )(ask),
  ).toEqual({ ok: false, refusal: "limit" })
  expect(
    await stockPhotos(
      "k",
      fakeNet(() => ({ status: 401, body: {} })),
    )(ask),
  ).toEqual({ ok: false, refusal: "server" })
  expect(
    await stockPhotos(
      "k",
      fakeNet(() => ({ body: new TextEncoder().encode("not json") })),
    )(ask),
  ).toEqual({
    ok: false,
    refusal: "server",
  })
})
