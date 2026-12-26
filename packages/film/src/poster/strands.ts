import { Vector3 } from "three"
import { circle, mix, smooth } from "../pose/numbers.js"
import { along, awayAt, enter, type Room, spaceOf, span } from "./hang.js"
import { bell, noise, seeded } from "../pose/noise.js"

const rings = 520
const around = 12
const tries = 60
const checked = 60
const measured = 80
const mostBlocked = 5

type Strand = {
  readonly u: number
  readonly long: number
  readonly out: number
  readonly up: number
  readonly seed: number
  readonly turn: number
  readonly loop: number
  readonly late: number
  readonly wide: number
}

export function wayOf(room: Room) {
  const { plan, tall, half } = room
  const big = Math.max(tall, half * 1.25)
  const swirls = plan.arrives === "swirl"
  return (strand: Strand, share: number, time: number, since: number, into: Vector3): Vector3 => {
    const away = awayAt(room, time) * (1 + 0.5 * strand.late)
    const u = strand.u + strand.long * share - (swirls ? 1.5 * away : 0) + 0.25 * since
    const at = u * 5.5
    const wide = 0.08 + 0.17 * Math.sin(Math.PI * Math.min(1, Math.max(0, u * 0.9 + 0.07)))
    const ends = (1 + 3.6 * (share - 0.5) ** 2) * wide
    const strays = noise(at * 0.55, strand.seed, 2) + 0.45 * noise(at * 1.5, strand.seed, 5)
    const lifts = noise(at * 0.6, 7, strand.seed) + 0.4 * noise(at * 1.7, 3, strand.seed)
    const out = Math.max(0.9, 1.4 + big * (strand.out + ends * 0.9 * strays))
    along(room, { u, out, up: big * (strand.up + ends * 1.5 * lifts) }, into)
    const bend = (share - strand.turn) / 0.1
    const loop = strand.loop * Math.exp(-bend * bend * 0.5)
    into.x += loop * Math.sin(bend * 2.4)
    into.y += loop * (1 - Math.cos(bend * 2.4)) * 0.8
    if (!swirls) enter(plan.arrives, half, into, Math.min(1, away * (plan.arrives === "burst" ? 0.67 : 1)), share)
    if (since > 0) {
      const freed = Math.max(0, since - 0.16 * Math.abs(share - strand.late))
      into.y -= 105 * freed * freed * (0.8 + 0.5 * strand.late)
      into.x += 7 * freed * Math.sin(share * 9 + strand.seed)
      into.z += 5 * freed
    }
    return into
  }
}

export function strandsIn(room: Room): Strand[] {
  const { plan, tall, half, stop } = room
  const big = Math.max(tall, half * 1.25)
  const random = seeded(plan.seed)
  const width = (plan.piece * tall) / 2
  const space = spaceOf(room)
  const way = wayOf(room)
  const at = new Vector3()
  const strands: Strand[] = []
  for (let index = 0; index < plan.many; index++) {
    let best: Strand | null = null
    let least = Infinity
    for (let next = 0; next < tries && least > 0; next++) {
      const long = 0.34 + 0.5 * random()
      const strand = {
        u: random() * (1.12 - long * 0.8),
        long,
        out: Math.abs(bell(random)) * 0.34,
        up: bell(random) * 0.3,
        seed: random() * 90,
        turn: 0.2 + 0.6 * random(),
        loop: random() < 0.6 ? big * (0.12 + 0.16 * random()) : 0,
        late: random(),
        wide: 0.9 + 0.2 * random(),
      }
      let blocked = 0
      for (let step = 0; step <= checked; step++) {
        way(strand, step / checked, stop, 0, at)
        if (space.blocks(at, width) || space.hides(at, width)) blocked++
      }
      if (blocked >= least) continue
      least = blocked
      best = strand
    }
    if (best !== null && least < mostBlocked) strands.push(best)
  }
  return strands
}

type Ribbon = {
  readonly places: Float32Array
  readonly weave: Float32Array
  readonly faces: readonly number[]
  readonly tips: Uint8Array
  readonly strandAt: (corner: number) => number
  readonly seams: (normals: Float32Array) => void
  readonly pose: (time: number, since: number) => void
}

export function ribbonsOf(room: Room): Ribbon {
  const { plan, tall, stop } = room
  const width = (plan.piece * tall) / 2
  const strands = strandsIn(room)
  const way = wayOf(room)
  const corners = (rings + 1) * (around + 1)
  const cornerAt = (strand: number, ring: number, side: number) => strand * corners + ring * (around + 1) + side
  const line = Array.from({ length: rings + 1 }, () => new Vector3())
  const [ahead, across, face, toward] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(0.12, 0.2, 1)]
  toward.normalize()
  const lengths = strands.map((strand) => {
    const from = way(strand, 0, stop, 0, new Vector3())
    const to = new Vector3()
    let long = 0
    for (let step = 1; step <= measured; step++) {
      long += from.distanceTo(way(strand, step / measured, stop, 0, to))
      from.copy(to)
    }
    return long
  })
  const places = new Float32Array(strands.length * corners * 3)
  const weave = new Float32Array(strands.length * corners * 2)
  const tips = new Uint8Array(strands.length * corners)
  const faces: number[] = []
  for (const [index, { wide }] of strands.entries())
    for (let ring = 0; ring <= rings; ring++)
      for (let side = 0; side <= around; side++) {
        const share = ring / rings
        const at = cornerAt(index, ring, side)
        weave[at * 2] = side / around
        weave[at * 2 + 1] = (share * lengths[index]!) / (2 * width * wide)
        tips[at] = Math.min(share, 1 - share) * lengths[index]! < 3.5 * width ? 1 : 0
        if (ring < rings && side < around) {
          const next = at + around + 1
          faces.push(at, next, at + 1, next, next + 1, at + 1)
        }
      }

  function bend({ seed, long, wide }: Strand, index: number, ring: number, time: number) {
    const share = ring / rings
    const end = Math.min(share, 1 - share) * lengths[index]!
    const tip = 1 - smooth(span(end, 3.1 * width, 4 * width))
    const closing = Math.sqrt(Math.min(1, end / (0.3 * width)))
    const turn = 2.6 * noise(share * 4.2 * long + seed, 1, 0.15 * time) + 1.4 * noise(share * 11 * long, seed, 2)
    ahead
      .copy(line[Math.min(rings, ring + 1)]!)
      .sub(line[Math.max(0, ring - 1)]!)
      .normalize()
    across.crossVectors(ahead, toward)
    if (across.lengthSq() < 1e-4) across.set(0, 1, 0)
    across.normalize().applyAxisAngle(ahead, turn)
    face.crossVectors(ahead, across)
    const broad = width * wide * (1 - 0.62 * tip) * closing
    const deep = width * wide * (0.085 + 0.27 * tip) * closing
    const middle = line[ring]!
    for (let side = 0; side <= around; side++) {
      const angle = (side / around) * circle
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      const out = Math.sign(cos) * Math.abs(cos) ** 0.75 * broad
      const up = Math.sign(sin) * Math.abs(sin) ** mix(0.65, 1, tip) * deep
      const at = cornerAt(index, ring, side) * 3
      places[at] = middle.x + across.x * out + face.x * up
      places[at + 1] = middle.y + across.y * out + face.y * up
      places[at + 2] = middle.z + across.z * out + face.z * up
    }
  }

  return {
    places,
    weave,
    faces,
    tips,
    strandAt: (corner) => Math.floor(corner / corners),
    seams(normals) {
      for (let index = 0; index < strands.length; index++)
        for (let ring = 0; ring <= rings; ring++) {
          const [from, to] = [cornerAt(index, ring, 0) * 3, cornerAt(index, ring, around) * 3]
          for (let axis = 0; axis < 3; axis++)
            normals[from + axis] = normals[to + axis] = (normals[from + axis]! + normals[to + axis]!) / 2
        }
    },
    pose(time, since) {
      for (const [index, strand] of strands.entries()) {
        for (let ring = 0; ring <= rings; ring++) way(strand, ring / rings, time, since, line[ring]!)
        for (let ring = 0; ring <= rings; ring++) bend(strand, index, ring, time)
      }
    },
  }
}
