import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, rebuildOf, styles } from "../../../index.js"
import { character } from "./block.js"
import { outfitNames, poseNames, scriptOf, shots } from "../../../families/manga/index.js"

const neutral = styles.find(({ id }) => id === "neutral")!.theme
const size = formats[0]!.size

const tree = (props: object) => block("character", props, { theme: neutral, size, room: { w: 220, h: 400 } })
const refusal = (props: object) => {
  try {
    tree(props)
  } catch (error) {
    return (error as Error).message
  }
  return "accepted"
}
type Node = { readonly type?: string; readonly children?: readonly Node[] }
const shapes = (node: Node): number =>
  node.type === "shape" ? 1 : (node.children ?? []).reduce((sum, each) => sum + shapes(each), 0)

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
function laid(props: object, room: { readonly w: number; readonly h: number }) {
  const grown = doom.doomFromTree({
    theme: neutral,
    size,
    slides: [{ children: [block("character", props, { theme: neutral, size, room })] }],
  })
  const boxes = new Map<string, Box>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const name = doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "name") ?? ""
      if (!boxes.has(name)) boxes.set(name, own)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({})), { x: 0, y: 0 })
  return boxes
}

describe("the character's framing", () => {
  for (const room of [
    { w: 700, h: 1000 },
    { w: 1200, h: 700 },
    { w: 800, h: 800 },
  ])
    it(`keeps the head round and crops to the shot in a ${String(room.w)} by ${String(room.h)} box`, () => {
      const full = laid({ shot: "full" }, room)
      const bust = laid({ shot: "bust" }, room)
      const face = laid({ shot: "face" }, room)
      for (const boxes of [full, bust, face]) {
        expect(boxes.get("Character")).toMatchObject({ w: room.w, h: room.h })
        const head = boxes.get("Head")!
        expect(head.w / head.h).toBeGreaterThan(0.7)
        expect(head.w / head.h).toBeLessThan(1)
      }
      const height = (boxes: Map<string, Box>) => boxes.get("Head")!.h
      expect(height(bust)).toBeGreaterThan(height(full) * 2)
      expect(height(face)).toBeGreaterThan(height(bust))
      expect(height(face)).toBeGreaterThan(Math.min(room.w, room.h) * 0.3)
    })
})

describe("the character's smallest box", () => {
  const sizing = (props: object, room: { readonly w: number; readonly h: number }) =>
    (block("character", props, { theme: neutral, size, room }).props as { sizing: { minW: number; minH: number } })
      .sizing

  it.each(["face", "bust"] as const)("draws a %s shot in a box 100 px tall and keeps the head round", (shot) => {
    const room = { w: 90, h: 100 }
    expect(sizing({ shot }, room).minH).toBeLessThanOrEqual(room.h)
    expect(sizing({ shot }, room).minW).toBeLessThanOrEqual(room.w)
    const head = laid({ shot }, room).get("Head")!
    expect(head.w / head.h).toBeGreaterThan(0.7)
    expect(head.h).toBeGreaterThan(room.h * 0.3)
  })

  it.each(["waist", "knees", "full"] as const)(
    "draws a %s shot as a small figure 60 by 100 px, and no smaller",
    (shot) => {
      expect(sizing({ shot }, { w: 220, h: 400 })).toMatchObject({ minW: 60, minH: 100 })
      const room = { w: 60, h: 100 }
      const head = laid({ shot }, room).get("Head")!
      expect(head.w / head.h).toBeGreaterThan(0.7)
      expect(head.h).toBeGreaterThan(8)
    },
  )
})

describe("the character", () => {
  it("draws a standing teen from no props", () => {
    expect(shapes(tree({}))).toBeGreaterThan(20)
  })

  it("stays under its layer cap for every pose and shot", { timeout: 120_000 }, () => {
    const marks = ["blush", "sweat", "anger"]
    for (const pose of poseNames)
      expect(shapes(tree({ pose, view: { turn: 35 }, marks, with: "none" })), pose).toBeLessThanOrEqual(
        pose === "confessLetter" ? 160 : 120,
      )
    for (const shot of shots) expect(shapes(tree({ shot, view: { turn: -45 }, marks }))).toBeLessThanOrEqual(120)
  })

  for (const outfit of outfitNames)
    it(`stays under its layer cap in the ${outfit} outfit with a bun in every pose`, { timeout: 60_000 }, () => {
      for (const pose of poseNames)
        expect(
          shapes(
            tree({
              pose,
              look: { outfit, hair: "bun" },
              view: { turn: 35 },
              marks: ["blush", "sweat", "anger"],
              with: "none",
            }),
          ),
          `${outfit} ${pose}`,
        ).toBeLessThanOrEqual(pose === "confessLetter" ? 160 : 120)
    })

  it("puts a named prop in each hand and stays under its layer cap", { timeout: 60_000 }, () => {
    const names = (node: Node & { readonly name?: string }): string[] => [
      ...(node.name === undefined ? [] : [node.name]),
      ...(node.children ?? []).flatMap(names),
    ]
    const held = tree({ pose: "swordReady", holding: { right: "katana", left: "katana-sheath" } })
    expect(names(held)).toContain("Katana")
    expect(names(held)).toContain("Katana sheath")
    expect(names(tree({ pose: "swordReady" }))).not.toContain("Katana")
    for (const pose of ["stand", "walk", "run", "sit", "point", "swordReady"])
      for (const holding of [
        { right: "katana", left: "katana-sheath" },
        { right: "umbrella-open", left: "school-bag" },
      ])
        expect(
          shapes(tree({ pose, holding, look: { outfit: "school" }, marks: ["blush", "sweat"] })),
        ).toBeLessThanOrEqual(200)
    expect(refusal({ holding: { right: "lightsaber" } })).toMatch(
      /holding\.right "lightsaber" is not one of katana, katana-sheath/,
    )
    expect(refusal({ holding: { tail: "katana" } })).toMatch(/holding has no tail\. Its keys are left, right/)
  })

  it("refuses unknown names and lists the names it knows", () => {
    expect(refusal({ expression: "missing" })).toMatch(/neutral, smile, laugh, angry/)
    expect(refusal({ pose: "dance" })).toMatch(/stand \| walk \| run \| sit \| point/)
    expect(refusal({ look: { hair: "mohawk" } })).toMatch(/look\.hair "mohawk" is not one of bob, short, long/)
    expect(refusal({ pose: { joints: { tail: [0, 0, 0] } } })).toMatch(/joints pelvis, spine/)
    expect(refusal({ view: { turn: 400 } })).toMatch(/turn: -360 to 360/)
    expect(refusal({ pose: { name: "walk", joints: { rightShoulder: [80, 0, 20] }, hands: { right: "point" } } })).toBe(
      "accepted",
    )
  })

  it("refuses a joint bent past its range and names the joint and the range", () => {
    expect(refusal({ pose: { name: "kick", joints: { rightKnee: [30, 0, 0] } } })).toMatch(
      /rightKnee forward is 30 degrees and it bends from -160 to 0/,
    )
    expect(refusal({ pose: { name: "punch", joints: { rightElbow: [0, 0, 0] }, hands: { left: "peace" } } })).toBe(
      "accepted",
    )
  })

  it("dresses the elderly build in home clothes unless an outfit is named", () => {
    const elderly = laid({ look: { build: "elderly" } }, { w: 300, h: 600 })
    expect(elderly.has("Skirt")).toBe(false)
    expect(elderly.has("Button")).toBe(true)
    expect(laid({ look: { build: "elderly", outfit: "school" } }, { w: 300, h: 600 }).has("Skirt")).toBe(true)
    expect(laid({ look: { outfit: "home" } }, { w: 300, h: 600 }).has("Skirt")).toBe(false)
    expect(laid({}, { w: 300, h: 600 }).has("Skirt")).toBe(true)
  })

  it("draws a hands close-up with one umbrella in both hands in a small box", () => {
    const room = { w: 100, h: 100 }
    const props = { shot: "hands", pose: "holdBoth", holding: { right: "umbrella-open", left: "umbrella-open" } }
    expect(refusal(props)).toBe("accepted")
    const boxes = laid(props, room)
    expect(boxes.get("Right palm")!.w).toBeGreaterThan(room.w * 0.12)
    expect(boxes.get("Left palm")!.w).toBeGreaterThan(room.w * 0.12)
    const umbrellas = (all: Map<string, unknown>) => [...all.keys()].filter((name) => name.startsWith("Umbrella open"))
    const one = laid({ ...props, holding: { right: "umbrella-open" } }, room)
    expect(umbrellas(boxes).length).toBeGreaterThan(0)
    expect(umbrellas(boxes)).toHaveLength(umbrellas(one).length)
  })

  it("draws a rider on a bicycle from one pose name and swaps the vehicle with with", () => {
    const room = { w: 400, h: 400 }
    expect(laid({ pose: "ride" }, room).has("Front tyre")).toBe(true)
    expect(laid({ pose: "ride", with: "scooter" }, room).has("Leg shield")).toBe(true)
    expect(laid({ pose: "ride", with: "none" }, room).has("Front tyre")).toBe(false)
    expect(laid({ pose: "sitOn", with: "bench" }, room).has("Backrest")).toBe(true)
  })

  it("draws the pose's own thing when with names one the pose cannot use", () => {
    const room = { w: 400, h: 400 }
    expect(laid({ pose: "hug", with: "scooter" }, room)).toEqual(laid({ pose: "hug" }, room))
    expect(laid({ pose: "stand", with: "bicycle" }, room).has("Front tyre")).toBe(false)
    expect(refusal({ pose: "ride", with: "rocket" })).toMatch(/auto \| bicycle \| scooter/)
  })

  it("draws two people for a hug and a piggyback, the partner in the look it is given", { timeout: 60_000 }, () => {
    const count = (props: object) => shapes(tree(props) as Node)
    expect(count({ pose: "hug" })).toBeGreaterThan(count({ pose: "hug", with: "none" }) * 1.6)
    expect(count({ pose: "piggyback" })).toBeGreaterThan(count({ pose: "piggyback", with: "none" }) * 1.6)
    expect(JSON.stringify(tree({ pose: "hug", partner: { build: "adult", hair: "long" } }))).not.toBe(
      JSON.stringify(tree({ pose: "hug" })),
    )
    expect(refusal({ pose: "hug", partner: { hair: "mohawk" } })).toMatch(/partner\.hair "mohawk" is not one of/)
  })

  it(
    "lays a hand on a cheek, a shoulder or a hand, its own or a partner's, under its layer cap",
    { timeout: 60_000 },
    () => {
      const alone = shapes(tree({}))
      for (const touch of ["cheek", "shoulder", "hand"])
        expect(refusal({ touch, shot: "bust" }), touch).toBe("accepted")
      for (const touch of ["partnerCheek", "partnerShoulder", "partnerHand"])
        expect(shapes(tree({ touch, partner: { hair: "long" } })), touch).toBeGreaterThan(alone * 1.5)
      expect(refusal({ touch: "nose" })).toContain("partnerShoulder")
    },
  )

  it("stays under its layer cap for every pose that acts with a thing", { timeout: 120_000 }, () => {
    for (const pose of [
      "ride",
      "push",
      "fallOff",
      "sitOn",
      "carry",
      "shoulderBag",
      "piggyback",
      "hug",
      "holdHands",
      "confessLetter",
    ])
      for (const turn of [-45, 0, 45, 90])
        expect(refusal({ pose, view: { turn } }), `${pose} at ${String(turn)}`).toBe("accepted")
    for (const vehicle of ["scooter", "motorbike"])
      expect(refusal({ pose: "ride", with: vehicle, view: { turn: 45 } })).toBe("accepted")
  })

  it("draws a sword fight between two people in one call", { timeout: 120_000 }, () => {
    const named = (props: object) => JSON.stringify(tree(props))
    for (const pose of ["clash", "parry", "lunge"])
      for (const blade of ["katana", "sword"])
        for (const turn of [-45, 45, 90])
          expect(refusal({ pose, with: blade, view: { turn } }), `${pose} ${blade} at ${String(turn)}`).toBe("accepted")
    expect(named({ pose: "clash" })).toMatch(/Katana/)
    expect(named({ pose: "clash", with: "sword" })).toMatch(/Western sword/)
    expect(named({ pose: "lunge" })).not.toMatch(/Katana/)
    const count = (props: object) => shapes(tree(props) as Node)
    expect(count({ pose: "clash" })).toBeGreaterThan(count({ pose: "clash", with: "none" }) * 1.6)
  })

  it("keeps its box when an update changes the expression and pose", () => {
    const first = tree({ expression: "smile", pose: "walk" })
    const next = tree({ expression: "angry", pose: "point" })
    expect(JSON.stringify(next)).not.toEqual(JSON.stringify(first))
    const box = (node: unknown) => JSON.stringify(node).match(/"box":\{[^}]*\}/)?.[0]
    expect(box(next)).toEqual(box(first))
    expect(box(first)).toMatch(/"w":220,"h":400/)
  })
})

describe("a character an agent names in its own words", () => {
  it("reads a synonym of an expression or a held prop as the one it stands for", () => {
    const read = (props: object) => character.propsOf(props) as Record<string, unknown>
    for (const [said, meant] of [
      ["happy", "smile"],
      ["shy", "embarrassed"],
      ["nervous", "worried"],
      ["calm", "neutral"],
      ["laughing", "laugh"],
      ["amazed", "surprised"],
      ["gentle", "smile"],
    ])
      expect(read({ expression: said }).expression).toBe(meant)
    expect(JSON.stringify(tree({ holding: { right: "umbrella" } }))).toBe(
      JSON.stringify(tree({ holding: { right: "umbrella-open" } })),
    )
  })

  it("draws a fall as the one falling pose, named alone or in a pose object", () => {
    expect(JSON.stringify(tree({ pose: "fall" }))).toBe(JSON.stringify(tree({ pose: "fallBack" })))
    expect(JSON.stringify(tree({ pose: { name: "fall", hands: { right: "fist" } } }))).toBe(
      JSON.stringify(tree({ pose: { name: "fallBack", hands: { right: "fist" } } })),
    )
  })

  it("takes a sword lunge as a pose", () => {
    expect(poseNames).toContain("lunge")
    expect(refusal({ pose: "lunge", holding: { right: "katana" } })).toBe("accepted")
  })

  it("names the one look key that is wrong and the outfits it takes", () => {
    expect(refusal({ look: { build: "adult", outfit: "spacesuit" } })).toMatch(
      /^character: look\.outfit "spacesuit" is not one of school, schoolboy, gakuran, casual/u,
    )
  })

  it("draws every look the bench agents were refused", () => {
    for (const look of [
      { hair: "long", outfit: "coat" },
      { hair: "short", outfit: "coat" },
      { hair: "ponytail", outfit: "office" },
      { hair: "bob", outfit: "jumpsuit" },
      { hair: "short", outfit: "blazer" },
      { hair: "short", outfit: "suit" },
      { hair: "bun", outfit: "casual" },
    ])
      expect(refusal({ look }), JSON.stringify(look)).toBe("accepted")
  })

  it("draws a dress, a flight suit, a kimono, an ao dai and a worn helmet", () => {
    for (const look of [
      { outfit: "dress" },
      { outfit: "flightSuit", headwear: "helmet" },
      { outfit: "kimono", hair: "bun" },
      { outfit: "aoDai", hair: "long" },
      { build: "adult", headwear: "helmet" },
    ])
      expect(refusal({ look, view: { turn: 35 } }), JSON.stringify(look)).toBe("accepted")
    const names = JSON.stringify(tree({ look: { headwear: "helmet" } }))
    expect(names).toContain('"name":"Helmet"')
    expect(JSON.stringify(tree({ look: { outfit: "yukata" } }))).toBe(
      JSON.stringify(tree({ look: { outfit: "kimono" } })),
    )
  })

  it("tells the nearest look for a value it lacks instead of refusing in place", () => {
    const near = character.props.look.near!
    expect(near({ outfit: "Flight Suit", hair: "bob" }, "look")).toEqual({
      value: { outfit: "flightSuit", hair: "bob" },
      notes: [
        expect.stringMatching(/^look\.outfit "Flight Suit" is drawn as "flightSuit"\. look\.outfit takes school, /u),
      ],
    })
    expect(near({ outfit: "red sundress" }, "look")?.value).toEqual({ outfit: "dress" })
    expect(near({ outfit: "pilot suit" }, "look")?.value).toEqual({ outfit: "flightSuit" })
    expect(near({ outfit: "boys' uniform" }, "look")?.value).toEqual({ outfit: "schoolboy" })
    expect(near({ outfit: "male school uniform" }, "look")?.value).toEqual({ outfit: "schoolboy" })
    expect(near({ outfit: "black uniform" }, "look")?.value).toEqual({ outfit: "gakuran" })
    expect(near({ outfit: "stand collar" }, "look")?.value).toEqual({ outfit: "gakuran" })
    expect(near({ hair: "zigzag" }, "look")).toEqual({
      value: {},
      notes: [expect.stringMatching(/^look\.hair "zigzag" is left out, so the default draws\./u)],
    })
    expect(near({ outfit: "business", hair: "bun" }, "look")).toBeUndefined()
    expect(character.props.holding.near!({ left: "helmet" }, "holding")?.notes[0]).toMatch(/headwear: "helmet"/u)
  })

  it("reads a plain word for an outfit or a hair style as the one it stands for", () => {
    for (const [key, said, meant] of [
      ["outfit", "business", "suit"],
      ["outfit", "jacket", "blazer"],
      ["outfit", "overalls", "jumpsuit"],
      ["outfit", "overcoat", "coat"],
      ["hair", "topknot", "bun"],
    ] as const)
      expect(JSON.stringify(tree({ look: { [key]: said } })), said).toBe(
        JSON.stringify(tree({ look: { [key]: meant } })),
      )
  })
})

describe("a cast name", () => {
  const pathsOf = (node: Node): string => JSON.stringify(node.children)

  it("draws the look its name stands for, the same each time", () => {
    expect(pathsOf(tree({ look: "Mai" }))).toBe(pathsOf(tree({ look: "Mai" })))
    expect(pathsOf(tree({ look: "Mai" }))).not.toBe(pathsOf(tree({ look: "Kenji" })))
  })

  it("draws a named look as the same look without its name", () => {
    const look = { build: "adult", hair: "long", outfit: "coat" }
    expect(pathsOf(tree({ look: { name: "Mai", ...look } }))).toBe(pathsOf(tree({ look })))
    expect(pathsOf(tree({ pose: "hug", partner: { name: "Kenji", hair: "short" } }))).toBe(
      pathsOf(tree({ pose: "hug", partner: { hair: "short" } })),
    )
  })

  it("refuses a name that is not one short line", () => {
    expect(refusal({ look: "" })).not.toBe("accepted")
    expect(refusal({ look: { name: "a\nb" } })).not.toBe("accepted")
    expect(refusal({ look: "Tuấn" })).toBe("accepted")
  })

  it("gives a new name hair unlike the cast it joins, and tells alike looks apart", () => {
    const cast = character.props.look.cast!
    const mai = cast.fresh("Mai", [])
    expect(cast.fresh("Mai", [mai])).not.toEqual(mai)
    expect(cast.alike(cast.fresh("Mai", [mai]), mai)).toEqual([])
    expect(cast.alike({ hair: "long" }, { hair: "long", eyes: "sharp" })).toEqual([
      "build",
      "hair",
      "outfit",
      "hairInk",
      "face",
    ])
    expect(cast.alike({ build: "elderly" }, { build: "elderly", outfit: "home" })).toHaveLength(5)
    expect(cast.alike({ face: "sharp" }, { face: "soft" })).toEqual([])
  })

  it("names a face on the look", () => {
    expect(character.props.look.accepts({ face: "sharp" })).toBe(true)
    expect(character.props.look.accepts({ face: "round" })).toBe(false)
    expect(character.props.look.type).toContain(
      "face?: plain | soft | sharp | bold | long | young | lean | broad | fine",
    )
    expect(character.guidance).toContain("which face")
  })

  it("paints a colour script on a face, a bust, an eye crop and a mouth crop", () => {
    for (const shot of ["face", "bust", "eyes", "mouth"] as const)
      expect(shapes(tree({ light: "dusk", shot })), shot).toBeLessThanOrEqual(168)
  })

  it("shades a colour eye or mouth crop at bust detail, so the crop draws no more path than the bust", () => {
    const room = { w: 400, h: 220 }
    const points = (shot: string) =>
      [
        ...JSON.stringify(block("character", { light: "gate", shot }, { theme: neutral, size, room })).matchAll(
          /"d":"([^"]*)"/g,
        ),
      ]
        .map(([, d]) => d!.match(/[MLCQ]/g)?.length ?? 0)
        .reduce((sum, count) => sum + count, 0)
    const bust = points("bust")
    for (const shot of ["eyes", "mouth"]) expect(points(shot), shot).toBeLessThanOrEqual(bust)
  })

  it("paints a colour script, and a redraw to a number puts the ink back", () => {
    const rain = scriptOf("rain")
    const room = { w: 220, h: 400 }
    const deck = { theme: neutral, size, room }
    const drawn = block("character", { light: "rain" }, deck)
    const origin = (drawn.props as doom.Props).origin
    if (origin === undefined) throw new Error("character root has no origin")
    const { base, next } = rebuildOf(origin, { light: 45 }, deck)
    expect(JSON.stringify(base)).toContain(rain.rim)
    expect(JSON.stringify(next)).not.toContain(rain.rim)
    expect(JSON.stringify(block("character", { light: 45 }, deck))).not.toContain(rain.rim)
    expect(character.props.light.accepts("rain")).toBe(true)
    expect(character.props.light.accepts("ink")).toBe(false)
  })
})
