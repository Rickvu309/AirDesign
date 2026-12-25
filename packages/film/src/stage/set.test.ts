import {
  Box3,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  PerspectiveCamera,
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
})
