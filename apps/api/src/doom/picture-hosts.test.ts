import { describe, expect, it } from "vitest"

import { personPictures } from "./agent-images.js"

describe("Aira places a picture its search found without asking the person", () => {
  it.each([
    "https://images.pexels.com/photos/1/a.jpeg",
    "https://isorepublic.com/wp-content/uploads/2020/01/a-2048x1365.jpg",
    "https://upload.wikimedia.org/wikipedia/commons/a/ab/A.jpg",
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/A.jpg/1920px-A.jpg",
    "https://images.metmuseum.org/CRDImages/ep/original/A.jpg",
    "https://images2.metmuseum.org/CRDImages/ep/original/A.jpg",
    "https://openaccess-cdn.clevelandart.org/1/1_print.jpg",
    "https://images-assets.nasa.gov/image/A/A~orig.jpg",
    "https://api.iconify.design/ph/rocket-fill.svg?width=512&height=512",
    "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/a/a_diff_2k.jpg",
  ])("%s", (address) => {
    expect(personPictures(undefined).may(new URL(address))).toBe(true)
  })

  it("still asks before a picture from anywhere else", () => {
    expect(personPictures(undefined).may(new URL("https://example.com/a.jpg"))).toBe(false)
    expect(personPictures(undefined).may(new URL("https://upload.wikimedia.org.example.com/a.jpg"))).toBe(false)
  })
})
