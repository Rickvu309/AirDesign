import { Box3, Color, Group, Mesh, MeshDepthMaterial, MeshPhysicalMaterial, PlaneGeometry, Vector3 } from "three"
import { actedBeats, heldAt, type Material, type Shot } from "../film.js"
import { bump, span } from "../leap/beats.js"
import { halfFilm } from "../leap/plan.js"
import type { Solid } from "../photo/solid.js"
import { allOf, type Sources, wholeOf } from "../photo/sources.js"
import type { Eye } from "../pose/eye.js"
import { clamp, mix, radians, smooth } from "../pose/numbers.js"
import type { Act } from "../stage/act.js"
import { cordOf } from "./cord.js"
import { itemsIn } from "./items.js"
import { type Box, differs, type Piece } from "./pieces.js"
import { holds, leaning, middleOf, risen, standsIn, through, type Times, timesOf } from "./plan.js"
import { pointerOf } from "./pointer.js"
import { placesIn, type Read, readIn, verbIn } from "./read.js"
import { meshOf, pageSkin, sharedOf, surroundSkin } from "./skin.js"
import { townOf } from "./town.js"
import { doingOf } from "./verbs.js"
import { opensFor, viewsOf } from "./views.js"

const longest = 1920
const usual = 1440
const wideWorld = 14
const pageSteps = 240
const flat = 1e-3
const surroundWide = 30
const drift = 14
const mostJumps = 8
const surroundUnder = 0.015

type Pair = { readonly before: Read; readonly after: Read }

function busyEdge({ data, width, height }: Read): boolean {
  const down = [0, width - 1].map((x) => Array.from({ length: height }, (_, y) => y * width + x))
  const across = [0, height - 1].map((y) => Array.from({ length: width }, (_, x) => y * width + x))
  return [...down, ...across].some((edge) => {
    const jumps = edge.filter((cell, at) => {
      const last = edge[at - 1]
      if (last === undefined) return false
      const was = (data[last * 4]! << 16) | (data[last * 4 + 1]! << 8) | data[last * 4 + 2]!
      return differs(data, cell * 4, was) > 12
    })
    return jumps.length > mostJumps
  })
}

function frontOf({ press, arrives }: Times, band: number, corner: number) {
  const at = (beat: number) => {
    const t = clamp((beat - press) / (arrives - press))
    return beat < press ? -4 * band : mix(0, corner + 3 * band, t * t * (1.6 - 0.6 * t))
  }
  const crosses = (far: number) => {
    let [low, high] = [press, arrives]
    for (let round = 0; round < 16; round++) {
      const middle = (low + high) / 2
      if (at(middle) < far) low = middle
      else high = middle
    }
    return high
  }
  return { at, crosses }
}

function actOf(asked: Shot, { before, after }: Pair): Act & { readonly free: () => void } {
  const { width, height } = after
  const unit = Math.max(width, height) / usual
  const world = wideWorld / Math.max(width, height)
  const places = placesIn(asked, before, after, unit)
  const { press, hero, words } = places
  const verb = verbIn(asked)
  const found = standsIn(after.pieces, hero, unit)
  const items = itemsIn(after.pieces, hero, found, unit)
  const stands = verb === "stand" || items.all.length < 2 ? found : new Map()
  const shared = sharedOf()
  const old = townOf(before, 1, unit, words === null ? [press] : [press, words], shared)
  const fresh = townOf(after, -1, unit, [], shared)
  const grounds = [new Color(before.ground), new Color(after.ground)] as const
  const pageSkins = pageSkin({ before: before.sheet, after: after.sheet, grounds }, shared)
  const sheet = new PlaneGeometry(width, height, pageSteps, pageSteps).rotateX(-Math.PI / 2)
  const page = meshOf(sheet, pageSkins)
  const surround = new Mesh(
    new PlaneGeometry(surroundWide * width, surroundWide * height).rotateX(-Math.PI / 2),
    surroundSkin(after.sheet, surroundWide, busyEdge(after) ? grounds[1] : null),
  )
  surround.position.y = -surroundUnder / world
  const pointer = pointerOf(unit, height > width)
  const cord = cordOf()
  const thing = new Group().add(surround, page, old.mesh, fresh.mesh, pointer.group, cord.mesh)
  thing.scale.setScalar(world)
  const [pressX, pressY] = middleOf(press)
  const aimX = pressX + Math.max(0, press.width / 2 - 0.7 * press.height)
  const [heroX, heroY] = middleOf(hero)
  const corner = Math.max(...[0, width].flatMap((x) => [0, height].map((y) => Math.hypot(x - pressX, y - pressY))))
  const farOf = (piece: Piece) => {
    const [x, y] = middleOf(piece)
    const [wide, high] = piece.own === null ? [0, 0] : [piece.width / 2, piece.height / 2]
    return Math.hypot(
      Math.max(0, Math.abs(x - pressX) - press.width / 2 - wide),
      Math.max(0, Math.abs(y - pressY) - press.height / 2 - high),
    )
  }
  const standing = after.pieces.map((_, index) => {
    let at = index
    while (at >= 0 && !stands.has(at)) at = after.pieces[at]!.under
    return at
  })
  const plated = before.pieces.some((piece) => piece.own !== null && holds(press, piece))
  const sinks = before.pieces.map((piece) => holds(press, piece) && (piece.own !== null || !plated))
  const typed = before.pieces.map(
    (piece) => words !== null && piece.own === null && holds(words, piece) && !holds(press, piece),
  )
  const half = new Vector3(width / 2, 0, height / 2)
  return {
    thing,
    lying: { mesh: page, box: new Box3(half.clone().negate(), half.clone().setY(1)) },
    on(shot, { ratio }) {
      const held = (beat: number) => heldAt(shot, beat)
      const pause = shot.beats - actedBeats(shot)
      const times = timesOf(actedBeats(shot), words === null)
      const { press: pressed, arrives, falls, lands } = times
      const band = 70 * unit
      const doing = doingOf(verb, { items, press, times, unit })
      const laid = doing?.turned ?? items
      const centre = [width / 2, height / 2] as const
      const [level, down] = doing?.turned === undefined ? centre : [centre[1], centre[0]]
      const most = verb === "stand" ? 34 : 14
      const front = frontOf(times, band, corner)
      const hits: number[] = []
      for (const [index, piece] of after.pieces.entries()) {
        const item = items.of[index] ?? null
        const born = item === null ? 0 : (doing?.born?.(item) ?? 0)
        hits.push(Math.max(front.crosses(farOf(piece)), hits[piece.under] ?? 0, born))
      }
      const drops = after.pieces.map((piece, index) => {
        const item = items.of[index] ?? null
        if (doing !== null && item !== null)
          return mix(falls + 0.7, lands - 0.7, laid.all[item]!.row / Math.max(1, laid.rows.length - 1))
        const stand = stands.get(standing[index]!)
        if (stand !== undefined) return mix(falls, lands - 1, stand.order / Math.max(1, stands.size - 1))
        const [x, y] = middleOf(piece)
        return mix(falls + 0.2, lands - 0.7, 1 - clamp(Math.hypot(x - heroX, y - heroY) / corner))
      })
      const staging = { ...places, pieces: after.pieces, stands, width, height, unit }
      const views = viewsOf({ ...staging, doing: doing === null ? null : { verb, items } }, times, ratio)
      const opens = (beat: number) =>
        words === null ? smooth(span(beat, 0.6 * opensFor * pressed, 1.6 * opensFor * pressed)) : 1
      const flatAt = (beat: number) => Math.max(1 - opens(beat), smooth(span(beat, lands - 0.6, lands)))
      const swellAt = (beat: number) =>
        most * unit * smooth(span(beat, pressed, pressed + 0.5)) * (1 - smooth(span(beat, arrives - 0.4, arrives)))

      const writes = (piece: Piece, line: Box) =>
        pressed * ((0.95 * (piece.x - line.x)) / Math.max(1, line.width) - 0.3)

      function poseOld(beat: number) {
        const push =
          beat < pressed
            ? smooth(span(beat, pressed - 0.12, pressed))
            : 1 - smooth(span(beat, pressed + 0.15, pressed + 0.6))
        const rises = old.pieces.map((piece, index) => {
          const up =
            words !== null && typed[index]! ? risen(beat - writes(piece, words), 0) : Math.max(flat, opens(beat))
          return up * (sinks[index]! ? 1 - 0.8 * push : 1)
        })
        const seats = old.seats(rises)
        for (const [index, rise] of rises.entries()) old.state.put(index, { base: seats[index]!, rise })
        old.state.done()
      }

      function poseFresh(beat: number) {
        const rises = fresh.pieces.map((_, index) => {
          const since = beat - hits[index]!
          if (since <= 0) return 0
          const down = beat - drops[index]!
          return Math.max(flat, standing[index]! < 0 ? risen(since, down) : 1 - smooth(span(down, 0.5, 0.9)))
        })
        const seats = fresh.seats(rises)
        for (const [index, rise] of rises.entries()) {
          const home = standing[index]!
          const stand = stands.get(home)
          const item = items.of[index] ?? null
          if (doing !== null && item !== null) {
            const { x, y, width: across, height: high } = laid.all[item]!.box
            const row = laid.rows[laid.all[item]!.row]!
            fresh.state.put(index, {
              base: seats[index]!,
              rise,
              pivot: [x + (verb === "pull" ? 0 : across / 2) - level, y + high / 2 - down],
              box: { ...row, x: row.x - level, y: row.y - down },
              moved: doing.moved(item, beat),
              turned: doing.turned !== undefined,
            })
            continue
          }
          if (stand === undefined) {
            fresh.state.put(index, { base: seats[index]!, rise })
            continue
          }
          const { pivot, along, order, lean } = stand
          const angle = leaning(beat - hits[home]! - order * 0.05, beat - drops[index]!, lean)
          fresh.state.put(index, {
            base: seats[home]!,
            rise,
            angle: along === 0 ? angle : -angle,
            pivot: [pivot[0] - width / 2, pivot[1] - height / 2],
            along,
            over: seats[index]! - seats[home]!,
          })
        }
        fresh.state.done()
      }

      function posePointer(beat: number) {
        const come = smooth(span(beat, pressed * 0.35, pressed - 0.1))
        const gone = smooth(span(beat, pressed + 0.12, pressed + 0.8))
        const hop = 10 * bump(span(beat, pressed - 0.5, pressed))
        const held = doing?.held?.(beat)
        if (held !== undefined && held.shown > 0 && gone >= 1) {
          pointer.group.visible = true
          pointer.group.position.set(held.x - width / 2, held.high, held.y - height / 2)
          return
        }
        pointer.group.visible = come > 0 && gone < 1
        pointer.group.position.set(
          aimX - width / 2 + (1 - come) * 70 * unit,
          unit * (12 + 90 * (1 - come) + 160 * gone + hop - 4 * (come - gone)),
          pressY - height / 2 + (1 - come) * 60 * unit,
        )
      }

      return {
        most: 0,
        under: -0.03,
        leaves: Infinity,
        window: () => ({ open: 0, at: 0 }),
        plain: (beat) => flatAt(held(beat)),
        pose(beat) {
          const landed = beat >= lands
          shared.swell.value.set(pressX - width / 2, pressY - height / 2, front.at(beat), swellAt(beat))
          shared.band.value = band
          shared.button.value.set(press.width / 2, press.height / 2)
          shared.plain.value = flatAt(beat)
          surround.visible = beat > falls
          surround.material.opacity = beat > falls ? flatAt(beat) : 0
          shared.whole.value = landed || opens(beat) <= 0 ? 1 : 0
          shared.home.value = doing === null || beat < pressed || beat > lands - 0.8 ? 1 : 0
          old.mesh.visible = beat < arrives && opens(beat) > 0
          fresh.mesh.visible = beat > pressed && !landed
          if (old.mesh.visible) poseOld(beat)
          if (fresh.mesh.visible) poseFresh(beat)
          posePointer(beat)
          cord.lay(landed ? undefined : doing?.cord?.(beat), [-width / 2, -height / 2])
        },
        eye(time): Eye {
          const { look, far, az: usual, el } = through(views, held(time))
          const az = usual + drift * Math.sin(Math.PI * clamp((time - held(time)) / Math.max(1e-3, pause)))
          const [side, rise] = [az * radians, el * radians]
          const point = new Vector3(look[0], look[2], look[1]).multiplyScalar(world)
          const away = new Vector3(Math.sin(side) * Math.cos(rise), Math.sin(rise), Math.cos(side) * Math.cos(rise))
          return {
            at: away.multiplyScalar(far * world).add(point),
            look: point,
            up: new Vector3(-Math.sin(side) * Math.sin(rise), Math.cos(rise), -Math.cos(side) * Math.sin(rise)),
            degrees: (2 * Math.atan(halfFilm / ratio)) / radians,
            focus: far * world,
            step: 1,
            lens: 1.6 * (1 - smooth(span(held(time), falls, lands - 0.4))),
          }
        },
        reach(beat) {
          const { look, far } = through(views, held(beat))
          const radius = Math.min(far * 1.35, 0.62 * Math.hypot(width, height)) * world
          return { at: new Vector3(look[0] * world, 0, look[1] * world), radius }
        },
      }
    },
    free() {
      for (const each of [surround.geometry, surround.material, sheet, pageSkins.skin, pageSkins.shade]) each.dispose()
      for (const each of [cord, pointer, old, fresh, ...new Set([before.sheet, after.sheet])]) each.free()
    },
  }
}

export async function screenOf(
  material: Material,
  sources: Sources,
  { next, shot }: { readonly next: Material | undefined; readonly shot: Shot },
): Promise<Solid> {
  const [first, second] = await allOf<readonly [ImageBitmap, ImageBitmap | null]>(
    [wholeOf(material, sources), next === undefined ? null : wholeOf(next, sources)],
    (each) => each?.close(),
  )
  const last = second ?? first
  const fits = Math.min(1, longest / Math.max(last.width, last.height))
  const sides = { width: Math.round(last.width * fits), height: Math.round(last.height * fits) }
  const pair = () => {
    try {
      const before = readIn(first, sides, shot)
      return { before, after: second === null ? before : readIn(second, sides, shot) }
    } finally {
      first.close()
      second?.close()
    }
  }
  const { before, after } = pair()
  const { free, ...act } = actOf(shot, { before, after })
  const [skin, shade] = [new MeshPhysicalMaterial(), new MeshDepthMaterial()]
  return {
    skin,
    shade,
    flesh: null,
    card: null,
    meshes: [],
    sheet: false,
    world: null,
    screen: null,
    act,
    fit: 1,
    tall: after.height / after.width,
    foot: 0,
    top: 1,
    box: new Box3(new Vector3(-1, 0, -1), new Vector3(1, 1, 1)),
    free() {
      free()
      skin.dispose()
      shade.dispose()
    },
  }
}
