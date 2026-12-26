import { Color, Mesh, PlaneGeometry, ShaderMaterial, type Texture, Vector2, Vector3, Vector4 } from "three"
import { type Film, framesIn, type Shot } from "../film.js"
import type { Size } from "../light/show.js"
import type { Eye } from "../pose/eye.js"
import { clamp, radians } from "../pose/numbers.js"
import type { Circle } from "./edges.js"
import { knownOf } from "./known.js"
import { acts, type Chosen, chosenFor, cutsAt, paceOf, type Round, spinOf } from "./plan.js"
import type { RoundPhoto } from "./round.js"
import { others, roundFragment, roundVertex } from "./shader.js"
import { spokes } from "./outline.js"

type Tempo = Pick<Film, "bpm" | "fps">
type Place = { readonly map: Texture; readonly at: Vector4; readonly its: Vector2 }
type Plan = {
  readonly cuts: readonly number[]
  readonly spin: (frame: number) => number
  readonly places: readonly Place[]
  readonly rounds: readonly Round[]
  readonly edges: readonly (readonly number[] | null)[]
  readonly slots: readonly number[]
  readonly chosen: readonly Chosen[]
  readonly shadow: number
  readonly seed: number
}
type Asking = {
  readonly film: Tempo
  readonly shot: Shot
  readonly photos: readonly (RoundPhoto | undefined)[]
  readonly ratio: number
}

const far = 9
const lifted = 1.06
const straight = Array.from({ length: spokes }, () => 1)

const valueIn = ({ set }: Shot, name: string) => set?.props[name]

function numberIn(shot: Shot, name: string, otherwise: number, low: number, high: number): number {
  const value = valueIn(shot, name)
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, low, high) : otherwise
}

function circleBy(shot: Shot, slot: number): Circle | null {
  const value = valueIn(shot, `circle${slot + 1}`)
  const [x, y, r] =
    typeof value === "string"
      ? value
          .trim()
          .split(/[\s,]+/)
          .map(Number)
      : []
  return x !== undefined && y !== undefined && r !== undefined && r > 0.01 && Number.isFinite(x + y + r)
    ? { x, y, r }
    : null
}

const paperBy = (shot: Shot, slot: number): string | null => {
  const value = valueIn(shot, `paper${slot + 1}`)
  if (typeof value !== "string") return null
  const parts =
    /^rgb\(([\d\s,]+)\)$/i
      .exec(value)?.[1]
      ?.split(/[\s,]/)
      .filter((part) => part !== "") ?? []
  if (parts.length === 3 && parts.every((part) => part.length <= 3)) return `rgb(${parts.join(", ")})`
  return /^#[\da-f]{6}$/i.test(value) ? value : null
}

function paceBy({ actors, beats }: Shot, slots: readonly number[], tempo: Tempo): readonly number[] {
  const all = slots.map((slot) => actors[slot]!.at)
  const ordered = all.length > 1 && all.every((start, at) => at === 0 || start > all[at - 1]!)
  if (!ordered) return paceOf(slots.length, beats, tempo)
  const starts = all.filter((start, at) => at === 0 || start < beats)
  return starts.map((start, at) => (starts[at + 1] ?? beats) - (at === 0 ? 0 : start))
}

function halfOf(shot: Shot, ratio: number): readonly [number, number] {
  const short = 0.5 / numberIn(shot, "size", 0.3, 0.12, 0.46)
  return ratio >= 1 ? [short * ratio, short] : [short, short / ratio]
}

function planOf({ film, shot, photos, ratio }: Asking): Plan | null {
  const slots = photos.flatMap((photo, slot) => (photo === undefined ? [] : [slot]))
  if (slots.length === 0) return null
  const pace = paceBy(shot, slots, film)
  const shown = slots.slice(0, pace.length)
  const cuts = cutsAt(pace, film)
  const half = halfOf(shot, ratio)
  const seed = numberIn(shot, "seed", 1, 0, 65_535)
  const rounds = shown.map((slot) => {
    const { found, picture } = photos[slot]!
    const { x, y, r } = circleBy(shot, slot) ?? found
    return { x, y, r, tall: picture.height / picture.width, known: knownOf(picture, { x, y, r }) }
  })
  const asked = shown.map((slot) => ({
    act: acts.find((act) => act === valueIn(shot, `act${slot + 1}`)) ?? null,
    paper: paperBy(shot, slot),
  }))
  const chosen = chosenFor(rounds, asked, cuts, half, film, seed, shot.ground)
  const spokes = rounds.map(({ known }) => known.spokes)
  return {
    cuts,
    chosen,
    seed,
    rounds,
    slots: shown,
    shadow: numberIn(shot, "shadow", 0.6, 0, 1.5),
    spin: spinOf(
      cuts,
      chosen.map(({ act }, at) => (act === "burst" ? Math.max(...spokes) : spokes[at]!)),
      numberIn(shot, "turn", 1, -3, 3),
      film,
    ),
    edges: shown.map((slot) => (circleBy(shot, slot) === null ? photos[slot]!.found.edge : null)),
    places: rounds.map(({ x, y, r, tall, known }, at) => {
      const { map, texels } = photos[shown[at]!]!
      return { map, at: new Vector4(x, 1 - y / tall, r, r / tall), its: new Vector2(r * texels, lifted * known.shine) }
    }),
  }
}

export function roundSheet() {
  const uniforms = {
    map: { value: null as Texture | null },
    more: { value: [] as Texture[] },
    at: { value: new Vector4() },
    their: { value: [] as Vector4[] },
    its: { value: new Vector2() },
    theirs: { value: [] as Vector2[] },
    lit: { value: new Vector2() },
    across: { value: new Vector2(1, 1) },
    sun: { value: new Vector2() },
    edge: { value: straight as readonly number[] },
    turn: { value: 0 },
    done: { value: 0 },
    seed: { value: 1 },
    pixel: { value: 1 },
    paper: { value: new Color() },
    act: { value: 0 },
  }
  const mesh = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({ uniforms, vertexShader: roundVertex, fragmentShader: roundFragment }),
  )
  mesh.frustumCulled = false
  mesh.visible = false
  let held: { readonly asking: Asking; readonly plan: Plan | null } | null = null

  function planFor(asking: Asking): Plan | null {
    const { film, shot, photos, ratio } = asking
    const same =
      held !== null &&
      held.asking.shot === shot &&
      held.asking.ratio === ratio &&
      held.asking.film.bpm === film.bpm &&
      held.asking.film.fps === film.fps &&
      held.asking.photos.every((photo, slot) => photo === photos[slot])
    if (!same) held = { asking, plan: planOf(asking) }
    return held!.plan
  }

  function pose({ cuts, chosen, places, rounds, edges, spin, seed, shadow }: Plan, tempo: Tempo, frame: number) {
    const whole = Math.floor(frame) + 0.5
    const at = Math.max(0, Math.min(cuts.length - 2, cuts.findIndex((cut) => whole < cut) - 1))
    const now = whole < cuts.at(-1)! ? at : cuts.length - 2
    const { act, paper } = chosen[now]!
    const place = places[now]!
    const long = cuts[now + 1]! - cuts[now]!
    const late = Math.max(0, 1 - long / 11) * 0.45
    const close = act === "world" ? whole + (frame - whole) * 0.6 : frame
    uniforms.map.value = place.map
    uniforms.at.value = place.at
    uniforms.its.value = place.its
    uniforms.lit.value.set(...rounds[now]!.known.lit)
    uniforms.edge.value = edges[now] ?? straight
    uniforms.paper.value.set("white").set(paper)
    uniforms.act.value = acts.indexOf(act)
    uniforms.turn.value = spin(close)
    uniforms.done.value = clamp(late + (1 - late) * ((close - cuts[now]!) / Math.min(long, 1.6 * framesIn(tempo, 1))))
    uniforms.seed.value = seed % 97
    uniforms.sun.value.set(0.72, -0.62).multiplyScalar(shadow)
    const near = Array.from({ length: others }, (_, step) => {
      const other = (now + 1 + step) % places.length
      return places[other === now ? (other + 1) % places.length : other]!
    })
    uniforms.more.value = near.map(({ map }) => map)
    uniforms.their.value = near.map(({ at: where }) => where)
    uniforms.theirs.value = near.map(({ its }) => its)
    return now
  }

  function on(asking: Asking, { width, height }: Size) {
    const plan = planFor(asking)
    if (plan === null) return null
    const half = halfOf(asking.shot, width / height)
    const eye: Eye = {
      at: new Vector3(0, 0, far),
      look: new Vector3(),
      up: new Vector3(0, 1, 0),
      degrees: (2 * Math.atan(half[1] / far)) / radians,
      focus: far,
      step: 1,
      lens: 0,
    }
    return {
      eye,
      pose(frame: number): number {
        uniforms.across.value.set(...half)
        uniforms.pixel.value = height / (2 * half[1])
        return plan.slots[pose(plan, asking.film, frame)]!
      },
    }
  }

  return { mesh, on }
}
