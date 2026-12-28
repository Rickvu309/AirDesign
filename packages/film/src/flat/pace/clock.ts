export type Stretch = { readonly start: number; readonly end: number }
export type Need = { readonly over: readonly Stretch[]; readonly beats: number }
export type Clock = (beat: number) => number
type Piece = Stretch & { readonly long: number; readonly busy: boolean; least: number }
type Shot = {
  readonly beats: number
  readonly busy: readonly Stretch[]
  readonly slow: readonly Stretch[]
  readonly fixed: readonly Stretch[]
  readonly needs: readonly Need[]
  readonly rest: number
  readonly ending: number
}

const nearly = 1e-6
const half = 2

const covers = (all: readonly Stretch[], { start, end }: Stretch) =>
  all.some((one) => one.start <= (start + end) / 2 && one.end >= (start + end) / 2)
const sum = (all: readonly number[]) => all.reduce((total, each) => total + each, 0)

function piecesOf({ beats, busy, slow, fixed, needs, rest, ending }: Shot): readonly Piece[] {
  const ends = [...busy, ...slow, ...fixed, ...needs.flatMap(({ over }) => over)].flatMap(({ start, end }) => [
    start,
    end,
  ])
  const cuts = [0, ...ends.filter((at) => at > nearly && at < beats - nearly), beats]
    .toSorted((one, other) => one - other)
    .filter((at, index, all) => index === 0 || at - all[index - 1]! > nearly)
  const pieces = cuts.slice(1).map((end, index): Piece => {
    const start = cuts[index]!
    const piece = { start, end, long: end - start }
    const least = covers(fixed, piece) ? piece.long : 0
    return { ...piece, busy: covers([...busy, ...fixed], piece), least }
  })
  for (let first = 0; first < pieces.length; first += 1) {
    const stirs = (piece: Piece) => piece.busy || covers(slow, piece)
    if (stirs(pieces[first]!)) continue
    const next = pieces.findIndex((piece, at) => at > first && stirs(piece))
    const still = pieces.slice(first, next < 0 ? pieces.length : next)
    const long = sum(still.map((piece) => piece.long))
    const share = Math.min(1, (next < 0 ? ending : rest) / long)
    for (const piece of still) piece.least = piece.long * share
    first += still.length - 1
  }
  const lows = new Map(pieces.map((piece) => [piece, piece.least]))
  const windows = needs.map(({ over, beats: wanted }) => {
    const within = pieces.filter((piece) => covers(over, piece))
    return { within, wanted: Math.min(wanted, sum(within.map(({ long }) => long))) }
  })
  const spare = ({ within, wanted }: (typeof windows)[number]) => sum(within.map(({ least }) => least)) - wanted
  for (const window of windows) {
    const { within } = window
    let lacks = -spare(window)
    for (const busy of [false, true]) {
      const open = within.filter((piece) => piece.busy === busy)
      const room = sum(open.map(({ long, least }) => long - least))
      if (lacks <= nearly || room <= nearly) continue
      const share = Math.min(1, lacks / room)
      for (const piece of open) piece.least += (piece.long - piece.least) * share
      lacks -= room * share
    }
  }
  for (const piece of pieces.toSorted((one, other) => Number(one.busy) - Number(other.busy))) {
    const spares = windows.filter(({ within }) => within.includes(piece)).map(spare)
    piece.least -= Math.max(0, Math.min(piece.least - lows.get(piece)!, ...spares))
  }
  return pieces
}

const wholeHalf = (beats: number): number => Math.ceil(beats * half - 1e-3) / half

export function clockOf(shot: Shot) {
  const pieces = piecesOf(shot)
  const roomIn = (busy: boolean) => sum(pieces.map((piece) => (piece.busy === busy ? piece.long - piece.least : 0)))
  const [still, moving] = [roomIn(false), roomIn(true)]

  function clockFor(beats: number): Clock {
    const less = Math.max(0, shot.beats - beats)
    const [rests, moves] = [
      still <= nearly ? 0 : Math.min(1, less / still),
      moving <= nearly ? 0 : Math.min(1, Math.max(0, less - still) / moving),
    ]
    let ends = 0
    const starts = pieces.map((piece) => {
      const start = ends
      ends += piece.long - (piece.long - piece.least) * (piece.busy ? moves : rests)
      return start
    })
    return (beat) => {
      const at = pieces.findIndex(({ end }) => beat < end)
      if (at < 0) return ends + beat - shot.beats
      const { start, long } = pieces[at]!
      return starts[at]! + ((beat - start) / long) * ((starts[at + 1] ?? ends) - starts[at]!)
    }
  }

  return { still, least: Math.min(shot.beats, wholeHalf(shot.beats - still - moving)), clockFor }
}
