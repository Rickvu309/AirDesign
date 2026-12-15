import { describe, expect, it } from "vitest"

import { assignPeep } from "./index.js"

const none = { pose: [], hair: [], face: [], clothes: [], skin: [], hairInk: [] }

describe("peep variety", () => {
  it("starts an omitted peep on the neutral stand", () => {
    const first = assignPeep(0, {}, none)
    expect(first.props).toMatchObject({
      pose: "stand-easing",
      hair: "short",
      face: "smile",
      clothes: "coral",
      skin: "warm",
      hairInk: "brown",
    })
    expect(first.note).toBe(
      "This peep draws pose stand-easing, hair short, face smile, clothes coral, skin warm and hairInk brown.",
    )
  })

  it("gives the next omitted peep a different pose, hair, face and clothes", () => {
    const second = assignPeep(
      1,
      {},
      {
        pose: ["stand-easing"],
        hair: ["short"],
        face: ["smile"],
        clothes: ["coral"],
        skin: ["warm"],
        hairInk: ["brown"],
      },
    )
    expect(second.props).toMatchObject({
      pose: "stand-crossed-arms",
      hair: "afro",
      face: "calm",
      clothes: "teal",
      skin: "deep",
      hairInk: "black",
    })
    expect(second.note).toContain("pose stand-crossed-arms")
    expect(second.note).toContain("clothes teal")
  })

  it("keeps an explicit pose, hair and face, and still names what it filled", () => {
    const filled = assignPeep(
      1,
      { pose: "stand-shirt", hair: "bun", face: "serious", beard: "goatee" },
      {
        pose: ["stand-easing"],
        hair: ["short"],
        face: ["smile"],
        clothes: ["coral"],
        skin: ["warm"],
        hairInk: ["brown"],
      },
    )
    expect(filled.props.pose).toBe("stand-shirt")
    expect(filled.props.hair).toBe("bun")
    expect(filled.props.face).toBe("serious")
    expect(filled.props.beard).toBe("goatee")
    expect(filled.props.clothes).toBe("teal")
    expect(filled.note).toBe("This peep draws clothes teal, skin deep and hairInk black.")
  })

  it("treats a pose alias already on the slide as that pose", () => {
    const filled = assignPeep(0, {}, { ...none, pose: ["standing"] })
    expect(filled.props.pose).toBe("stand-crossed-arms")
  })

  it("wraps once every pose in the rotation is on the slide", () => {
    const used = [
      "stand-easing",
      "stand-crossed-arms",
      "stand-blazer",
      "stand-walking",
      "sit-mid",
      "stand-pointing-finger",
      "sit-hands-back",
      "stand-resting",
      "sit-crossed-legs",
      "stand-dancer",
      "bust-tee",
      "sit-bike",
    ]
    expect(assignPeep(0, {}, { ...none, pose: used }).props.pose).toBe("stand-easing")
  })

  it("says nothing when every varied field was chosen", () => {
    const asked = {
      pose: "sit-bike",
      hair: "bun",
      face: "serious",
      clothes: "navy",
      skin: "deep",
      hairInk: "black",
    }
    expect(assignPeep(3, asked, none)).toEqual({ props: asked, note: undefined })
  })
})
