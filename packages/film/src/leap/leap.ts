import { BufferAttribute, type BufferGeometry, type IUniform, type Material as Surface, Vector3 } from "three"
import { actedBeats, heldAt, type Material, type Shot } from "../film.js"
import { type Shader, swapped } from "../light/look.js"
import { blankPaper, pixelsIn } from "../photo/picture.js"
import { type Solid, solidOf } from "../photo/solid.js"
import { allOf, type Sources, wholeOf } from "../photo/sources.js"
import { askewReach } from "../photo/view.js"
import { clamp, mix, radians, smooth } from "../pose/numbers.js"
import { copiesOf, jump, land, paperAt, span } from "./beats.js"
import { eyeAt } from "./camera.js"
import { crowdAt, under } from "./crowd.js"
import type { Act } from "../stage/act.js"
import { type LeapPaper, paperOf, sheetOf } from "./paper.js"
import { planOf, type Sized } from "./plan.js"
import { type Standing, standingOf } from "./standing.js"

const measured = 700
const finestSide = 1400
const usualMany = 256
const usualTurn = -9

const numberIn = ({ set }: Shot, name: string, otherwise: number): number => {
  const value = set?.props[name]
  return typeof value === "number" && Number.isFinite(value) ? value : otherwise
}

type Settled = { readonly drop: Vector3; readonly lies: IUniform<number> }

function settling(settled: Settled) {
  return (material: Surface) => {
    const extend = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    material.onBeforeCompile = (shader, renderer) => {
      extend.call(material, shader, renderer)
      settle(shader, settled)
    }
    material.customProgramCacheKey = () => `${key}:settle`
  }
}

function settle(shader: Shader, { drop, lies }: Settled) {
  Object.assign(shader.uniforms, { drop: { value: drop }, lies })
  shader.vertexShader = `attribute float settle;\nuniform vec3 drop;\nuniform float lies;\n${swapped(
    shader.vertexShader,
    "#include <begin_vertex>",
    "#include <begin_vertex>\ntransformed.z = mix(transformed.z, max(transformed.z, 0.0), lies);\ntransformed += settle * drop;",
  )}`
}

function footed(mesh: BufferGeometry, { lean, base, body }: Standing) {
  const places = mesh.getAttribute("position")
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)]
  const drops = new Float32Array(places.count)
  for (let at = 0; at < places.count; at++) {
    const [x, y] = [places.getX(at), places.getY(at)]
    const step = clamp((x * cos - y * sin - body.left) / (body.right - body.left)) * (base.length - 1)
    const from = Math.min(base.length - 2, Math.floor(step))
    const high = (x * sin + y * cos - body.low) / (body.high - body.low)
    drops[at] = mix(base[from]!, base[from + 1]!, step - from) * (1 - smooth(span(high, 0.12, 0.7)))
  }
  mesh.setAttribute("settle", new BufferAttribute(drops, 1))
}

function actOf(paper: LeapPaper, sheet: Sized, standing: Standing, settled: Settled, askew: boolean): Act {
  const { lean, pale } = standing
  return {
    thing: paper.thing,
    lying: paper.lying,
    on(shot, { ratio }) {
      const turn = numberIn(shot, "turn", usualTurn) * radians
      const copies = copiesOf(numberIn(shot, "many", usualMany), actedBeats(shot))
      const plan = planOf(standing, sheet, turn, copies, ratio, askew)
      const { low, wide, both, full, to } = plan
      const crowd = crowdAt(plan, standing, turn, copies)
      const back = 1 / Math.tan(low * radians)
      paper.lay(turn, 2 * plan.reach[0] + full * 0.4, pale ? shot.ground : blankPaper)
      return {
        most: 2 ** copies.doublings,
        count: (beat) => 2 ** copies.born(beat),
        pose(beat, moment, put) {
          paper.pose(paperAt(beat, copies), moment)
          if (moment.when === "between") return
          const upright = beat > jump ? smooth(clamp(span(beat, jump, land) * 1.12)) : 0
          settled.drop.set(-Math.sin(lean), -Math.cos(lean), -back).multiplyScalar(upright)
          settled.lies.value = 1 - upright
          if (beat > 0.4) crowd(beat, put)
        },
        eye: (beat) => eyeAt(heldAt(shot, beat), beat / shot.beats, plan, copies, ratio),
        under,
        leaves: jump,
        reach(time) {
          const beat = heldAt(shot, time)
          const gone = smooth(span(beat, 3, 6))
          const all = Math.max(both, full) * (wide ? 0.72 : 0.85)
          return {
            at: new Vector3(to[0] * 0.6 * gone, 0, to[1] * 0.5 * gone),
            radius: mix(both * 0.62, all, smooth(span(beat, 6, 10))),
          }
        },
      }
    },
  }
}

export async function leapOf(material: Material, sources: Sources, lean?: number): Promise<Solid> {
  const { cut, depth } = material.made ?? {}
  if (cut === undefined) throw new Error("nothing is cut out")
  const [photo, thing] = await allOf<readonly [ImageBitmap, ImageBitmap]>(
    [wholeOf(material, sources), sources.image(cut)],
    (each) => each.close(),
  )
  const small = Math.min(1, measured / Math.max(photo.width, photo.height))
  const sides = [Math.round(photo.width * small), Math.round(photo.height * small)] as const
  const standing = standingOf(pixelsIn(photo, ...sides), pixelsIn(thing, ...sides), lean)
  const { box, body, print } = standing
  const squared = async (id: string) => {
    const image = id === cut ? thing : await sources.image(id)
    const [x, y, side] = [box.x - box.half, box.y - box.half, 2 * box.half].map((part) =>
      Math.round(part * image.width),
    )
    const square = await createImageBitmap(image, x!, y!, side!, side!, {
      resizeWidth: Math.min(side!, finestSide),
      resizeHeight: Math.min(side!, finestSide),
      resizeQuality: "high",
    })
    image.close()
    return square
  }
  const sheet = sheetOf(print, 1 / Math.max(body.right - body.left, body.high - body.low) / box.half)
  const paper = paperOf({ photo, cut: thing, print }, sheet)
  photo.close()
  const { from, colors, core } = material
  const alone: Material = {
    id: material.id,
    from,
    colors,
    thick: standing.thick,
    made: { cut, ...(depth === undefined ? {} : { depth }) },
    ...(core === undefined ? {} : { core }),
  }
  const solid = await solidOf(alone, { ...sources, image: squared }).catch((error: unknown) => {
    paper.free()
    throw error
  })
  const settled: Settled = { drop: new Vector3(), lies: { value: 1 } }
  for (const surface of [solid.skin, solid.shade]) settling(settled)(surface)
  for (const mesh of solid.meshes) footed(mesh, standing)
  return {
    ...solid,
    act: actOf(paper, sheet, standing, settled, solid.reach === askewReach),
    free() {
      paper.free()
      solid.free()
    },
  }
}
