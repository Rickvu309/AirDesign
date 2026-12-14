export type Commit = {
  readonly id: string
  readonly label: string
  readonly track: number
  readonly parents: readonly string[]
}
export type Pointer = { readonly name: string; readonly commit: string; readonly kind: "tip" | "tag" | "flag" }
export type Size = { readonly w: number; readonly h: number }
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Side = "t" | "b"
type IdSide = "below" | "above" | "beside"
type Link = {
  readonly from: string
  readonly to: string
  readonly order: number
  readonly kind: "track" | "fork" | "merge"
  readonly side: Side | null
}
type Spacing = {
  readonly commit: Size
  readonly gap: number
  readonly pitch: number
  readonly nameGap: number
  readonly pointerGap: number
  readonly pointerSpace: number
  readonly rowGap: number
  readonly markGap: number
  readonly markBack: number
  readonly markLift: number
  readonly idGap: number
  readonly legGap: number
  readonly clearance: number
}
type Measures = {
  readonly name: (track: number) => Size
  readonly pointer: (pointer: Pointer) => Size
  readonly mark: (order: number) => Size
  readonly id: (id: string) => Size
}
export type Placed = {
  readonly columns: number
  readonly w: number
  readonly h: number
  readonly commits: ReadonlyMap<string, Box>
  readonly ids: ReadonlyMap<string, Box & { readonly side: IdSide }>
  readonly links: readonly Link[]
  readonly names: readonly (Box & { readonly track: number })[]
  readonly pointers: readonly (Box & { readonly pointer: Pointer })[]
  readonly marks: readonly (Box & {
    readonly commit: string
    readonly order: number
    readonly align: "left" | "right"
  })[]
}
type Segment = { readonly link: number; readonly a: { x: number; y: number }; readonly b: { x: number; y: number } }
type Item = Box & { readonly what: string; readonly own?: string }

const linkName = ({ from, to }: Link) => `the link from ${from} to ${to}`

function columnsOf(commits: readonly Commit[]): ReadonlyMap<string, number> | string {
  const byId = new Map(commits.map((commit) => [commit.id, commit]))
  const later: [string, string][] = []
  for (const merge of commits)
    for (const parent of merge.parents.slice(1)) {
      const track = byId.get(parent)!.track
      const order = commits.filter((commit) => commit.track === track)
      const next = order[order.findIndex(({ id }) => id === parent) + 1]
      if (next !== undefined) later.push([next.id, merge.id])
    }
  const column = new Map(commits.map(({ id }) => [id, 0]))
  for (let round = 0; round <= commits.length + 1; round += 1) {
    let moved = false
    for (const { id, parents } of commits) {
      const need = Math.max(
        0,
        ...parents.map((parent) => column.get(parent)! + 1),
        ...later.filter(([next]) => next === id).map(([, merge]) => column.get(merge)! + 1),
      )
      if (need > column.get(id)!) {
        column.set(id, need)
        moved = true
      }
    }
    if (!moved) return column
  }
  return "a merged branch continues before its merge; merge its latest commit"
}

function crosses(one: Segment, other: Segment, clearance: number): boolean {
  const flat = (s: Segment) => s.a.y === s.b.y
  if (flat(one) === flat(other)) {
    if (flat(one) ? one.a.y !== other.a.y : one.a.x !== other.a.x) return false
    const along = (s: Segment) => (flat(s) ? [s.a.x, s.b.x] : [s.a.y, s.b.y]).sort((p, q) => p - q) as [number, number]
    const [a0, a1] = along(one)
    const [b0, b1] = along(other)
    return Math.min(a1, b1) - Math.max(a0, b0) > clearance && !flat(one)
  }
  const [h, v] = flat(one) ? [one, other] : [other, one]
  const [x0, x1] = [h.a.x, h.b.x].sort((p, q) => p - q) as [number, number]
  const [y0, y1] = [v.a.y, v.b.y].sort((p, q) => p - q) as [number, number]
  return v.a.x > x0 + clearance && v.a.x < x1 - clearance && h.a.y > y0 + clearance && h.a.y < y1 - clearance
}

function touches(segment: Segment, box: Box, clearance: number): boolean {
  const [x0, x1] = [segment.a.x, segment.b.x].sort((p, q) => p - q) as [number, number]
  const [y0, y1] = [segment.a.y, segment.b.y].sort((p, q) => p - q) as [number, number]
  return (
    x1 > box.x - clearance && x0 < box.x + box.w + clearance && y1 > box.y - clearance && y0 < box.y + box.h + clearance
  )
}

const overlaps = (a: Box, b: Box, clearance: number) =>
  a.x < b.x + b.w + clearance &&
  b.x < a.x + a.w + clearance &&
  a.y < b.y + b.h + clearance &&
  b.y < a.y + a.h + clearance

export function placeGraph(
  commits: readonly Commit[],
  pointers: readonly Pointer[],
  measures: Measures,
  spacing: Spacing,
): Placed | string {
  const column = columnsOf(commits)
  if (typeof column === "string") return column
  const { commit: pill, gap, pitch, nameGap, pointerGap, pointerSpace, rowGap, clearance } = spacing
  const { markBack, markLift, idGap, legGap } = spacing
  const byId = new Map(commits.map((commit) => [commit.id, commit]))
  const tracks = [...new Set(commits.map(({ track }) => track))].sort((a, b) => a - b)
  const row = new Map(tracks.map((track, at) => [track, at]))
  const below = (from: string, to: string) => row.get(byId.get(from)!.track)! > row.get(byId.get(to)!.track)!

  const links: Link[] = commits.flatMap(({ id, track, parents }) =>
    parents.map((parent, order): Link => {
      if (order > 0)
        return { from: parent, to: id, order: order + 1, kind: "merge", side: below(parent, id) ? "b" : "t" }
      if (byId.get(parent)!.track === track) return { from: parent, to: id, order: 1, kind: "track", side: null }
      return { from: parent, to: id, order: 1, kind: "fork", side: below(id, parent) ? "b" : "t" }
    }),
  )
  const used = new Map<string, Set<Side>>()
  for (const link of links) {
    if (link.side === null) continue
    const at = link.kind === "fork" ? link.from : link.to
    const sides = used.get(at) ?? new Set<Side>()
    if (sides.has(link.side))
      return `${at} has two branch links on one side; list one of those branches on its other side`
    used.set(at, sides.add(link.side))
  }

  const stacks = new Map<string, { readonly side: Side; readonly group: (Pointer & Size)[]; readonly h: number }>()
  for (const id of new Set(pointers.map(({ commit }) => commit))) {
    const sides = used.get(id) ?? new Set<Side>()
    const side: Side | undefined = !sides.has("t") ? "t" : !sides.has("b") ? "b" : undefined
    if (side === undefined) return `${id} has links above and below, so its tip or tag has no room`
    const group = pointers
      .filter(({ commit }) => commit === id)
      .map((pointer) => ({ ...pointer, ...measures.pointer(pointer) }))
    const h = group.reduce((sum, each) => sum + each.h, pointerGap + pointerSpace * (group.length - 1))
    stacks.set(id, { side, group, h })
  }
  const colX = (id: string) => column.get(id)! * (pill.w + gap)
  const idSide = (id: string): IdSide => {
    const sides = used.get(id) ?? new Set<Side>()
    const stack = stacks.get(id)?.side
    const lower = tracks[row.get(byId.get(id)!.track)! + 1]
    const upper = tracks[row.get(byId.get(id)!.track)! - 1]
    const crowded =
      commits.some(
        (other) =>
          other.track === lower &&
          column.get(other.id) === column.get(id) &&
          (stacks.get(other.id)?.side === "t" || idSide(other.id) === "above"),
      ) && !commits.some((other) => other.track === upper && column.get(other.id) === column.get(id))
    const below = !sides.has("b") && stack !== "b"
    const above = !sides.has("t") && stack !== "t"
    return below && !(crowded && above) ? "below" : above ? "above" : "beside"
  }
  const back = (id: string, w: number) => {
    const stack = stacks.get(id)
    const half = stack?.side === "t" ? Math.max(...stack.group.map((each) => each.w)) / 2 + spacing.markGap : 0
    return Math.max(markBack, half + w / 2)
  }
  const idReach = (id: string) => pill.h / 2 + idGap + measures.id(id).h
  const idSpan = (id: string, x: number) => {
    const { w } = measures.id(id)
    return idSide(id) === "beside"
      ? { x0: x + pill.w / 2 - legGap - w, x1: x + pill.w / 2 - legGap }
      : { x0: x + (pill.w - w) / 2, x1: x + (pill.w + w) / 2 }
  }
  const hangs = (track: number) =>
    commits
      .filter((commit) => commit.track === track)
      .flatMap(({ id, parents }) => {
        const x = colX(id)
        const side = idSide(id)
        const own = [
          { x0: x, x1: x + pill.w, up: pill.h / 2, down: pill.h / 2, pointers: false },
          {
            ...idSpan(id, x),
            up: side === "above" ? idReach(id) : 0,
            down: side === "above" ? 0 : idReach(id),
            pointers: false,
          },
        ]
        const stack = stacks.get(id)
        if (stack !== undefined) {
          const w = Math.max(...stack.group.map((each) => each.w))
          const reach = pill.h / 2 + stack.h
          own.push({
            x0: x + (pill.w - w) / 2,
            x1: x + (pill.w + w) / 2,
            up: stack.side === "t" ? reach : 0,
            down: stack.side === "b" ? reach : 0,
            pointers: true,
          })
        }
        if (parents.length < 2) return own
        const second = links.find(({ to, order }) => to === id && order === 2)!
        for (const [at] of parents.entries()) {
          const order = at + 1
          const { w, h } = measures.mark(order)
          const side = links.find((link) => link.to === id && link.order === order)!.side
          const [x0, reach, down] =
            order === 1
              ? [x + pill.w / 2 - back(id, w) - w / 2, markLift + h / 2, second.side !== "b"]
              : [x + pill.w / 2 + legGap, markBack + h / 2, side === "b"]
          own.push({ x0, x1: x0 + w, up: down ? 0 : reach, down: down ? reach : 0, pointers: false })
        }
        return own
      })
  const rowY = [0]
  for (const [at, track] of tracks.entries()) {
    if (at === 0) continue
    const above = hangs(tracks[at - 1]!)
    const need = hangs(track).flatMap((low) =>
      above
        .filter((high) => high.x0 < low.x1 + clearance && low.x0 < high.x1 + clearance)
        .map((high) => high.down + low.up + (high.pointers || low.pointers ? rowGap : pointerGap)),
    )
    rowY.push(rowY[at - 1]! + Math.max(pitch, ...need))
  }
  const lineY = (id: string) => rowY[row.get(byId.get(id)!.track)!]!
  const boxes = new Map(
    commits.map(({ id }): [string, Box] => [
      id,
      { x: column.get(id)! * (pill.w + gap), y: lineY(id) - pill.h / 2, w: pill.w, h: pill.h },
    ]),
  )
  const mid = (id: string) => boxes.get(id)!.x + pill.w / 2

  const segments: Segment[] = links.flatMap((link, index): Segment[] => {
    const from = boxes.get(link.from)!
    const to = boxes.get(link.to)!
    if (link.kind === "track")
      return [{ link: index, a: { x: from.x + from.w, y: lineY(link.from) }, b: { x: to.x, y: lineY(link.to) } }]
    if (link.kind === "fork") {
      const bend = { x: mid(link.from), y: lineY(link.to) }
      const edge = { x: bend.x, y: link.side === "b" ? from.y + from.h : from.y }
      return [
        { link: index, a: edge, b: bend },
        { link: index, a: bend, b: { x: to.x, y: bend.y } },
      ]
    }
    const bend = { x: mid(link.to), y: lineY(link.from) }
    return [
      { link: index, a: { x: from.x + from.w, y: bend.y }, b: bend },
      { link: index, a: bend, b: { x: bend.x, y: link.side === "b" ? to.y + to.h : to.y } },
    ]
  })

  const names = tracks.map((track) => {
    const { w, h } = measures.name(track)
    return { track, x: -nameGap - w, y: rowY[row.get(track)!]! - h / 2, w, h }
  })
  const ids = new Map(
    commits.map(({ id }): [string, Box & { readonly side: IdSide }] => {
      const side = idSide(id)
      const { w, h } = measures.id(id)
      const { x0 } = idSpan(id, boxes.get(id)!.x)
      const y = side === "above" ? lineY(id) - idReach(id) : lineY(id) + pill.h / 2 + idGap
      return [id, { side, x: x0, y, w, h }]
    }),
  )

  const pointerBoxes: (Box & { readonly pointer: Pointer })[] = []
  for (const [id, { side, group }] of stacks) {
    const commit = boxes.get(id)!
    let edge = side === "t" ? commit.y - pointerGap : commit.y + commit.h + pointerGap
    for (const { w, h, ...pointer } of group) {
      pointerBoxes.push({ pointer, x: mid(id) - w / 2, y: side === "t" ? edge - h : edge, w, h })
      edge += side === "t" ? -(h + pointerSpace) : h + pointerSpace
    }
  }

  const marks = commits
    .filter(({ parents }) => parents.length > 1)
    .flatMap(({ id, parents }) => {
      const second = links.find(({ to, order }) => to === id && order === 2)!
      return parents.map((_, at) => {
        const order = at + 1
        const { w, h } = measures.mark(order)
        const link = links.find((candidate) => candidate.to === id && candidate.order === order)!
        if (order === 1)
          return {
            commit: id,
            order,
            align: "right" as const,
            x: mid(id) - back(id, w) - w / 2,
            y: second.side === "b" ? lineY(id) - markLift - h / 2 : lineY(id) + markLift - h / 2,
            w,
            h,
          }
        return {
          commit: id,
          order,
          align: "left" as const,
          x: mid(id) + legGap,
          y: link.side === "b" ? lineY(id) + markBack - h / 2 : lineY(id) - markBack - h / 2,
          w,
          h,
        }
      })
    })

  for (const [index, segment] of segments.entries())
    for (const other of segments.slice(index + 1))
      if (other.link !== segment.link && crosses(segment, other, clearance))
        return `${linkName(links[segment.link]!)} crosses ${linkName(links[other.link]!)}; list linked branches next to each other`

  const items: Item[] = [
    ...[...boxes].map(([id, at]) => ({ ...at, what: `commit ${id}`, own: id })),
    ...names.map((name) => ({ ...name, what: `the name of track ${String(name.track + 1)}` })),
    ...[...ids].map(([id, { side: _side, ...at }]) => ({ ...at, what: `the ID of ${id}` })),
    ...pointerBoxes.map(({ pointer, ...at }) => ({ ...at, what: `${pointer.name} on ${pointer.commit}` })),
    ...marks.map(({ commit, order, ...at }) => ({ ...at, what: `parent mark ^${String(order)} on ${commit}` })),
  ]
  for (const segment of segments) {
    const link = links[segment.link]!
    for (const item of items)
      if (item.own !== link.from && item.own !== link.to && touches(segment, item, clearance))
        return `${linkName(link)} runs into ${item.what}; list linked branches next to each other`
  }
  for (const [index, item] of items.entries())
    for (const other of items.slice(index + 1))
      if (overlaps(item, other, clearance)) return `${item.what} overlaps ${other.what}`

  const left = Math.min(...items.map(({ x }) => x))
  const top = Math.min(...items.map(({ y }) => y))
  const shift = <T extends Box>(at: T): T => ({ ...at, x: at.x - left, y: at.y - top })
  return {
    columns: Math.max(...column.values()) + 1,
    w: Math.max(...items.map(({ x, w }) => x + w)) - left,
    h: Math.max(...items.map(({ y, h }) => y + h)) - top,
    commits: new Map([...boxes].map(([id, at]) => [id, shift(at)])),
    ids: new Map([...ids].map(([id, at]) => [id, shift(at)])),
    links,
    names: names.map(shift),
    pointers: pointerBoxes.map(shift),
    marks: marks.map(shift),
  }
}
