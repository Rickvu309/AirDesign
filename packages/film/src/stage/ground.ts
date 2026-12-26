import { BufferAttribute, BufferGeometry, Color, Mesh, type MeshPhysicalMaterial } from "three"
import type { Shot } from "../film.js"
import { look, swapped } from "../light/look.js"
import { radians } from "../pose/numbers.js"
import { opensOnto, standsUp } from "../pose/pose.js"
import { bend } from "./title.js"

const reach = 90
const high = 70
const steps = 24
const below = 14
const behindCrowds = 16
const wallGain = 1.18
const farRound = 140
const around = 96
const cleared = 1.5

const rows = [
  { z: reach, y: 0, angle: 0 },
  ...Array.from({ length: steps + 1 }, (_, step) => {
    const angle = (step / steps) * (Math.PI / 2)
    return { z: bend - bend * Math.sin(angle), y: bend - bend * Math.cos(angle), angle }
  }),
  { z: 0, y: high, angle: Math.PI / 2 },
]

const circled = ({ camera: { from, to } }: Shot) => Math.abs(to.az - from.az) > farRound

function paperBowl(wide: number): BufferGeometry {
  const bowl = new BufferGeometry()
  const turns = Array.from({ length: around + 1 }, (_, at) => (at / around) * 2 * Math.PI)
  const rings = rows.map(({ z, y, angle }) => ({ out: Math.max(0, wide - z), y, angle }))
  const places = rings.flatMap(({ out, y }) => turns.flatMap((turn) => [out * Math.sin(turn), y, out * Math.cos(turn)]))
  const facing = rings.flatMap(({ angle }) =>
    turns.flatMap((turn) => [-Math.sin(angle) * Math.sin(turn), Math.cos(angle), -Math.sin(angle) * Math.cos(turn)]),
  )
  bowl.setAttribute("position", new BufferAttribute(new Float32Array(places), 3))
  bowl.setAttribute("normal", new BufferAttribute(new Float32Array(facing), 3))
  const next = around + 1
  bowl.setIndex(
    rings.slice(1).flatMap((_, ring) =>
      turns.slice(1).flatMap((__, side) => {
        const at = ring * next + side
        return [at, at + next, at + 1, at + 1, at + next, at + next + 1]
      }),
    ),
  )
  return bowl
}

function paperSheet(): BufferGeometry {
  const both = [-reach, reach]
  const sheet = new BufferGeometry()
  const places = rows.flatMap(({ z, y }) => both.flatMap((x) => [x, y, z]))
  const facing = rows.flatMap(({ angle }) => both.flatMap(() => [0, Math.cos(angle), Math.sin(angle)]))
  sheet.setAttribute("position", new BufferAttribute(new Float32Array(places), 3))
  sheet.setAttribute("normal", new BufferAttribute(new Float32Array(facing), 3))
  sheet.setIndex(rows.slice(1).flatMap((_, at) => [2 * at, 2 * at + 1, 2 * at + 2, 2 * at + 1, 2 * at + 3, 2 * at + 2]))
  return sheet
}

const fibres = `#include <color_fragment>
  { vec2 p = vPaper * 34.; float g = 0., w = .5;
    for (int i = 0; i < 4; i++) { vec2 c = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      g += w * (mix(mix(speck(c), speck(c + vec2(1., 0.)), f.x), mix(speck(c + vec2(0., 1.)), speck(c + 1.), f.x), f.y) - .5);
      w *= .5; p = p * 2.3 + 7.; }
    diffuseColor.rgb *= 1. + .05 * g; }`

function paper(): MeshPhysicalMaterial {
  return look({
    key: "paper",
    roughness: 0.88,
    specularIntensity: 0.25,
    extend(shader) {
      shader.vertexShader = `varying vec2 vPaper;\n${swapped(shader.vertexShader, "#include <begin_vertex>", "#include <begin_vertex>\nvPaper = vec2(position.x, position.y - position.z);")}`
      shader.fragmentShader = `varying vec2 vPaper;
        float speck(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5); }
        ${swapped(shader.fragmentShader, "#include <color_fragment>", fibres)}`
    },
  })
}

export function groundOf() {
  const sheet = paperSheet()
  const ground = new Mesh(sheet, paper())
  ground.receiveShadow = true
  ground.frustumCulled = false
  let bowl: BufferGeometry | null = null
  return Object.assign(ground, {
    shape(wide: number | null) {
      bowl?.dispose()
      bowl = wide === null ? null : paperBowl(wide)
      ground.geometry = bowl ?? sheet
    },
  })
}
type Ground = ReturnType<typeof groundOf>

const nearest: Readonly<Record<string, number>> = { one: 1.17, word: 0.5, swarm: 7, sphere: 3.4, spiral: 3.4 }

export function wallBehind(shot: Shot): number {
  const { actors, camera, floor, word } = shot
  const [{ clone, size }] = actors
  if (floor && circled(shot)) return cleared * Math.max(camera.from.far, camera.to.far)
  if (standsUp(shot)) return (nearest[clone.how] ?? 0.95) * (clone.how === "one" ? size : 1)
  if (!floor) return clone.how === "tunnel" ? 30 : 2.4 * size + 1
  if (actors.some((each) => each.clone.how !== "one")) return behindCrowds
  return bend + 1.1 * size + (word.place === "floor" || (word.place === "behind" && word.make !== "painted") ? 1.4 : 0)
}

export function hangGround(ground: Ground, shot: Shot, wallAt: number) {
  const { from, to } = shot.camera
  const az = ((from.az + to.az) / 2) * radians
  ground.visible = !opensOnto(shot.actors[0])
  const floored = shot.floor && !standsUp(shot)
  ground.material.color = new Color(shot.ground).multiplyScalar(floored ? 1 : wallGain)
  ground.rotation.set(0, az, 0)
  const round = floored && circled(shot)
  ground.shape(round ? wallAt : null)
  ground.receiveShadow = shot.actors[0].clone.how !== "wall"
  if (round) return void ground.position.set(0, 0, 0)
  ground.position.set(-Math.sin(az) * wallAt, floored ? 0 : -below, -Math.cos(az) * wallAt)
}

export function lay(ground: Ground, shot: Shot, under: number) {
  ground.visible = true
  ground.shape(null)
  ground.receiveShadow = true
  ground.material.color = new Color(shot.ground)
  ground.rotation.set(0, 0, 0)
  ground.position.set(0, under, -behindCrowds)
}
