import { describe, expect, it } from "vitest"

import { spacePhotos } from "./space.js"
import { fakeNet } from "./testing/fake-net.js"
import { ask, photosOf } from "./testing/found.js"

describe("space search answers only what NASA owns", () => {
  it("space leaves out what another agency or a company owns", async () => {
    const answer = (about: Readonly<Record<string, string>>) => ({
      collection: {
        items: [
          {
            data: [{ nasa_id: "sample", title: "Sample", description: "A view of Earth.", ...about }],
            links: [
              {
                href: "https://images-assets.nasa.gov/image/sample/sample~orig.jpg",
                width: 3000,
                height: 2000,
                size: 1,
              },
            ],
          },
        ],
      },
    })
    const kept = async (about: Readonly<Record<string, string>>) =>
      photosOf(await spacePhotos(fakeNet(() => ({ body: answer(about) })))(ask)).length
    expect(await kept({})).toBe(1)
    expect(await kept({ photographer: "NASA/Sample Person", description: "A SpaceX rocket on the pad." })).toBe(1)
    expect(await kept({ photographer: "NASA JSC/Sample Person" })).toBe(1)
    expect(await kept({ photographer: "NASA/JPL-Caltech/Palomar" })).toBe(0)
    expect(await kept({ description: "Dust lanes. Credit: NASA and Sample Person" })).toBe(0)
    expect(await kept({ description: "Dust lanes. Credit: NASA; Sample Person" })).toBe(0)
    expect(await kept({ title: "Sample Mission Emblem" })).toBe(0)
    expect(await kept({ title: "STS-8 - INSIGNIAS" })).toBe(0)
    expect(await kept({ title: "Expedition 70 patch" })).toBe(0)
    expect(await kept({ description: "This design is reserved for use by the astronauts." })).toBe(0)
    expect(await kept({ description: "The STS-29 patch was designed to show energy." })).toBe(0)
    expect(await kept({ nasa_id: "hubble-sees-a-sample-nebula_1_o" })).toBe(0)
    expect(await kept({ photographer: "NASA/Ball Aerospace" })).toBe(0)
    expect(await kept({ photographer: "NASA/JPL-Caltech/UC Sample" })).toBe(0)
    expect(await kept({ description: "Northern lights. Photo: Sample Person" })).toBe(0)
    expect(await kept({ photographer: "NASA/Planet Labs" })).toBe(0)
    expect(await kept({ description: "Green light over the hills. Credit: Sample Photographer" })).toBe(0)
    expect(await kept({ description: "Satellite image by Sample Imagery PBC." })).toBe(0)
    expect(await kept({ secondary_creator: "NASA", description: "Has modified Copernicus Sentinel data." })).toBe(0)
    expect(await kept({ description: "An orbital sunrise. Image credit: NASA/Goddard Space Flight Center/SDO" })).toBe(
      1,
    )
    expect(await kept({ description: "Photo credit: NASA/Sample Person" })).toBe(1)
    expect(await kept({ photographer: "SpaceX" })).toBe(0)
    expect(await kept({ photographer: "NASA/SpaceX" })).toBe(0)
    expect(await kept({ secondary_creator: "NASA", description: "Image credit: ESA/Hubble & NASA" })).toBe(0)
    expect(await kept({ secondary_creator: "NASA", description: "Seen by ESO's Very Large Telescope." })).toBe(0)
    expect(await kept({ secondary_creator: "NASA", description: "Launch day. Photo courtesy of Boeing." })).toBe(0)
    expect(await kept({ photographer: "Sample Person" })).toBe(0)
  })
})
