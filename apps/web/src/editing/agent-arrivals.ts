import * as doom from "@airdesign/doom"

type ArrivalRun = Pick<ReturnType<typeof doom.liveRuns>[number], "name" | "wrote">

type Arrival = { readonly kind: "made" | "changed"; readonly run: ArrivalRun }

const layerTypes: ReadonlySet<doom.NodeType> = new Set(["frame", "shape"])

const noArrivals: ReadonlyMap<doom.NodeId, Arrival> = new Map()

const noSlides: ReadonlySet<doom.NodeId> = new Set()

function freshAgentRevs(before: doom.Doom, after: doom.Doom, caught: doom.Rev): ReadonlyMap<doom.Rev, ArrivalRun> {
  const moved = new Map<doom.Rev, ArrivalRun>()
  for (const [id, run] of after.runs)
    if (run.wrote > caught && before.runs.get(id)?.wrote !== run.wrote) moved.set(run.wrote, run)
  if (moved.size === 0) return moved
  for (const [once, at] of after.onces) if (moved.has(at) && before.onces.has(once)) moved.delete(at)
  return moved
}

function madeAncestor(view: doom.Doom, id: doom.NodeId, made: ReadonlySet<doom.NodeId>): boolean {
  for (let at = doom.parentOf(view.nodes.get(id)); at != null; at = doom.parentOf(view.nodes.get(at.id)))
    if (made.has(at.id)) return true
  return false
}

export function agentArrivals(
  before: doom.Doom,
  after: doom.Doom,
  caught: doom.Rev,
): ReadonlyMap<doom.NodeId, Arrival> {
  if (before === after) return noArrivals
  const fresh = freshAgentRevs(before, after, caught)
  if (fresh.size === 0) return noArrivals
  const written = new Map<doom.NodeId, Arrival>()
  const made = new Set<doom.NodeId>()
  for (const [id, revs] of after.revs) {
    if (before.revs.get(id) === revs || !isLayer(after, id)) continue
    let latest: ArrivalRun | undefined
    for (const at of revs.values()) {
      const run = fresh.get(at)
      if (run !== undefined && (latest === undefined || run.wrote > latest.wrote)) latest = run
    }
    if (latest === undefined) continue
    const kind = isLayer(before, id) ? "changed" : "made"
    written.set(id, { kind, run: latest })
    if (kind === "made") made.add(id)
  }
  for (const id of written.keys()) if (madeAncestor(after, id, made)) written.delete(id)
  return written
}

function agentWrote(before: doom.Doom, after: doom.Doom, caught: doom.Rev): ReadonlySet<doom.NodeId> {
  if (before === after) return noSlides
  const fresh = freshAgentRevs(before, after, caught)
  if (fresh.size === 0) return noSlides
  const written = [...after.revs]
    .filter(([id, revs]) => before.revs.get(id) !== revs && [...revs.values()].some((at) => fresh.has(at)))
    .map(([id]) => (after.nodes.get(id)?.type === "slide" ? id : (doom.slideOf(after, id) ?? doom.slideOf(before, id))))
  const held = new Set(written)
  return new Set(doom.slidesOf(after).flatMap(({ id }) => (held.has(id) ? [id] : [])))
}

export const agentSlides = (before: doom.Doom, after: doom.Doom, caught: doom.Rev): ReadonlySet<doom.NodeId> =>
  new Set([...agentWrote(before, after, caught)].filter((id) => !before.nodes.has(id)))

export function agentSlide(before: doom.Doom, after: doom.Doom, caught: doom.Rev): doom.NodeId | undefined {
  const made = agentSlides(before, after, caught)
  if (made.size === 0) return undefined
  const madeAt = (id: doom.NodeId) => Math.max(...(after.revs.get(id)?.values() ?? []))
  return [...made].reduce<doom.NodeId | undefined>(
    (latest, id) => (latest === undefined || madeAt(id) >= madeAt(latest) ? id : latest),
    undefined,
  )
}

export function agentShots(before: doom.Doom, after: doom.Doom, caught: doom.Rev): readonly doom.NodeId[] | undefined {
  const made = agentSlide(before, after, caught)
  const wrote = made === undefined ? [...agentWrote(before, after, caught)] : [made]
  return wrote.length === 0 ? undefined : wrote
}

function isLayer(view: doom.Doom, id: doom.NodeId): boolean {
  const node = view.nodes.get(id)
  return node !== undefined && layerTypes.has(node.type) && doom.onDeck(view.nodes, id)
}
