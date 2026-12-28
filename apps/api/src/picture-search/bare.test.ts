import { describe, expect, it } from "vitest"

import { bareKinds, bareWords } from "./bare.js"
import { libraryPhotos } from "./library.js"
import { pictureSearch } from "./picture-search.js"
import { stockPhotos } from "./stock.js"
import { type Asked, fakeNet } from "./testing/fake-net.js"
import { ask, photosOf } from "./testing/found.js"
import { commonsPictures } from "./world.js"

const file = (at: number, title: string, about: Readonly<Record<string, string>> = {}) => ({
  title: `File:${title}.jpg`,
  index: at,
  imageinfo: [
    {
      url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${String(at)}.jpg`,
      width: 3000,
      height: 2000,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${title.replaceAll(" ", "_")}.jpg`,
      extmetadata: Object.fromEntries(
        Object.entries({ LicenseShortName: "CC0", ...about }).map(([name, value]) => [name, { value }]),
      ),
    },
  ],
})
const commons = (...pages: readonly unknown[]) =>
  commonsPictures(
    fakeNet(() => ({ body: { query: { pages } } })),
    0,
  )

describe("nude people stay out of picture search", () => {
  it.each([
    "Nude portrayals of computer technology",
    "Photographs by Exey Panteleev",
    "Topless women in Namibia",
    "Topless and barefoot women",
    "Female bottomlessness in photography",
    "World Naked Bike Ride London 2006",
    "Female body painting in Russia",
    "Close-up photographs of bare female human buttocks",
    "Nude women in art photographs",
    "Phụ nữ khỏa thân",
    "Female toplessness",
    "Nude colour photograph of a woman",
    "Nude lipstick on a nude woman",
    "Naked cyclists",
    "Naked bikers in London",
    "Naked young blonde woman on a sofa",
    "A woman standing in the forest, naked",
    "She poses naked",
    "Pierced nipples",
    "Male human body",
    "Photographs of the human body",
    "Bare-chested women",
    "World Naked Bike Ride at the Washington Monument",
    "Naked woman in a fountain",
    "Photo of a nude model beside a statue",
    "Nude woman, albumen print",
  ])("%s", (kind) => {
    expect(bareKinds(["Computer monitors", kind])).toBe("people")
  })

  it.each([
    "Topless men in the United States",
    "Shirtless swimmers",
    "Bare-chested boxer",
    "Topless standing men with body painting",
    "Breast cancer awareness",
    "Breastfeeding mothers",
    "Chicken breasts",
    "Women in bikinis",
    "Human body models in a science class",
    "Bathrooms in Hanoi",
    "Naked-eye comets",
    "Naked mole-rats and people",
    "A nude lipstick on a woman's hand",
    "Nude mice in a laboratory",
    "Undressed stone",
    "Wire strippers",
    "Fetish figures from the Congo",
    "Acrylic paintings",
    "Pornic, a seaside town",
    "Shunga Empire",
    "Grease nipples",
    "Car body paint shop",
    "Seen by the naked human eye, people say",
    "Naked trees and people in the park",
    "Naked man orchid",
    "Grilled breasts of duck",
    "Nude pink lipstick",
  ])("%s is an ordinary picture", (kind) => {
    expect(bareKinds([kind])).toBeUndefined()
    expect(bareWords(kind)).toBeUndefined()
  })

  it.each(["Vulva massage", "Miembro viril", "Pornographic actresses", "Oral sex", "Erotic photography"])(
    "%s",
    (kind) => {
      expect(bareKinds([kind])).toBe("sexual")
    },
  )

  it.each([
    "Paintings of nude women",
    "The Thinker, a nude male figure in bronze",
    "Erotic sculptures in Khajuraho",
    "Bathsheba at Her Bath",
  ])("%s is art", (kind) => {
    expect(bareWords(kind)).toBe("art")
  })

  it("lets a diagram name every part of the body, and an old photograph is no painting", async () => {
    const parts = { ImageDescription: "Ovaries, uterus, cervix and vagina" }
    const old = { Categories: "PD-Art (PD-old-100)|Nude boys|Department of Photographs, Metropolitan Museum of Art" }
    const pages = [{ ...file(1, "Female anatomy", parts), title: "File:Female anatomy.svg" }, file(2, "Boys", old)]
    expect(photosOf(await commons(...pages).drawing(ask))).toMatchObject([
      { alt: "Ovaries, uterus, cervix and vagina" },
    ])
    expect(photosOf(await commons(file(3, "Female anatomy", parts)).world(ask))).toEqual([])
  })

  it("one loose word near a photo of a nude person excuses nothing", async () => {
    const photos = commons(
      file(1, "Self made", { Categories: "Human vulvas", ImageDescription: "A photo for illustration, with plants" }),
      file(2, "Playa", {
        Categories: "Sculptures at Burning Man 2010",
        ImageDescription: "A naked woman dancing on the playa",
      }),
    )
    expect(photosOf(await photos.world(ask))).toEqual([])
  })

  it("world and drawing read the categories, the title and the description of a file", async () => {
    const found = commons(
      file(1, "Power manager", { Categories: "Power cables|Writing on nude people" }),
      file(2, "Vulva massage"),
      file(3, "Bike ride", { ImageDescription: "Riders in June. <b>Nude</b> people on bicycles." }),
      file(4, "Computer monitor", { Categories: "Computer monitors|Men with hats" }),
    )
    for (const search of [found.world, found.drawing, found.given])
      expect(photosOf(await search({ ...ask, query: "computer" })).map(({ alt }) => alt)).toEqual(["Computer monitor"])
  })

  it("a classical nude waits behind the rest, and leads when the search names it", async () => {
    const venus = file(1, "The Birth of Venus", { Categories: "PD-Art (PD-old-100)|Nude women with long hair" })
    const wave = file(2, "Sea wave", { Categories: "Paintings of nude females in the sea" })
    const beach = file(3, "Sea and beach", { Categories: "Beaches" })
    const plant = file(0, "Venus flytrap")
    const names = async (query: string) =>
      photosOf(await commons(plant, venus, wave, beach).world({ ...ask, query })).map(({ alt }) => alt)
    expect(await names("sea")).toEqual(["Sea and beach", "Venus flytrap", "Sea wave", "The Birth of Venus"])
    expect((await names("birth of venus"))[0]).toBe("The Birth of Venus")
    expect((await names("nude painting sea wave"))[0]).toBe("Sea wave")
    const drawn = photosOf(await commons(venus, beach).drawing({ ...ask, query: "sea" }))
    expect(drawn.map(({ alt }) => alt)).toEqual(["Sea and beach", "The Birth of Venus"])
    const search = pictureSearch({ world: commons(plant, venus, wave, beach).world, stock: commons().given })
    const found = async (query: string) => {
      const answer = await search.find({ ...ask, query })
      return answer.ok ? answer.photos.map(({ alt }) => alt) : []
    }
    expect(await found("sea")).toEqual(["Sea and beach"])
    expect((await found("birth of venus"))[0]).toBe("The Birth of Venus")
    expect(await found("sea wave")).toEqual(["Sea and beach", "Sea wave"])
  })

  it("stock leaves out a nude title, and asks ISO Republic for no photo tagged as one", async () => {
    const asked: Asked[] = []
    await libraryPhotos(fakeNet(() => ({ body: [] }), asked))({ ...ask, query: "shower" })
    expect(asked[0]?.url.searchParams.get("media_tags_exclude")).toBe("3794,3765")
    const pexels = (alt: string) => ({
      src: { original: "https://images.pexels.com/photos/1/a.jpeg" },
      url: "https://www.pexels.com/photo/1/",
      width: 3000,
      height: 2000,
      photographer: "Sample Person",
      alt,
    })
    const net = fakeNet(() => ({ body: { photos: [pexels("Topless woman by a window"), pexels("Woman at a desk")] } }))
    expect(photosOf(await stockPhotos("key", net)(ask)).map(({ alt }) => alt)).toEqual(["Woman at a desk"])
  })
})
