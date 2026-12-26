import { Color, Group, Matrix4, Mesh, type Object3D, PlaneGeometry, Quaternion, Vector3 } from "three"
import type { Material, Shot } from "../film.js"
import { standingOf } from "../leap/standing.js"
import { look } from "../light/look.js"
import { pixelsIn } from "../photo/picture.js"
import { type Solid, solidOf } from "../photo/solid.js"
import { type Sources, wholeOf } from "../photo/sources.js"
import { mix, radians, smooth } from "../pose/numbers.js"
import type { Act, Acting } from "../stage/act.js"
import { cameraOf } from "./camera.js"
import { type Room, span } from "./hang.js"
import { deep, layoutOf, nearer, wallAt } from "./layout.js"
import { letterIn, standsFor } from "./letter.js"
import { joined } from "../letters/letters.js"
import { type Face, faceOf, solidDepth } from "./letters.js"
import { signFor } from "./small-words.js"
import { beatsOf, cutsOf, lookAt, type Plan, planOf, posterFaces } from "./plan.js"
import { type Burst, burstOf, type Kind, kindOf } from "./thrown.js"

const unit = 0.05
const measured = 700
const finest = 1400
const glides = 13
const nods = { front: 8, tall: -3 } as const
const sun = new Vector3(-70, 62, 78)

type Pixels = Pick<ImageData, "data" | "width" | "height">
type Set = { readonly acting: Acting; readonly thing: Group; readonly free: () => void }
type Faces = { readonly word: Face; readonly small: Face }

const sizeFor = (letter: number, stands: string, shape: number) =>
  letter < 0 ? Math.min(0.8, 1.37 / shape) : stands === "O0" ? 1.12 : 1.22

function stoodAs(cut: Pixels, { word, letter: asked, lean, size }: Plan) {
  const upright = standingOf(cut, cut)
  const stands = standsFor(cut, upright.box)
  const letter = letterIn(word, stands, asked)
  const nod = letter < 0 ? nods.front : stands === "I1" ? nods.tall : 0
  const { body, lean: turned } = standingOf(cut, cut, lean === null ? upright.lean + nod * radians : lean * radians)
  const shape = (body.right - body.left) / (body.high - body.low)
  return { letter, shape, body, turned, size: size ?? sizeFor(letter, stands, shape) }
}

function setOf(
  shot: Shot,
  { ratio, bpm, fps }: { readonly ratio: number; readonly bpm: number; readonly fps: number },
  cut: Pixels,
  kinds: readonly Kind[],
  faces: Faces,
): Set {
  const plan = planOf(shot, kinds.length > 0)
  const beats = beatsOf(shot)
  const cuts = cutsOf(plan, beats, { bpm, fps })
  const second = bpm / 60
  const { letter, shape, body, turned, size } = stoodAs(cut, plan)
  const layout = layoutOf(plan.word, { letter, size, shape, signed: plan.small.length > 0 }, ratio, faces.word.written)
  const { home, tall, cap } = layout
  const half = (shape * tall) / 2
  const eye = cameraOf({ home, tall, half }, beats, cuts, shot.beats, ratio)
  const world = new Group()
  world.scale.setScalar(unit)
  const held: { dispose: () => void }[] = []

  const ink = look({
    key: "poster-ink",
    roughness: 0.6,
    specularIntensity: 0.5,
    clearcoat: 0.15,
    clearcoatRoughness: 0.4,
  })
  const small = look({ key: "poster-small", roughness: 0.86, specularIntensity: 0.3, transparent: true })
  const paint = look({ key: "poster-wall", roughness: 0.86, specularIntensity: 0.3 })
  held.push(ink, small, paint)
  const stand = (geometry: PlaneGeometry | Mesh["geometry"], material: typeof ink, casts: boolean) => {
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = casts
    mesh.receiveShadow = true
    held.push(geometry)
    world.add(mesh)
    return mesh
  }
  stand(new PlaneGeometry(700, 400), paint, false).position.z = wallAt
  for (const { char, x, y } of layout.letters) {
    const solid = faces.word.solid(char)
    if (solid === null) continue
    const mesh = stand(solid, ink, true)
    mesh.scale.set(cap, cap, deep / solidDepth)
    mesh.position.set(x, y, wallAt + 0.1)
  }

  const {
    lines,
    size: height,
    edge,
    onRight,
  } = signFor(plan.small, faces.small.wide, layout, {
    beside: letter < 0 ? null : (half / nearer) * 1.25,
    frame: layout.high * ratio * 0.465,
  })
  const labels = lines.flatMap((text, at) =>
    faces.small.flat(text).map((flat) => {
      const mesh = stand(flat, small, false)
      mesh.scale.setScalar(height)
      mesh.position.set(
        onRight ? edge - faces.small.wide(text) * height : edge,
        layout.sky + height * 1.43 * (0.85 + 1.18 * at),
        wallAt + 0.03,
      )
      return mesh
    }),
  )
  const widest = Math.max(0, ...lines.map((text) => faces.small.wide(text) * height))

  const above = layout.letters.filter(({ y }) => y + cap > layout.head - cap * 0.01)
  const perch = above.filter(({ x }) => x < layout.at[0]).at(-1) ?? above[0]
  const rests =
    perch === undefined
      ? null
      : new Vector3(perch.x + faces.word.wide(perch.char) * cap * 0.76, layout.head + 0.35, wallAt + deep + 0.35).sub(
          home,
        )
  const lands = plan.lands === "piece" && rests === null ? "product" : plan.lands
  const releases = (beats.land - beats.go) / second
  const space: Room = {
    plan,
    half,
    tall,
    home,
    come: beats.come / second,
    stop: beats.stop / second,
    sun,
    glide: Array.from({ length: glides }, (_, at) =>
      eye(mix(beats.stop + 1, beats.go - 0.01, at / (glides - 1))).at.sub(home),
    ),
    small:
      lines.length === 0
        ? null
        : {
            left: (onRight ? edge - widest : edge) * nearer,
            low: layout.sky * nearer,
            right: (onRight ? edge : edge + widest) * nearer,
            high: (layout.sky + height * 1.43 * (1 + 1.2 * lines.length)) * nearer,
          },
  }
  const burst: Burst = burstOf(
    space,
    kinds,
    lands === "piece" && rests !== null ? { at: rests, after: releases } : null,
  )
  burst.thing.position.copy(home)
  world.add(burst.thing)

  const place = new Matrix4()
  const [at, turn, axis] = [new Vector3(), new Quaternion(), new Vector3(0, 0, 1)]
  const own = new Matrix4()
    .makeRotationZ(turned)
    .premultiply(new Matrix4().makeTranslation(-(body.left + body.right) / 2, -(body.low + body.high) / 2, 0))
    .premultiply(new Matrix4().makeScale(...(Array(3).fill(tall / (body.high - body.low)) as [number, number, number])))
  let shown = -1

  function product(time: number, since: number): Matrix4 {
    const sway = time - space.stop + since
    at.copy(home)
    at.y += 0.1 * Math.sin(sway * 1.4)
    let lean = 0.02 * sway
    if (lands === "product" && since > 0) {
      const share = span(since, 0.06, releases)
      const past = since - releases
      const rings = past > 0 ? Math.exp(-6.5 * past) * Math.sin(past * 15) : 0
      at.y += tall * (0.34 * share * (1 - share) + 0.012 * Math.abs(rings))
      lean += 0.16 * Math.sin(Math.PI * share) * (1 - share) + 0.035 * rings
    }
    turn.setFromAxisAngle(new Vector3(0, 1, 0), 0.07 * sway).multiply(new Quaternion().setFromAxisAngle(axis, lean))
    return place.compose(at.multiplyScalar(unit), turn, new Vector3(unit, unit, unit)).multiply(own)
  }

  function dress(beat: number) {
    const said =
      smooth(span(beat, beats.clear - 0.35, beats.clear + 0.35)) -
      smooth(span(beat, beats.stop + 0.7, beats.stop + 1.2)) +
      smooth(span(beat, beats.back, beats.back + 0.6))
    small.opacity = said
    for (const label of labels) label.visible = said > 0.01
    const now = lookAt(cuts, beat)
    if (now === shown) return
    shown = now
    const wears = plan.looks[now]!
    paint.color.copy(new Color(wears.wall))
    ink.color.copy(new Color(wears.letters))
    small.color.copy(new Color(wears.small))
    burst.paint(wears)
  }

  return {
    thing: world,
    acting: {
      most: 1,
      under: null,
      leaves: 0,
      stops: { freeze: beats.stop, thaw: beats.go },
      count: () => 1,
      dress,
      pose(beat, moment, put) {
        const time = Math.min(beat, beats.stop) / second
        const since = Math.max(0, beat - beats.stop) / second
        burst.pose(time, since, moment)
        if (moment.when !== "between") put(product(time, since), 0)
      },
      eye(beat) {
        const seen = eye(beat)
        seen.at.multiplyScalar(unit)
        seen.look.multiplyScalar(unit)
        return { ...seen, focus: seen.focus * unit }
      },
      reach: () => ({ at: new Vector3(0, 0, -4 * unit), radius: 27 * unit }),
    },
    free() {
      burst.free()
      for (const each of held) each.dispose()
    },
  }
}

function actOf(cut: Pixels, kinds: readonly Kind[], faces: Faces): Act & { readonly free: () => void } {
  const thing: Object3D = new Group()
  let now: { readonly key: string; readonly set: Set } | null = null
  const drop = () => {
    now?.set.thing.removeFromParent()
    now?.set.free()
    now = null
  }
  return {
    thing,
    lying: null,
    on(shot, film) {
      const { freeze, thaw, beats, ground, word, set } = shot
      const key = JSON.stringify([freeze, thaw, beats, ground, word, set, shot.actors.length, film])
      if (now?.key === key) return now.set.acting
      drop()
      const made = setOf(shot, film, cut, kinds, faces)
      thing.add(made.thing)
      now = { key, set: made }
      return made.acting
    },
    free: drop,
  }
}

type PosterWant = { readonly thrown: readonly Material[]; readonly thin: boolean }

export async function posterOf(material: Material, sources: Sources, { thrown, thin }: PosterWant): Promise<Solid> {
  const { cut = material.id } = material.made ?? {}
  const thing = await (material.made?.cut === undefined ? wholeOf(material, sources) : sources.image(cut))
  const small = Math.min(1, measured / Math.max(thing.width, thing.height))
  const pixels = pixelsIn(thing, Math.round(thing.width * small), Math.round(thing.height * small))
  const { box } = standingOf(pixels, pixels)
  const squared = async () => {
    const [x, y, side] = [box.x - box.half, box.y - box.half, 2 * box.half].map((part) =>
      Math.round(part * thing.width),
    )
    return createImageBitmap(thing, x!, y!, side!, side!, {
      resizeWidth: Math.min(side!, finest),
      resizeHeight: Math.min(side!, finest),
      resizeQuality: "high",
    })
  }
  const solid = await solidOf({ ...material, made: { cut } }, { ...sources, image: squared })
  thing.close()
  const kinds = await Promise.all(thrown.map(async (each, at) => kindOf(each, sources, thin, at)))
  const [word, line, usual] = await Promise.all([
    sources.letters(posterFaces.word),
    sources.letters(posterFaces.small),
    sources.letters(),
  ])
  const { free, ...act } = actOf(pixels, kinds, {
    word: faceOf(joined(word, usual)),
    small: faceOf(joined(line, usual)),
  })
  return {
    ...solid,
    act,
    free() {
      free()
      for (const kind of kinds) kind.free()
      solid.free()
    },
  }
}
