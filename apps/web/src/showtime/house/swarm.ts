import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, Vector3 } from "three"
import { rand } from "../curves"
import type { Eye } from "./eyes"
import { paintedPoints } from "./picture-points"
import type { Picture } from "./screens"
import type { House } from "./set"
import { partyFragment, partyVertex } from "./party-art"
import { swarmFragment, swarmVertex } from "./swarm-art"

export type Spark = { readonly x: number; readonly y: number }
export type Swarm = ReturnType<typeof releaseSwarm>

type From = {
  readonly eyes: readonly Eye[]
  readonly words: readonly Spark[]
  readonly picture: Picture
  readonly dpr: { value: number }
  readonly pxh: { value: number }
}

const seedKinds = { word: 0, eye: 1, late: 2 }

export function releaseSwarm(house: House, { eyes, words, picture, dpr, pxh }: From) {
  const { paint, scene, screen, half, tall, lite } = house
  const points = paintedPoints(picture, lite ? 9_000 : 24_000)
  const count = points.length
  const from = new Float32Array(count * 3)
  const to = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 4)
  const onScreen = ({ x, y }: Spark, z: number) => [(x - 0.5) * screen.w, screen.y + (0.5 - y) * screen.h, z]
  for (const [index, point] of points.entries()) {
    const word = index % 4 === 0 ? words[Math.floor(rand(index) * words.length)] : undefined
    const { at } = eyes[Math.floor(rand(index + 0.5) * eyes.length)]!
    from.set(
      word === undefined
        ? [at.x + (rand(index + 1) - 0.5) * 0.12, at.y + (rand(index + 2) - 0.5) * 0.12, at.z + 0.1]
        : onScreen(word, -1.55),
      index * 3,
    )
    to.set(onScreen(point, -1.56), index * 3)
    colors.set([point.r ** 2.2, point.g ** 2.2, point.b ** 2.2], index * 3)
    const kind = word !== undefined ? seedKinds.word : index % 5 < 2 ? seedKinds.eye : seedKinds.late
    seeds.set([rand(index * 1.7 + 0.2), rand(index * 2.3 + 0.4), rand(index * 3.1 + 0.6), kind], index * 4)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(from, 3))
  geometry.setAttribute("to", new BufferAttribute(to, 3))
  geometry.setAttribute("col", new BufferAttribute(colors, 3))
  geometry.setAttribute("seed", new BufferAttribute(seeds, 4))
  const go = { value: 0 }
  const fade = { value: 1 }
  const heart = new Vector3(0, 3, 0.3)
  const material = paint(
    swarmVertex,
    swarmFragment,
    {
      go,
      fade,
      dpr,
      pxh,
      wide: { value: half },
      size: { value: tall ? 1.75 : 2.35 },
      heart: { value: heart },
      grain: { value: (screen.w / Math.sqrt((count * 16) / 9)) * 0.52 },
    },
    { transparent: true, depthWrite: false, blending: AdditiveBlending },
  )
  const stars = new Points(geometry, material)
  stars.frustumCulled = false
  scene.add(stars)
  return {
    go,
    fade,
    heart,
    end() {
      scene.remove(stars)
      geometry.dispose()
      material.dispose()
    },
  }
}

export function hangParty({ paint, scene, half, lite }: House, pxh: { value: number }) {
  const count = lite ? 160 : 420
  const at = new Float32Array(count * 3)
  const seeds = new Float32Array(count * 4)
  for (let each = 0; each < count; each += 1) {
    const z = each % 3 === 0 ? rand(each + 0.4) * 4 : -2.9 + rand(each + 0.4) * 0.9
    at.set([(rand(each) - 0.5) * half * 2.6, 0, z], each * 3)
    seeds.set([rand(each + 0.1), rand(each + 0.2), rand(each + 0.3), rand(each + 0.8)], each * 4)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(at, 3))
  geometry.setAttribute("seed", new BufferAttribute(seeds, 4))
  const t = { value: -1 }
  const material = paint(
    partyVertex,
    partyFragment,
    { t, dpr: { value: 1 }, pxh },
    { transparent: true, depthWrite: false },
  )
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.visible = false
  scene.add(points)
  return { points, t }
}
