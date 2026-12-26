import { Matrix4, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { framesIn, type Shot } from "../film.js"
import { sampleActor, sampleShot } from "../testing/sample-film.js"
import { cameraOf } from "./camera.js"
import { clothOf } from "./cloth.js"
import { type Room, spaceOf } from "./hang.js"
import { layoutOf } from "./layout.js"
import { letterIn, standsFor } from "./letter.js"
import { piecesOf } from "./pieces.js"
import { signFor } from "./small-words.js"
import { beatsOf, cutsOf, lookAt, planOf } from "./plan.js"
import { strandsIn, wayOf } from "./strands.js"

const [pink, cream, white, rose, sky, milk, orange, amber, yellow] = [
  "f28a92",
  "fff3ee",
  "ffffff",
  "c3123a",
  "86bee8",
  "fffaf0",
  "ff6a00",
  "ffb01a",
  "ffcf1a",
].map((value) => `#${value}`) as [string, string, string, string, string, string, string, string, string]

const tempo = { bpm: 131, fps: 24 }
const second = tempo.bpm / 60

type Props = NonNullable<Shot["set"]>["props"]
const posterShot = (props: Props = {}, thrown = 0, changes: Partial<Shot> = {}): Shot =>
  sampleShot({
    beats: 16,
    actors: [sampleActor(), ...Array.from({ length: thrown }, (_, at) => sampleActor({ cast: `petal-${String(at)}` }))],
    ground: pink,
    word: { text: "Skin", place: "behind", size: 1, ink: cream },
    set: { name: "poster", props },
    ...changes,
  })

const bottle = { half: 3.4, tall: 21 }

function roomFor(shot: Shot): Room {
  const plan = planOf(shot)
  const beats = beatsOf(shot)
  const home = new Vector3(6, -1, 0)
  const eye = cameraOf({ ...bottle, home }, beats, [], shot.beats, 16 / 9)
  return {
    ...bottle,
    plan,
    home,
    come: beats.come / second,
    stop: beats.stop / second,
    sun: new Vector3(-70, 62, 78),
    glide: Array.from({ length: 13 }, (_, at) =>
      eye(beats.stop + 1 + (at / 12) * (beats.go - beats.stop - 1)).at.sub(home),
    ),
    small: { left: 10, low: 12, right: 24, high: 15 },
  }
}

describe("what a shot says about its poster", () => {
  it("reads the word, the wall and the ink from the shot, and works out the rest", () => {
    const plan = planOf(posterShot())
    expect(plan).toMatchObject({ word: "SKIN", letter: null, throws: "fabric", arrives: "cover", lands: "product" })
    expect(plan.looks).toHaveLength(1)
    expect(plan.looks[0]).toMatchObject({ wall: pink, letters: cream, small: cream })
    expect(plan.small).toEqual([])
  })

  it("throws the other photos in pieces, and lands one of them", () => {
    expect(planOf(posterShot({}, 3))).toMatchObject({ throws: "pieces", arrives: "swirl", lands: "piece", thin: false })
    expect(planOf(posterShot({ lands: "none", arrives: "fall" }, 3))).toMatchObject({ lands: "none", arrives: "fall" })
  })

  it("counts a value it does not know as left out, as when a template replaces every text", () => {
    const text = "Lorem ipsum"
    const odd = {
      throws: text,
      arrives: text,
      lands: text,
      colors: text,
      small: text,
      look2: text,
      letter: text,
      many: -4,
    }
    expect(planOf(posterShot(odd))).toEqual({ ...planOf(posterShot()), many: 1 })
    expect(planOf(posterShot({ throws: "pieces" })).throws).toBe("fabric")
  })

  it("keeps the accents of a Vietnamese word, and cuts a long line between words", () => {
    const written = (text: string) =>
      planOf(posterShot({}, 0, { word: { text, place: "none", size: 1, ink: white } })).word
    expect(written(" bền ")).toBe("BỀN")
    expect(written("extraordinary")).toBe("EXTRAORDINARY")
    expect(written("new  skin care cream")).toBe("NEW SKIN CARE")
    expect(written("  ")).toBe("")
  })

  it("reads colours by name, short and long, and passes over other words", () => {
    const { looks } = planOf(posterShot({ colors: `${rose} gold and #${"0".repeat(3)}` }))
    expect(looks[0].thrown).toEqual([rose, "gold", `#${"0".repeat(3)}`])
    expect(planOf(posterShot({ colors: "rgb(196 42 30) rgb(1,2,3) rgb(,,)" })).looks[0].thrown).toEqual([
      "rgb(196, 42, 30)",
      "rgb(1, 2, 3)",
    ])
  })

  it("reads the further colours of a range", () => {
    const { looks } = planOf(
      posterShot({
        colors: rose,
        look2: `wall ${sky} letters ${milk} throws ${orange} ${amber}`,
        look3: "rgb(16, 16, 16)",
      }),
    )
    expect(looks.slice(1)).toEqual([
      { wall: sky, letters: milk, small: milk, thrown: [orange, amber] },
      { wall: "rgb(16, 16, 16)", letters: cream, small: cream, thrown: [rose] },
    ])
  })
})

describe("when time stops", () => {
  it("stops and lets go on the shot's own beats, with room for the landing", () => {
    expect(beatsOf({ beats: 16 })).toMatchObject({ clear: 2, stop: 5, go: 10, back: 11.5, land: 12.5 })
    expect(beatsOf({ beats: 13, freeze: 4, thaw: 8.5 })).toMatchObject({ stop: 4, go: 8.5, land: 11 })
    for (const beats of [8, 12, 24])
      for (const freeze of [0, beats / 2, beats]) {
        const at = beatsOf({ beats, freeze, thaw: freeze })
        expect(at.come).toBeGreaterThan(0)
        expect(at.stop).toBeGreaterThan(at.clear)
        expect(at.go).toBeGreaterThan(at.stop)
        expect(at.land).toBeLessThan(beats)
      }
  })

  it("moves the camera without a jump, however short the stop", () => {
    for (const beats of [8, 10, 13, 16]) {
      const eye = cameraOf({ ...bottle, home: new Vector3() }, beatsOf({ beats }), [], beats, 16 / 9)
      const places = Array.from({ length: beats * 11 }, (_, frame) => eye(frame / 11).at)
      const steps = places.slice(1).map((at, frame) => at.distanceTo(places[frame]!))
      expect(Math.max(...steps), `${String(beats)} beats`).toBeLessThan(10)
    }
  })

  it("changes colour between two frames, never inside one, and comes home with the release", () => {
    const shot = posterShot({ look2: sky, look3: yellow })
    const cuts = cutsOf(planOf(shot), beatsOf(shot), tempo)
    for (const cut of cuts) expect(framesIn(tempo, cut)).toBeCloseTo(Math.round(framesIn(tempo, cut)), 6)
    expect(
      [4, cuts[0]!, cuts[1]! - 0.1, cuts[1]!, cuts[2]! - 0.1, cuts[2]!, 15].map((beat) => lookAt(cuts, beat)),
    ).toEqual([0, 1, 1, 2, 2, 0, 0])
    expect(cutsOf(planOf(posterShot()), beatsOf(shot), tempo)).toEqual([])
  })
})

describe("what hangs in the air", () => {
  const places = (shot: Shot, time: number, since = 0) => {
    const { all, pose } = piecesOf(roomFor(shot), { at: new Vector3(-4, 14, -12), after: 1.15 })
    const at: Vector3[] = []
    pose(time, since, (place, index) => (at[index] = new Vector3().setFromMatrixPosition(place)), new Matrix4())
    return { all, at }
  }

  it("ends in the same picture however it came, and starts out of the frame", () => {
    const [swirl, fall, burst] = ["swirl", "fall", "burst"].map((arrives) => {
      const shot = posterShot({ arrives, thin: true }, 2)
      const { come, stop } = roomFor(shot)
      return { from: places(shot, come).at, hung: places(shot, stop).at }
    })
    for (const other of [fall!, burst!])
      other.hung.forEach((at, index) => {
        expect(at.distanceTo(swirl!.hung[index]!)).toBeLessThan(1e-6)
      })
    expect(Math.min(...fall!.from.map(({ y }) => y))).toBeGreaterThan(20)
    expect(Math.max(...burst!.from.map(({ x, y }) => Math.hypot(x, y)).slice(0, 9))).toBeLessThan(4)
  })

  it("leaves the lens its way and the small words their wall", () => {
    const shot = posterShot({ thin: true }, 2)
    const room = roomFor(shot)
    const unit = (room.plan.piece * room.tall) / 2
    const { all } = places(shot, room.stop)
    const { blocks, hides } = spaceOf(room)
    const thrown = all.filter(({ along }) => along !== null)
    expect(thrown.length).toBeGreaterThan(100)
    for (const { hangs } of thrown) expect(blocks(hangs, unit) || hides(hangs, unit)).toBe(false)
  })

  it("lands one piece on the letter, and lets the others fall out of the picture", () => {
    const shot = posterShot({}, 1)
    const { at, all } = places(shot, roomFor(shot).stop, 3)
    const rests = at.filter((place) => place.distanceTo(new Vector3(-4, 14, -12)) < 0.2)
    expect(rests).toHaveLength(1)
    expect(all.length - 1).toBe(at.filter(({ y }) => y < -30).length)
  })

  it("hangs laces clear of the lens, each its own way", () => {
    const room = roomFor(posterShot({ throws: "strands" }))
    const strands = strandsIn(room)
    expect(strands.length).toBeGreaterThan(5)
    const way = wayOf(room)
    const ends = strands.map((strand) => way(strand, 1, room.stop, 0, new Vector3()).toArray().join())
    expect(new Set(ends).size).toBe(strands.length)
  })

  it("covers the product with the cloth until it is pulled off", () => {
    const room = roomFor(posterShot())
    const { places, pose } = clothOf(room)
    const reach = () => {
      let [low, high] = [Infinity, -Infinity]
      for (let at = 0; at < places.length; at += 3) {
        if (Math.abs(places[at]!) > room.half) continue
        low = Math.min(low, places[at + 1]!)
        high = Math.max(high, places[at + 1]!)
      }
      return { low, high }
    }
    pose(0, 0)
    expect(places.every(Number.isFinite)).toBe(true)
    expect(reach().high).toBeGreaterThan(room.tall / 2)
    expect(reach().low).toBeLessThan(-room.tall / 2)
    const covered = Float32Array.from(places)
    pose(room.stop, 0)
    expect(places.some((value, at) => Math.abs(value - covered[at]!) > 10)).toBe(true)
  })
})

describe("the product as a letter", () => {
  const drawn = (inside: (x: number, y: number) => boolean) => {
    const [width, height] = [300, 300]
    const data = new Uint8ClampedArray(width * height * 4)
    for (let at = 0; at < width * height; at++)
      if (inside((at % width) / 150 - 1, Math.floor(at / width) / 150 - 1)) data[at * 4 + 3] = 255
    return { data, width, height }
  }
  const box = { x: 0.5, y: 0.5, half: 0.5 }

  it("sees an I in a bottle, an O in a ring and in a ball, and nothing in a shoe", () => {
    expect(
      standsFor(
        drawn((x, y) => Math.abs(x) < 0.25 && Math.abs(y) < 0.9),
        box,
      ),
    ).toBe("I1")
    expect(
      standsFor(
        drawn((x, y) => Math.abs(Math.hypot(x, y) - 0.7) < 0.2),
        box,
      ),
    ).toBe("O0")
    expect(
      standsFor(
        drawn((x, y) => Math.hypot(x, y) < 0.9),
        box,
      ),
    ).toBe("O0")
    expect(
      standsFor(
        drawn((x, y) => Math.abs(x) < 0.9 && Math.abs(y) < 0.4),
        box,
      ),
    ).toBe("")
  })

  it("takes the letter nearest the middle, or stands in front of the word", () => {
    expect(letterIn("SKIN", "I1", null)).toBe(2)
    expect(letterIn("IRIS", "I1", null)).toBe(2)
    expect(letterIn("KICK", "", null)).toBe(-1)
    expect(letterIn("KICK", "", 1)).toBe(1)
  })

  it("fits the word in every shape of picture, in two rows when it is narrow", () => {
    const written = () => ({ wide: 0.5, over: 0, under: 0 })
    for (const ratio of [16 / 9, 1, 9 / 16]) {
      const { letters, left, right, head, high, cap } = layoutOf(
        "SKIN",
        { letter: 2, size: 1.2, shape: 0.3, signed: true },
        ratio,
        written,
      )
      expect(letters.map(({ char }) => char).join("")).toBe("SKN")
      expect(right - left).toBeLessThan(high * ratio)
      expect(head).toBeLessThan(high / 2)
      expect(new Set(letters.map(({ y }) => Math.round(y))).size).toBe(ratio > 1.2 ? 1 : 2)
      expect(cap).toBeGreaterThan(0)
    }
  })
})

describe("the small words", () => {
  const wide = (text: string) => text.length * 0.7
  const line = "Cold pressed oils, made by hand in Hanoi, bottled the same day for you"
  const place = { left: -12, right: 12, at: [0, 0], high: 30 } as const

  it("stay whole, inside the picture and clear of the product", () => {
    for (const beside of [null, 5, 11]) {
      const { lines, size, edge, onRight } = signFor(["Oils", line], wide, place, { beside, frame: 16 })
      expect(lines.toReversed().join(" ")).toBe(`Oils ${line}`)
      const longest = Math.max(...lines.map(wide)) * size
      const [from, to] = onRight ? [edge - longest, edge] : [edge, edge + longest]
      expect(from).toBeGreaterThanOrEqual(beside === null || !onRight ? -16 : beside - 1e-6)
      expect(to).toBeLessThanOrEqual(16 + 1e-6)
    }
  })

  it("leaves a wall without a word to the product", () => {
    const layout = layoutOf("", { letter: -1, size: 0.8, shape: 0.4, signed: false }, 16 / 9, () => ({
      wide: 0.5,
      over: 0,
      under: 0,
    }))
    expect(layout.letters).toEqual([])
    expect(layout.tall).toBeGreaterThan(10)
    expect(layout.tall).toBeLessThan(layout.high)
  })
})
