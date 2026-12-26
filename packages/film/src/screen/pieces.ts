export type Picture = { readonly data: Uint8ClampedArray; readonly width: number; readonly height: number }
export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export type Piece = Box & {
  readonly cells: Uint32Array
  readonly on: number
  readonly deep: number
  readonly under: number
  readonly own: number | null
  readonly whole: boolean
  readonly step: number
}
export type Found = { readonly pieces: readonly Piece[]; readonly faces: Uint8Array; readonly ground: number }

const apart = 5
const shadeApart = 24
const alikeWithin = 11
const evenly = 0.5
const shades = 4
const deepest = 5
const plateShare = 0.12
const rimmed = 0.2
const plateLeast = 0.0012
const photoLeast = 0.004
const slabMost = 0.3
const thinRing = 0.3
const thinnerRing = 0.2
const ringLeast = 0.0003
const speck = 0.0000025
const rimShare = 0.0025
const nearlyAll = 0.9
const mostPieces = 2600
const pressShare = 0.3
const noFace = 255
export const edging = 254

export const differs = (data: Uint8ClampedArray, at: number, colour: number): number =>
  Math.max(
    Math.abs(data[at]! - (colour >> 16)),
    Math.abs(data[at + 1]! - ((colour >> 8) & 255)),
    Math.abs(data[at + 2]! - (colour & 255)),
  )

const between = (one: number, other: number): number =>
  Math.max(...[16, 8, 0].map((by) => Math.abs(((one >> by) & 255) - ((other >> by) & 255))))

function commonest(data: Uint8ClampedArray, cells: Uint32Array): number {
  const keyAt = (at: number) =>
    (Math.floor(data[at]! / shades) << 16) |
    (Math.floor(data[at + 1]! / shades) << 8) |
    Math.floor(data[at + 2]! / shades)
  const counts = new Map<number, number>()
  for (const cell of cells) {
    const key = keyAt(cell * 4)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const [best] = [...counts].reduce((most, each) => (each[1] > most[1] ? each : most), [0, 0])
  const sum = [0, 0, 0]
  let count = 0
  for (const cell of cells) {
    if (keyAt(cell * 4) !== best) continue
    count++
    for (let channel = 0; channel < 3; channel++) sum[channel]! += data[cell * 4 + channel]!
  }
  const [red, green, blue] = sum.map((value) => Math.round(value / count)) as [number, number, number]
  return (red << 16) | (green << 8) | blue
}

type Group = Box & { readonly cells: Uint32Array }

function groupsIn(cells: Uint32Array, inside: Uint8Array, wide: number, high: number): Group[] {
  const groups: Group[] = []
  const queue = new Uint32Array(cells.length)
  for (const first of cells) {
    if (inside[first] !== 1) continue
    let [head, tail] = [0, 1]
    let [left, right, top, bottom] = [wide, 0, high, 0]
    queue[0] = first
    inside[first] = 2
    while (head < tail) {
      const cell = queue[head++]!
      const x = cell % wide
      const y = (cell - x) / wide
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (let nextY = y - 1; nextY <= y + 1; nextY++)
        for (let nextX = x - 1; nextX <= x + 1; nextX++) {
          const next = nextY * wide + nextX
          if (nextX >= 0 && nextY >= 0 && nextX < wide && nextY < high && inside[next] === 1) {
            inside[next] = 2
            queue[tail++] = next
          }
        }
    }
    const [width, height] = [right - left + 1, bottom - top + 1]
    groups.push({ x: left, y: top, width, height, cells: queue.slice(0, tail) })
  }
  return groups
}

function filled({ x, y, width, height, cells }: Group, wide: number): Uint32Array {
  const [across, down] = [width + 2, height + 2]
  const grid = new Uint8Array(across * down)
  for (const cell of cells) {
    const column = cell % wide
    grid[((cell - column) / wide - y + 1) * across + column - x + 1] = 1
  }
  const queue = new Uint32Array(across * down)
  let [head, tail] = [0, 1]
  grid[0] = 2
  const visit = (next: number, open: boolean) => {
    if (!open || grid[next] !== 0) return
    grid[next] = 2
    queue[tail++] = next
  }
  while (head < tail) {
    const at = queue[head++]!
    const column = at % across
    visit(at - 1, column > 0)
    visit(at + 1, column < across - 1)
    visit(at - across, at >= across)
    visit(at + across, at < across * (down - 1))
  }
  const whole = new Uint32Array(grid.length)
  let count = 0
  for (let at = 0; at < grid.length; at++) {
    if (grid[at] === 2) continue
    const column = at % across
    whole[count++] = ((at - column) / across + y - 1) * wide + column + x - 1
  }
  return whole.slice(0, count)
}

const middling = (values: readonly number[]) => values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0

export function ringed(faces: Uint8Array, pieces: readonly Piece[], width: number, far: number) {
  for (const { cells, own } of pieces) {
    if (own !== null) continue
    for (const cell of cells)
      for (let down = -far; down <= far; down++)
        for (let across = -far; across <= far; across++) {
          const near = cell + down * width + across
          if (near >= 0 && near < faces.length && faces[near]! < deepest + 2) faces[near] = edging
        }
  }
}

function thinnedOut(pieces: readonly Piece[], faces: Uint8Array): readonly Piece[] {
  if (pieces.length <= mostPieces) return pieces
  const homes = new Set(pieces.map(({ under }) => under))
  const small = [...pieces.keys()]
    .filter((index) => !homes.has(index))
    .toSorted((a, b) => pieces[a]!.cells.length - pieces[b]!.cells.length)
    .slice(0, pieces.length - mostPieces)
  const gone = new Set(small)
  for (const index of small) for (const cell of pieces[index]!.cells) faces[cell] = pieces[index]!.deep
  let kept = 0
  const places = pieces.map((_, index) => (gone.has(index) ? -1 : kept++))
  return pieces
    .filter((_, index) => !gone.has(index))
    .map((piece) => (piece.under < 0 ? piece : { ...piece, under: places[piece.under]! }))
}

export function piecesIn({ data, width, height }: Picture, press: Box | null = null): Found {
  const area = width * height
  const longest = Math.max(width, height)
  const inside = new Uint8Array(area)
  const faces = new Uint8Array(area).fill(noFace)
  const pieces: Piece[] = []
  const pressed = (group: Group, size: number) => {
    if (press === null || size < pressShare * press.width * press.height) return false
    const [x, y] = [group.x + group.width / 2, group.y + group.height / 2]
    return x > press.x && x < press.x + press.width && y > press.y && y < press.y + press.height
  }

  function rimOf(cells: Uint32Array): Uint32Array {
    const far = Math.max(2, Math.round(rimShare * longest))
    for (const cell of cells) inside[cell] = 1
    const rim = cells.filter((cell) => {
      const x = cell % width
      return (
        x < far ||
        x >= width - far ||
        inside[cell - far] !== 1 ||
        inside[cell + far] !== 1 ||
        inside[cell - far * width] !== 1 ||
        inside[cell + far * width] !== 1
      )
    })
    for (const cell of cells) inside[cell] = 0
    return rim
  }

  function isPhoto(cells: Uint32Array): boolean {
    let same = 0
    for (const cell of cells) {
      const [at, next] = [cell * 4, Math.min(area - 1, cell + 1) * 4]
      const even = data[at] === data[next] && data[at + 1] === data[next + 1] && data[at + 2] === data[next + 2]
      if (even) same++
    }
    return same < evenly * cells.length
  }

  function plateOf(cells: Uint32Array): { readonly flat: number; readonly alike: number } {
    const shareOf = (colour: number) =>
      cells.reduce((sum, cell) => sum + (differs(data, cell * 4, colour) <= alikeWithin ? 1 : 0), 0) / cells.length
    const rim = commonest(data, rimOf(cells))
    const flat = commonest(data, cells)
    const share = shareOf(rim)
    if (share > rimmed && between(rim, flat) > shadeApart) return { flat: rim, alike: share }
    return { flat, alike: shareOf(flat) }
  }

  function open(cells: Uint32Array, colour: number, deep: number, under: number) {
    const rim = new Uint8Array(deep === 0 ? 0 : area)
    if (deep > 0) for (const cell of rimOf(cells)) rim[cell] = 1
    const other = cells.filter((cell) => rim[cell] !== 1 && differs(data, cell * 4, colour) > apart)
    for (const cell of cells) inside[cell] = 3
    for (const cell of other) inside[cell] = 1
    const groups = groupsIn(other, inside, width, height).toSorted((a, b) => b.width * b.height - a.width * a.height)
    for (const cell of cells) {
      if (inside[cell] === 3) faces[cell] = deep
      inside[cell] = 0
    }
    const starts = new Set(groups.map(({ cells: own }) => own[0]!))
    const taken = new Set<number>()
    for (const group of groups) {
      if (taken.has(group.cells[0]!)) continue
      const { x, y, width: across, height: down, cells: own } = group
      const outline = filled(group, width)
      const share = own.length / outline.length
      const ring =
        share < (outline.length > plateLeast * area ? thinRing : thinnerRing) && outline.length > ringLeast * area
      const large = ring || outline.length > plateLeast * area || pressed(group, outline.length)
      const again = deep > 0 && outline.length > nearlyAll * cells.length
      if (again && under >= 0) {
        const inner = commonest(data, own)
        pieces[under] = { ...pieces[under]!, own: inner }
        for (const cell of outline) if (starts.has(cell)) taken.add(cell)
        open(outline, inner, deep, under)
        continue
      }
      if (own.length < Math.max(3, speck * area)) {
        for (const cell of own) faces[cell] = deep
        continue
      }
      const { flat, alike } = large ? plateOf(outline) : { flat: commonest(data, own), alike: 0 }
      const full = own.length > 0.8 * outline.length
      const photo = full && outline.length > photoLeast * area && isPhoto(outline)
      const plate = large && deep < deepest && alike > plateShare && !photo
      const slab = full && large && outline.length < slabMost * area
      const whole = ring || photo || slab || (plate && full)
      const solid = whole ? outline : own
      if (whole) for (const cell of solid) if (starts.has(cell)) taken.add(cell)
      const step = middling(
        Array.from(
          own.filter((_, at) => at % 7 === 0),
          (cell) => differs(data, cell * 4, colour),
        ),
      )
      const box = { x, y, width: across, height: down }
      const index = pieces.push({
        ...box,
        cells: solid,
        on: colour,
        deep,
        under,
        own: plate ? flat : null,
        whole,
        step,
      })
      if (plate) open(solid, flat, deep + 1, index - 1)
    }
  }

  const every = Uint32Array.from({ length: area }, (_, at) => at)
  const ground = commonest(data, rimOf(every))
  open(every, ground, 0, -1)
  return { pieces: thinnedOut(pieces, faces), faces, ground }
}
