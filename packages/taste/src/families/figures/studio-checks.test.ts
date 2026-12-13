import { describe, expect, it } from "vitest"

import { readStudio } from "./studio-scene.js"
import { studioRead } from "./studio-checks.js"

type Part = { name: string; material: string; shape: Record<string, unknown>; at?: number[]; [key: string]: unknown }

const materials = [
  { name: "Steel", finish: "steel" },
  { name: "Black", finish: "rubber" },
  { name: "Glass", finish: "glass" },
]

const scene = (parts: readonly Part[], more: Record<string, unknown> = {}) => ({
  camera: { azimuth: 35, elevation: 25 },
  studio: { materials },
  parts,
  ...more,
})

const said = (raw: ReturnType<typeof scene> & { pose?: unknown }) => {
  const read = readStudio(raw)
  return studioRead(
    read,
    read,
    raw.parts.map(({ shape }) => String(shape.kind)),
  ).geometry.map(({ code, says }) => `${code}: ${says}`)
}

const base: Part = {
  name: "Base",
  material: "Black",
  shape: { kind: "cylinder", radius: 40, height: 10 },
  at: [0, 0, 5],
}
const body: Part = {
  name: "Body",
  material: "Steel",
  shape: { kind: "cylinder", radius: 34, height: 60 },
  at: [0, 0, 40],
}
const lid = (z: number): Part => ({
  name: "Lid",
  material: "Steel",
  shape: { kind: "cylinder", radius: 36, height: 4 },
  at: [0, 0, z],
})
const knob = (z: number): Part => ({
  name: "Knob",
  material: "Black",
  shape: { kind: "sphere", radius: 5 },
  at: [0, 0, z],
})

describe("studio checks", () => {
  it("names a lid that hovers above its canister and the move that seats it", () => {
    const found = said(scene([base, body, lid(80), knob(86)]))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatch(
      /^figure-floating: "Lid", "Knob" touch no other part and not the ground, so they float [\d.]+ from the nearest part\. Move them by \[0, 0, -[\d.]+\]/,
    )
  })

  it("stays quiet once the lid sits on the canister", () => {
    expect(said(scene([base, body, lid(72), knob(78)]))).toEqual([])
  })

  it("names a spout buried inside an opaque body and the way out", () => {
    const spout: Part = {
      name: "Spout",
      material: "Steel",
      shape: { kind: "cylinder", radius: 4, height: 24 },
      at: [0, 0, 40],
      rotate: [0, 90, 0],
    }
    expect(said(scene([base, body, lid(72), spout]))).toEqual([
      expect.stringMatching(
        /^figure-buried: "Spout" sits 100% inside "Body", an opaque part, so the reader cannot see it\. Move "Spout" along [+-]x by 34 so half of it stands out/,
      ),
    ])
  })

  it("stays quiet on a spout that runs out through the wall", () => {
    const spout: Part = {
      name: "Spout",
      material: "Steel",
      shape: { kind: "cylinder", radius: 4, height: 24 },
      at: [36, 0, 40],
      rotate: [0, 90, 0],
    }
    expect(said(scene([base, body, lid(72), spout]))).toEqual([])
  })

  it("stays quiet on a ring of balls held between two races", () => {
    expect(
      said(
        scene([
          {
            name: "Outer race",
            material: "Steel",
            shape: { kind: "cylinder", radius: 30, bore: 24, height: 8 },
            at: [0, 0, 4],
          },
          {
            name: "Inner race",
            material: "Steel",
            shape: { kind: "cylinder", radius: 16, bore: 8, height: 8 },
            at: [0, 0, 4],
          },
          {
            name: "Ball",
            material: "Steel",
            shape: { kind: "sphere", radius: 4 },
            at: [20, 0, 4],
            repeat: { count: 8, turn: 45 },
          },
        ]),
      ),
    ).toEqual([])
  })

  it("stays quiet on a plant under a glass dome and a dial under a watch glass", () => {
    expect(
      said(
        scene([
          { name: "Plinth", material: "Black", shape: { kind: "cylinder", radius: 30, height: 6 }, at: [0, 0, 3] },
          {
            name: "Dome",
            material: "Glass",
            shape: { kind: "sphere", radius: 26, sweep: 180 },
            at: [0, 0, 6],
            rotate: [-90, 0, 0],
          },
          { name: "Stem", material: "Black", shape: { kind: "cylinder", radius: 1, height: 14 }, at: [0, 0, 13] },
          { name: "Leaf", material: "Steel", shape: { kind: "sphere", radius: 4 }, at: [0, 0, 22] },
        ]),
      ),
    ).toEqual([])
    expect(
      said(
        scene([
          {
            name: "Case",
            material: "Steel",
            shape: { kind: "cylinder", radius: 20, bore: 17, height: 8 },
            at: [0, 0, 4],
          },
          { name: "Back", material: "Steel", shape: { kind: "cylinder", radius: 17, height: 2 }, at: [0, 0, 1] },
          { name: "Dial", material: "Black", shape: { kind: "cylinder", radius: 17, height: 1 }, at: [0, 0, 2.5] },
          {
            name: "Crystal",
            material: "Glass",
            shape: { kind: "cylinder", radius: 17, height: 1.5 },
            at: [0, 0, 7.25],
          },
        ]),
      ),
    ).toEqual([])
  })

  it("reads an exploded view in its assembled pose", () => {
    const exploded = scene([base, body, { ...lid(72), group: "Top" }, { ...knob(78), group: "Top" }], {
      groups: [{ name: "Top", apart: [0, 0, 40] }],
      pose: { apart: 1 },
    })
    expect(said({ ...exploded, pose: { apart: 0 } })).toEqual([])
  })

  it("lets a free fish swim and a flow arrow float, and holds a coil on its core", () => {
    expect(
      said(
        scene([
          { name: "Body", material: "Steel", shape: { kind: "sphere", radius: 10 }, scale: [3, 1, 1.2] },
          { name: "Fin", material: "Black", shape: { kind: "box", size: [8, 1, 6] }, at: [-4, 0, 14] },
          {
            name: "Flow",
            material: "Black",
            shape: {
              kind: "tube",
              points: [
                [-30, 30, 0],
                [30, 30, 0],
              ],
              radius: 0.8,
            },
          },
          {
            name: "Flow tip",
            material: "Black",
            shape: {
              kind: "lathe",
              profile: [
                [0, 0],
                [0, 2],
                [4, 0],
              ],
            },
            at: [30, 30, 0],
            rotate: [0, 90, 0],
          },
        ]),
      ),
    ).toEqual([])
    expect(
      said(
        scene([
          { name: "Core", material: "Steel", shape: { kind: "cylinder", radius: 6, height: 40 }, at: [0, 0, 20] },
          {
            name: "Coil",
            material: "Black",
            shape: { kind: "helix", radius: 6.6, tube: 0.6, height: 30, turns: 12 },
            at: [0, 0, 5],
          },
        ]),
      ),
    ).toEqual([])
  })

  it("lets two exhibits stand side by side without a shared floor", () => {
    expect(
      said(
        scene([
          base,
          body,
          lid(72),
          { name: "Gear", material: "Steel", shape: { kind: "cylinder", radius: 20, height: 10 }, at: [80, 80, 40] },
        ]),
      ),
    ).toEqual([])
  })

  it("stays quiet when a pinned socket is drawn a little way out of its ball", () => {
    expect(
      said(
        scene(
          [
            { name: "Socket", material: "Steel", shape: { kind: "box", size: [40, 24, 24] } },
            { name: "Ball", material: "Steel", shape: { kind: "box", size: [12, 100, 12] }, at: [36, 40, 0] },
          ],
          {
            camera: { azimuth: 0, elevation: 10 },
            studio: { materials, ground: 0 },
            pins: [
              { on: "Socket", label: "Socket" },
              { on: "Ball", label: "Ball" },
            ],
          },
        ),
      ),
    ).toEqual([])
  })

  it("still names a thin pinned axle that stands clear of its hub", () => {
    expect(
      said(
        scene(
          [
            { name: "Hub", material: "Steel", shape: { kind: "box", size: [20, 40, 20] }, at: [0, 10, 0] },
            {
              name: "Axle",
              material: "Steel",
              shape: { kind: "cylinder", radius: 4, height: 20 },
              at: [40, 10, 0],
              rotate: [0, 90, 0],
            },
          ],
          {
            camera: { azimuth: 0, elevation: 10 },
            studio: { materials, ground: 0 },
            pins: [
              { on: "Hub", label: "Hub" },
              { on: "Axle", label: "Axle" },
            ],
          },
        ),
      ),
    ).toEqual([expect.stringMatching(/^figure-floating: "Axle"/)])
  })

  it("stays quiet on a rotor seated in the gap between two poles", () => {
    const pole = (name: string, x: number): Part => ({
      name,
      material: "Steel",
      shape: { kind: "box", size: [20, 80, 30] },
      at: [x, 20, 0],
    })
    expect(
      said(
        scene(
          [
            pole("North", -45),
            pole("South", 45),
            { name: "Axle", material: "Black", shape: { kind: "box", size: [24, 8, 8] } },
            { name: "Post", material: "Black", shape: { kind: "box", size: [4, 44, 40] }, at: [0, 20, 10] },
            { name: "Lead", material: "Black", shape: { kind: "box", size: [100, 6, 6] }, at: [0, 38, 30] },
          ],
          {
            camera: { azimuth: 0, elevation: 10 },
            studio: { materials, ground: 0.15 },
          },
        ),
      ),
    ).toEqual([])
  })

  it("still names a thick part whose gap is the one in front of it", () => {
    const slab = (name: string, x: number): Part => ({
      name,
      material: "Steel",
      shape: { kind: "box", size: [8, 40, 40] },
      at: [x, 10, 0],
    })
    expect(
      said(
        scene(
          [
            slab("Upper", -20),
            slab("Lower", 20),
            { name: "Palisade", material: "Black", shape: { kind: "box", size: [24, 16, 16] } },
          ],
          { camera: { azimuth: 0, elevation: 10 }, studio: { materials, ground: 0 } },
        ),
      ),
    ).toEqual([expect.stringMatching(/^figure-floating: "Palisade"/)])
  })

  it("still names a short mullion whose gap is wider than the mullion", () => {
    const wall = (name: string, x: number): Part => ({
      name,
      material: "Steel",
      shape: { kind: "box", size: [8, 40, 40] },
      at: [x, 10, 0],
    })
    expect(
      said(
        scene(
          [
            wall("Left", -40),
            wall("Right", 40),
            { name: "Mullion", material: "Black", shape: { kind: "box", size: [6, 16, 16] } },
          ],
          { camera: { azimuth: 0, elevation: 10 }, studio: { materials, ground: 0 } },
        ),
      ),
    ).toEqual([expect.stringMatching(/^figure-floating: "Mullion"/)])
  })

  it("still names a pinned lid that hovers above its canister", () => {
    expect(
      said(
        scene([base, body, lid(80), knob(86)], {
          studio: { materials, ground: 0 },
          pins: [
            { on: "Lid", label: "Lid" },
            { on: "Knob", label: "Knob" },
          ],
        }),
      ),
    ).toEqual([
      expect.stringMatching(
        /^figure-floating: "Lid", "Knob" touch no other part and not the ground, so they float [\d.]+ from the nearest part\. Move them by \[0, 0, -[\d.]+\]/,
      ),
    ])
  })

  const rounded = (w: number, h: number, c: number) =>
    [0, 90, 180, 270].flatMap((start, corner) =>
      Array.from({ length: 6 }, (_, i) => {
        const a = ((start + 15 * i) * Math.PI) / 180
        const sx = corner === 0 || corner === 3 ? 1 : -1,
          sy = corner < 2 ? 1 : -1
        return [sx * (w / 2 - c) + c * Math.cos(a), sy * (h / 2 - c) + c * Math.sin(a)]
      }),
    )
  const phone = (plate: number, yaw: number): Part[] => {
    const turn = (yaw * Math.PI) / 180
    const at = (depth: number) => [depth * Math.sin(turn), -depth * Math.cos(turn), 75]
    const sheet = (name: string, depth: number): Part => ({
      name,
      material: "Black",
      shape: { kind: "extrude", outline: rounded(70.2, 146.2, 10.4), height: 0.6, bevel: 0.3 },
      rotate: [90, 0, yaw],
      at: at(depth),
    })
    return [
      {
        name: "Frame",
        material: "Steel",
        shape: { kind: "extrude", outline: rounded(71.5, 147.6, 11), height: 7.4, bevel: 1.6 },
        rotate: [90, 0, yaw],
        at: at(0),
      },
      sheet("Back", -plate),
      sheet("Screen", plate),
    ]
  }

  it.each([0, 30, 210, 315])("stays quiet on plates seated in a phone standing at %i degrees", (yaw) => {
    expect(said(scene(phone(3.5, yaw)))).toEqual([])
    expect(said(scene(phone(3.4, yaw)))).toEqual([])
  })

  it("still names plates sunk inside a standing phone", () => {
    expect(said(scene(phone(2.9, 210)))).toEqual([
      expect.stringMatching(/^figure-buried: "Back" sits 100% inside "Frame".* Move "Back" along [+-]z by 73 so half/),
      expect.stringMatching(
        /^figure-buried: "Screen" sits 100% inside "Frame".* Move "Screen" along [+-]z by 73 so half/,
      ),
    ])
  })

  it("names a finite move for the copy of a repeated part that is buried", () => {
    expect(
      said(
        scene([
          { name: "Block", material: "Steel", shape: { kind: "box", size: [60, 60, 60] }, at: [0, 0, 30] },
          {
            name: "Bolt",
            material: "Black",
            shape: { kind: "cylinder", radius: 3, height: 20 },
            at: [0, -80, 10],
            repeat: { count: 2, step: [0, 80, 10] },
          },
        ]),
      ),
    ).toEqual([
      expect.stringMatching(/^figure-buried: "Bolt" sits 100% inside "Block".* Move "Bolt" along [+-]z by 20 so half/),
    ])
  })

  it("sees what shows through glass where a pin's dot lands", () => {
    const jar = readStudio(
      scene(
        [
          { name: "Jar", material: "Glass", shape: { kind: "cylinder", radius: 30, height: 60 }, at: [0, 0, 30] },
          { name: "Jam", material: "Black", shape: { kind: "cylinder", radius: 29.9, height: 59.9 }, at: [0, 0, 30] },
        ],
        {
          pins: [
            { on: "Jar", label: "Glass jar" },
            { on: "Jam", label: "Jam" },
          ],
        },
      ),
    )
    expect(studioRead(jar, jar, []).view.pins.map(({ on, behind }) => [on, behind])).toEqual([
      ["Jar", "Jam"],
      ["Jam", undefined],
    ])
  })
})
