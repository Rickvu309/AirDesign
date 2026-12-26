import {
  Box3,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  Texture,
  Vector3,
} from "three"
import { describe, expect, it } from "vitest"
import type { Shot } from "../film.js"
import type { Stage } from "../light/show.js"
import { landOf } from "../photo/land.js"
import { landMesh } from "../photo/land-mesh.js"
import { sampleActor, sampleFilm, sampleShot } from "../testing/sample-film.js"
import { type Cast, openSet } from "./set.js"

const near = Float32Array.from({ length: 48 * 36 }, (_, at) => (at >= 48 * 28 ? 1 : at >= 48 * 12 ? 0.3 : 0))
const mesh = landMesh(landOf({ wide: 48, high: 36, near }, 8), { width: 2, height: 1.5 }, 1)
const land: Cast = {
  skin: new MeshPhysicalMaterial(),
  shade: new MeshDepthMaterial(),
  flesh: null,
  card: null,
  meshes: [mesh, mesh, mesh, mesh, mesh],
  sheet: true,
  world: new Box3(new Vector3(-1, 0, -0.75), new Vector3(1, 0.7, 0.75)),
  fit: 1,
  tall: 0.75,
  foot: 0,
  top: 0.75,
  box: new Box3(new Vector3(-1, -0.75, -0.02), new Vector3(1, 0.75, 0.02)),
  free: () => undefined,
  wear: [],
  screen: null,
  play: async () => undefined,
  rest: () => undefined,
}

function staged(shot: Shot, width: number, height: number) {
  const set = openSet({ mesh: new Mesh(), write: () => undefined, hang: () => undefined })
  const stage = set.stageFor(sampleFilm(), shot, () => land, { width, height })
  stage.pose(80, { when: "alone" })
  return { set, stage, camera: cameraOf(stage, width / height) }
}

function cameraOf(stage: Stage, ratio: number): PerspectiveCamera {
  const { at, look, up, degrees } = stage.eye(80)
  const camera = new PerspectiveCamera(degrees, ratio, 0.02, 120)
  camera.position.copy(at)
  camera.up.copy(up)
  camera.lookAt(look)
  camera.updateMatrixWorld()
  return camera
}

const photo = (): Cast => {
  const picture = { data: new Uint8ClampedArray(20 * 20 * 4).fill(200), width: 20, height: 20 }
  const found = { x: 0.5, y: 0.5, r: 0.3, sure: 1, edge: null }
  const box = new Box3(new Vector3(-1, -1, -0.01), new Vector3(1, 1, 0.01))
  return { ...land, world: null, box, round: { map: new Texture(), picture, found, texels: 20 } }
}

const small = { width: 320, height: 180 }

const seenFrom = (el: number, far: number) => {
  const still = { az: 0, el, far, mm: 50, x: 0, y: 0, roll: 0 }
  return { from: still, to: still, ease: "even" as const }
}

describe("a photo world on the set", () => {
  it.each([
    { shape: "a wide film", width: 1920, height: 1080 },
    { shape: "a square film", width: 1080, height: 1080 },
    { shape: "a tall film", width: 1080, height: 1920 },
  ])("is exactly the photo from where it was taken, in $shape", ({ width, height }) => {
    const { stage, camera } = staged(
      sampleShot({ actors: [sampleActor({ form: "world" })], camera: seenFrom(0, 2.78) }),
      width,
      height,
    )
    const [crowd] = stage.scene.children.filter((child) => child instanceof InstancedMesh)
    const place = new Matrix4()
    crowd!.getMatrixAt(0, place)
    const [at, on] = [mesh.getAttribute("position"), mesh.getAttribute("uv")]
    const seen = new Vector3()
    const slopes = Array.from({ length: at.count }, (_, corner) => {
      seen.fromBufferAttribute(at, corner).applyMatrix4(place).project(camera)
      return [seen.x, on.getX(corner) - 0.5, seen.y, on.getY(corner) - 0.5] as const
    }).filter(([, x, , y]) => Math.abs(x) > 0.2 && Math.abs(y) > 0.2)
    for (const [here, photo] of [
      [0, 1],
      [2, 3],
    ] as const) {
      const all = slopes.map((each) => each[here] / each[photo])
      expect(Math.max(...all) / Math.min(...all)).toBeLessThan(1.002)
    }
  })

  it("can be clicked where its land stands, and not beside it", () => {
    const waking = sampleActor({ form: "world", move: { how: "wake", amount: 1, every: 1 } })
    const { set, camera } = staged(sampleShot({ actors: [waking], floor: true, camera: seenFrom(35, 4.2) }), 1920, 1080)
    expect([0.4, 0.5, 0.65].map((y) => set.pick(camera, 0.5, y))).toEqual(Array(3).fill({ slot: 0, index: 0 }))
    expect(set.pick(camera, 0.02, 0.05)).toBeNull()
  })

  it("stands still from the freeze to the thaw, then goes on from there, while the camera never stops", () => {
    const spins = sampleActor({ form: "world", move: { how: "spin", amount: 1, every: 4 } })
    const camera = { ...seenFrom(10, 4), to: { ...seenFrom(10, 4).to, az: 40 } }
    const shot = sampleShot({ beats: 8, actors: [spins], camera })
    const at = (frame: number, stops: Partial<Shot>) => {
      const set = openSet({ mesh: new Mesh(), write: () => undefined, hang: () => undefined })
      const stage = set.stageFor(sampleFilm({ bpm: 120, fps: 24 }), { ...shot, ...stops }, () => land, small)
      stage.pose(frame, { when: "alone" })
      const place = new Matrix4()
      const crowd = stage.scene.children.find((child) => child instanceof InstancedMesh)!
      crowd.getMatrixAt(0, place)
      return { place: place.elements, eye: stage.eye(frame).at.toArray() }
    }
    const stops = { freeze: 2, thaw: 4 }
    expect(at(36, stops).place).toEqual(at(24, {}).place)
    expect(at(60, stops).place).toEqual(at(36, {}).place)
    expect(at(60, {}).place).not.toEqual(at(36, {}).place)
    expect(at(36, stops).eye).toEqual(at(36, {}).eye)
  })

  it("clears the shot before away, and shows each round photo at its own time", () => {
    const set = openSet({ mesh: new Mesh(), write: () => undefined, hang: () => undefined })
    const film = sampleFilm({ bpm: 120 })
    const size = { width: 320, height: 180 }
    const crowd = sampleShot({ actors: [sampleActor({ clone: { ...sampleActor().clone, n: 9, how: "wall" } })] })
    set.stageFor(film, crowd, () => land, size).pose(4, { when: "alone" })
    const actors = [0, 2, 4, 6].map((at) => sampleActor({ at })) as [Shot["actors"][0], ...Shot["actors"]]
    const casts = new Map(actors.map((actor) => [actor, photo()]))
    const slotAt = (frame: number, changes: Partial<Shot>) => {
      const shot = sampleShot({ beats: 8, actors, set: { name: "round", props: {} }, ...changes })
      const stage = set.stageFor(film, shot, (actor) => casts.get(actor), size)
      stage.pose(frame, { when: "alone" })
      const left = stage.scene.children.filter((each) => each instanceof InstancedMesh && each.visible)
      expect(left).toEqual([])
      return set.boxes(shot, cameraOf(stage, 16 / 9)).findIndex((box) => box !== null)
    }
    expect([5, 23, 24, 47, 48, 95].map((frame) => slotAt(frame, {}))).toEqual([0, 0, 1, 1, 2, 3])
    expect([23, 24, 48, 70].map((frame) => slotAt(frame, { beats: 5.9 }))).toEqual([0, 1, 2, 2])
    expect([12, 24, 60].map((frame) => slotAt(frame, { freeze: 2 }))).toEqual([0, 1, 1])
    expect([24, 60, 83, 95].map((frame) => slotAt(frame, { freeze: 2, thaw: 5 }))).toEqual([1, 1, 1, 2])
  })
})

describe("where the lens is sharp", () => {
  it("is on the front of a deep thing", () => {
    const focusOf = (deep: number) => {
      const box = new Box3(new Vector3(-1, -1, -deep), new Vector3(1, 1, deep))
      const set = openSet({ mesh: new Mesh(), write: () => undefined, hang: () => undefined })
      const shot = sampleShot({ actors: [sampleActor()] })
      const cast = { ...land, world: null, box }
      return set.stageFor(sampleFilm(), shot, () => cast, { width: 160, height: 90 }).eye(0).focus
    }
    expect(focusOf(0.1) - focusOf(0.5)).toBeCloseTo(0.36, 6)
  })
})
