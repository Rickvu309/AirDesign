import { BufferAttribute, BufferGeometry, Group, type IUniform, type Material as Surface } from "three"
import { actedBeats, heldAt, type Material, type Shot } from "../film.js"
import { swapped } from "../light/look.js"
import type { Act } from "../stage/act.js"
import { type Solid, solidOf } from "../photo/solid.js"
import type { Sources } from "../photo/sources.js"
import { clamp } from "../pose/numbers.js"
import { shadowOn } from "../stage/shadow.js"
import { wall } from "./fall.js"
import { bakery, flooding } from "./flood.js"
import { splitting } from "./split.js"
import { beatsOf, thingOf } from "./thing.js"

const usual = { many: 8160, seed: 3 }
const most = 13600
const front = 111
const wide = 1000
const high = 390
const bends = 40
const bounced = 0.24

const numberIn = ({ set }: Shot, name: keyof typeof usual): number => {
  const value = set?.props[name]
  return typeof value === "number" && Number.isFinite(value) ? value : usual[name]
}

function glowing(material: Surface): IUniform<number> {
  const bounce = { value: 0 }
  const extend = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    extend.call(material, shader, renderer)
    Object.assign(shader.uniforms, { bounce })
    shader.fragmentShader = `uniform float bounce;\n${swapped(
      shader.fragmentShader,
      "#include <lights_fragment_end>",
      "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += bounce * diffuseColor.rgb * diffuseColor.rgb;",
    )}`
  }
  material.customProgramCacheKey = () => `${key}:bounce`
  return bounce
}

function sweep(radius: number): BufferGeometry {
  const { bend, foot } = wall
  const arc = Array.from({ length: bends + 1 }, (_, at) => {
    const angle = (at / bends) * (Math.PI / 2)
    return {
      y: bend * (1 - Math.cos(angle)),
      z: foot - bend * Math.sin(angle),
      up: Math.cos(angle),
      out: Math.sin(angle),
    }
  })
  const line = [{ y: 0, z: front, up: 1, out: 0 }, ...arc, { y: high, z: foot - bend, up: 0, out: 1 }]
  const places = line.flatMap(({ y, z }) => [-wide / 2, y, z, wide / 2, y, z].map((value) => value * radius))
  const normals = line.flatMap(({ up, out }) => [0, up, out, 0, up, out])
  const faces = line.slice(1).flatMap((_, at) => {
    const [a, b, c, d] = [at * 2, at * 2 + 1, at * 2 + 2, at * 2 + 3]
    return [a, b, c, b, d, c]
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(Float32Array.from(places), 3))
  geometry.setAttribute("normal", new BufferAttribute(Float32Array.from(normals), 3))
  geometry.setIndex(faces)
  return geometry
}

function actOf(solid: Solid, lit: IUniform<number>): Act & { readonly free: () => void } {
  const thing = thingOf(solid)
  const bake = bakery()
  const floor = shadowOn(sweep(thing.radius))
  const all = new Group().add(floor)
  return {
    thing: all,
    lying: null,
    on(shot, { ratio, ...tempo }) {
      const acted = actedBeats(shot)
      const beats = beatsOf({ ...shot, beats: acted }, tempo)
      const { wave, second } = beats
      const seconds = (acted - wave) / second
      const many = clamp(Math.round(numberIn(shot, "many")), 1, most)
      const split = splitting(thing, beats, ratio)
      const flood = flooding(thing, () => bake(many, numberIn(shot, "seed"), seconds), seconds, ratio)
      const flooded = (beat: number) => beat >= wave
      const held = (beat: number) => heldAt(shot, beat)
      const since = (beat: number) => (beat - wave) / second
      floor.material.color.set(shot.ground).multiplyScalar(0.12)
      return {
        most: Math.max(many + 1, 2 ** beats.splits.length),
        under: null,
        leaves: 0,
        count: (beat) => 2 ** beats.splits.filter((at) => beat >= at).length,
        pose(beat, moment, put) {
          if (moment.when === "between") return
          lit.value = flooded(beat) ? bounced : 0
          if (flooded(beat)) flood.pose(since(beat), moment.when !== "close", put)
          else split.pose(beat, moment.when !== "close", put)
        },
        eye(time) {
          const beat = held(time)
          return flooded(beat) ? flood.eye(since(beat)) : split.eye(beat)
        },
        open(time) {
          const beat = held(time)
          return flooded(beat) ? flood.open(since(beat)) : split.open(beat)
        },
        reach(time) {
          const beat = held(time)
          return flooded(beat) ? flood.reach : split.reach(beat)
        },
      }
    },
    free() {
      floor.geometry.dispose()
      floor.material.dispose()
    },
  }
}

export async function avalancheOf(material: Material, sources: Sources): Promise<Solid> {
  const solid = await solidOf(material, sources, "alone")
  const lit = glowing(solid.skin)
  const { free, ...act } = actOf(solid, lit)
  return {
    ...solid,
    act,
    free() {
      free()
      solid.free()
    },
  }
}
