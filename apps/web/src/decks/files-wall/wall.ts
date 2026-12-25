import type { Ground } from "@/aira/aira-figure"
import { clamp } from "@/motion/motion"
import { belowRow, gapOf, type Row } from "./rows"
import { springs, still } from "./spring-loop"

export type Box = { readonly deck: string; readonly width: number; readonly height: number }
export type Placing = "start" | "resize" | "search" | "change"

const labelRoom = belowRow
const spreadBy = 0.09
const px = (length: number) => `${String(length)}px`
const swing = (turn: number) => 24 * Math.tanh(turn / 24)

export type Tile = ReturnType<typeof createTile>

function createTile(article: HTMLElement, deck: string, onDraw: (tile: Tile) => boolean) {
  const art = article.querySelector<HTMLElement>("[data-wall-art]")
  const label = article.querySelector<HTMLElement>("[data-wall-label]")
  if (art === null || label === null) throw new Error("a file on the wall has no picture or no title")
  const draw = () => {
    if (!onDraw(tile)) return
    const { at, speed, goal } = move
    const flying = Math.abs(speed.x) + Math.abs(speed.y)
    const lean = at.turn + clamp(speed.x * 0.0045, -9, 9)
    const x = at.x - tile.x
    const y = at.y - tile.y
    art.style.transform = `translate(${String(x)}px,${String(y + at.dip)}px) rotate(${String(lean)}deg) scale(${String(at.size)},${String(at.size * (1 - at.dip * 0.004))})`
    art.style.opacity = String(at.seen)
    label.style.transform = `translate(${String(x)}px,${String(tile.height + at.y - goal.y)}px)`
    label.style.opacity = String(at.seen * at.seen * clamp(1.25 - flying / 700))
  }
  const move = springs({ x: 0, y: 0, turn: 0, size: 1, dip: 0, seen: 0 }, draw)
  const tile = {
    deck,
    article,
    art,
    label,
    move,
    draw,
    placed: false,
    leaving: false,
    held: false,
    stale: false,
    drawnNear: false,
    line: 0,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  }
  return tile
}

function topOf({ move: { at }, height }: Tile) {
  const tall = at.size * (1 - at.dip * 0.004)
  return at.y + at.dip + height * (1 - tall)
}

export type WallGround = Ground & { readonly under?: (x: number) => Tile }
export type Wall = ReturnType<typeof createWall>
type Drop = "trash" | "starred"

type Hands = {
  readonly onGone: (deck: string) => void
  readonly onDrop: (deck: string, drop: Drop) => Promise<void> | void
}

export function createWall(root: HTMLElement, hands: Hands) {
  const tiles = new Map<string, Tile>()
  const watchers = new Set<Watcher>()
  let lines: Tile[][] = []
  let lifted: Tile | undefined
  let view = { top: 0, bottom: 0 }

  const near = (y: number) => y > view.top - 420 && y < view.bottom + 260
  const readView = () => {
    const { top } = root.getBoundingClientRect()
    view = { top: -top, bottom: window.innerHeight - top }
  }

  function onDraw(tile: Tile) {
    const shows = near(tile.move.at.y)
    const moving = tile.move.speed.x !== 0 || tile.move.speed.y !== 0 || tile.move.speed.seen !== 0
    tile.stale = !shows && !tile.drawnNear && moving
    tile.drawnNear = shows
    return !tile.stale
  }

  function measured(rows: readonly Row<Box>[]) {
    const articles = new Map(
      Array.from(root.querySelectorAll<HTMLElement>("article[data-deck]"), (each) => [each.dataset["deck"], each]),
    )
    return rows.map(({ items, height }) => ({
      height,
      row: items.flatMap(({ deck, width }) => {
        const article = articles.get(deck)
        if (article === undefined) return []
        const kept = tiles.get(deck)
        const tile = kept?.article === article ? kept : createTile(article, deck, onDraw)
        tiles.set(deck, tile)
        return [{ tile, width, words: tile.label.offsetHeight }]
      }),
    }))
  }

  function spread(line: number) {
    const row = lines[line] ?? []
    const middle = lifted === undefined ? -1 : row.indexOf(lifted)
    for (const [index, tile] of row.entries()) {
      const push =
        middle < 0 || index === middle || lifted === undefined
          ? 0
          : Math.sign(index - middle) * lifted.width * spreadBy * 0.5
      tile.move.to(
        { x: tile.x + push, y: tile.y, size: index === middle ? 1 + spreadBy : 1 },
        { beats: 3.6, damping: index === middle ? 0.55 : 0.8 },
      )
    }
  }

  function lift(tile: Tile | undefined) {
    if (lifted === tile) return
    const before = lifted
    lifted = tile
    before?.article.removeAttribute("data-lifted")
    tile?.article.setAttribute("data-lifted", "")
    for (const line of new Set([before?.line, tile?.line])) if (line !== undefined) spread(line)
  }

  function leave(tile: Tile) {
    if (tile.leaving) return
    tile.leaving = true
    if (lifted === tile) lifted = undefined
    const gone = () => {
      tiles.delete(tile.deck)
      hands.onGone(tile.deck)
    }
    if (tile.held) {
      tile.move.stop()
      gone()
      return
    }
    const { at } = tile.move
    tile.move.to(
      { y: at.y + 90, turn: ((tile.x * 7) % 15) - 7, size: 0.88, seen: 0 },
      { beats: 3.4, damping: 1, then: gone },
    )
  }

  function place(rows: readonly Row<Box>[], width: number, narrow: boolean, how: Placing) {
    readView()
    const held = how === "change" && lifted !== undefined ? { tile: lifted, x: lifted.x, y: lifted.y } : undefined
    if (held === undefined) lift(undefined)
    const shown = new Set<string>()
    let top = 0
    lines = measured(rows).map(({ row, height }, line) => {
      let left = 0
      for (const { tile, width: wide, words } of row) {
        shown.add(tile.deck)
        const { at } = tile.move
        if (tile.placed && !tile.leaving && wide !== tile.width) {
          at.size *= tile.width / wide
          at.y += tile.height - height
        }
        const arriving = !tile.placed || tile.leaving
        Object.assign(tile, { line, x: left, y: top, width: wide, height })
        Object.assign(tile, { placed: true, leaving: false })
        const tall = height + words
        Object.assign(tile.article.style, { left: px(left), top: px(top), width: px(wide), height: px(tall) })
        const goal = { x: left, y: top, turn: 0, size: 1, dip: 0, seen: 1 }
        if (arriving) {
          const drops = how === "change"
          Object.assign(
            at,
            goal,
            how === "start" ? {} : { y: top + (drops ? -150 : 46), size: drops ? 1 : 0.9, seen: 0 },
          )
          if (drops) at.turn = -7
          for (const key of ["x", "y", "turn", "size", "dip", "seen"] as const) tile.move.speed[key] = 0
          tile.move.to(goal, how === "start" ? { now: true } : drops ? { beats: 2.3, damping: 0.52 } : { beats: 3.2 })
        } else tile.move.to(goal, { beats: 2.9, damping: 0.78, now: how === "resize" })
        left += wide + gapOf(narrow)
      }
      top += height + labelRoom + Math.max(0, ...row.map(({ words }) => words))
      return row.map(({ tile }) => tile)
    })
    root.style.height = px(Math.max(0, top - labelRoom))
    for (const [deck, tile] of tiles) if (!shown.has(deck)) leave(tile)
    if (held !== undefined && lifted === held.tile) {
      if (held.tile.x === held.x && held.tile.y === held.y) spread(held.tile.line)
      else lift(undefined)
    }
    for (const watch of watchers) watch(how, width)
  }

  function shake(from: Tile, hit: number) {
    const row = lines[from.line] ?? []
    const middle = row.indexOf(from)
    for (const [index, tile] of row.entries()) {
      const steps = Math.abs(index - middle)
      if (steps > 0 && steps < 5) tile.move.push("dip", 170 * Math.min(1, hit / 700) * 0.62 ** (steps - 1))
    }
  }

  function press(tile: Tile, hit: number) {
    tile.move.push("dip", Math.min(230, hit * 0.26))
    if (hit > 250) shake(tile, hit)
  }

  function groundOf(tile: Tile, landing = false): WallGround {
    let aims = landing
    const x = () => (aims ? tile.move.goal.x : tile.move.at.x)
    const inset = () => Math.min(20, tile.width / 3)
    return {
      get left() {
        return x() + inset()
      },
      get right() {
        return x() + tile.width - inset()
      },
      at: () => (aims ? tile.move.goal.y + tile.height * (1 - tile.move.goal.size) : topOf(tile)),
      press: (_, hit) => {
        aims = false
        press(tile, hit)
      },
    }
  }

  function rowGround(tile: Tile): WallGround {
    const row = lines[tile.line] ?? [tile]
    const first = row[0] ?? tile
    const last = row.at(-1) ?? tile
    const under = (x: number) => row.findLast(({ move }) => move.at.x - 8 <= x) ?? first
    return {
      under,
      get left() {
        return first.move.at.x + 14
      },
      get right() {
        return last.move.at.x + last.width - 14
      },
      at: (x) => topOf(under(x)),
      press: (x, hit) => press(under(x), hit),
    }
  }

  function scrolled() {
    readView()
    for (const tile of tiles.values()) if (tile.stale || !tile.drawnNear) tile.draw()
  }

  const tileAt = (target: EventTarget | null) => {
    const deck =
      target instanceof Element ? target.closest<HTMLElement>("article[data-deck]")?.dataset["deck"] : undefined
    const tile = deck === undefined ? undefined : tiles.get(deck)
    return tile?.leaving ? undefined : tile
  }

  return {
    root,
    place,
    lift,
    groundOf,
    rowGround,
    scrolled,
    tileAt,
    lines: () => lines,
    view: () => view,
    lifted: () => lifted,
    has: (tile: Tile) => tiles.get(tile.deck) === tile && !tile.leaving,
    watch: (watcher: Watcher) => {
      watchers.add(watcher)
      return () => watchers.delete(watcher)
    },
    drop: async (tile: Tile, drop: Drop, from: { x: number; y: number; turn: number }) => {
      if (drop === "starred") {
        settleBack(tile, from)
        await hands.onDrop(tile.deck, drop)
        return
      }
      tile.held = true
      await hands.onDrop(tile.deck, drop)
      tile.held = false
      if (tiles.get(tile.deck) === tile) settleBack(tile, from)
    },
    settleBack,
    close: () => {
      for (const tile of tiles.values()) tile.move.stop()
      tiles.clear()
      watchers.clear()
    },
  }

  function settleBack(tile: Tile, from: { x: number; y: number; turn: number }) {
    tile.article.removeAttribute("data-carried")
    if (tile.leaving) return
    if (!still()) Object.assign(tile.move.at, from)
    tile.move.to({ x: tile.x, y: tile.y, turn: 0, size: 1, seen: 1 }, { beats: 2.2, damping: 0.62 })
  }
}

type Watcher = (how: Placing, width: number) => void
export { swing }
