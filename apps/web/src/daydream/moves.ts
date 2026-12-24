const canSpring = typeof CSS !== "undefined" && CSS.supports?.("transition-timing-function", "linear(0,1)")

function springCurve(bounce: number, otherwise: string): string {
  if (!canSpring) return otherwise
  const damping = 1 - bounce
  const speed = 9.2 / Math.max(damping, 0.35)
  const wave = speed * Math.sqrt(1 - damping * damping)
  const points = Array.from({ length: 28 }, (_, index) => {
    const time = index / 28
    const swing = Math.cos(wave * time) + ((damping * speed) / wave) * Math.sin(wave * time)
    return (1 - Math.exp(-damping * speed * time) * swing).toFixed(3)
  })
  return `linear(${[...points, "1"].join(",")})`
}

export const curves = {
  out: "cubic-bezier(.23,1,.32,1)",
  swing: "cubic-bezier(.77,0,.175,1)",
  soft: springCurve(0.25, "cubic-bezier(.3,1.25,.5,1)"),
  loose: springCurve(0.48, "cubic-bezier(.34,1.56,.64,1)"),
} as const

type Moving = {
  readonly ms: number
  readonly easing: string
  readonly frames: Keyframe[]
  readonly origin?: string
}

const rest = { transform: "none" }
const seen = { transform: "none", opacity: 1 }

const stepping = Array.from({ length: 13 }, (_, index): Keyframe => {
  const time = index / 12
  const left = (1 - time) ** 2
  if (index === 12) return seen
  const swing = Math.sin(time * 15)
  const hop = -Math.abs(swing) * 9 * (1 - time * 0.6)
  return { transform: `translate(${-420 * left}px,${hop}px) rotate(${swing * 4}deg)`, opacity: index === 0 ? 0 : 1 }
})

const moves = {
  grow: { ms: 700, easing: curves.soft, frames: [{ transform: "scaleY(0)" }, rest], origin: "50% 100%" },
  hang: { ms: 700, easing: curves.soft, frames: [{ transform: "scaleY(0)" }, rest], origin: "50% 0" },
  wide: { ms: 560, easing: curves.out, frames: [{ transform: "scaleX(0)" }, rest], origin: "0 50%" },
  stretch: {
    ms: 520,
    easing: curves.swing,
    frames: [{ transform: "scale(0,.02)" }, { transform: "scale(1,.02)", offset: 0.5 }, rest],
    origin: "0 0",
  },
  pop: {
    ms: 520,
    easing: curves.loose,
    frames: [{ transform: "scale(.3)", opacity: 0 }, { opacity: 1, offset: 0.25 }, seen],
    origin: "50% 50%",
  },
  fade: { ms: 260, easing: "linear", frames: [{ opacity: 0 }, { opacity: 1 }] },
  rise: { ms: 460, easing: curves.out, frames: [{ transform: "translateY(16px)", opacity: 0 }, seen] },
  lift: { ms: 680, easing: curves.soft, frames: [{ transform: "translateY(110%)" }, rest] },
  drop: {
    ms: 620,
    easing: curves.loose,
    frames: [{ transform: "translateY(-46px)", opacity: 0 }, { opacity: 1, offset: 0.25 }, seen],
  },
  side: { ms: 560, easing: curves.out, frames: [{ transform: "translateX(-26px)", opacity: 0 }, seen] },
  draw: {
    ms: 800,
    easing: curves.swing,
    frames: [
      { strokeDashoffset: 1.02, opacity: 0 },
      { opacity: 1, offset: 0.02 },
      { strokeDashoffset: 0, opacity: 1 },
    ],
  },
  key: {
    ms: 170,
    easing: curves.out,
    frames: [{ transform: "translateY(.32em)", opacity: 0 }, { opacity: 1, offset: 0.4 }, seen],
  },
  turn: { ms: 900, easing: curves.soft, frames: [{ transform: "rotate(-150deg)" }, rest], origin: "50% 50%" },
  walk: { ms: 1000, easing: "linear", frames: stepping, origin: "50% 100%" },
} as const satisfies Record<string, Moving>

export type Move = keyof typeof moves
type Marks = { readonly "data-move": string; readonly "data-at": number } & {
  readonly [mark: `data-${string}`]: unknown
}

export const move = (name: Move, at = 0): Marks => ({ "data-move": name, "data-at": Math.round(at) })

export const turnAbout = (x: number, y: number, at: number): Marks => ({
  ...move("turn", at),
  "data-about": `${String(x)}px ${String(y)}px`,
})

export const reel = (stop: number, at: number): Marks => ({
  "data-move": "reel",
  "data-at": Math.round(at),
  "data-stop": stop,
})

export type Waypoint = readonly [x: number, y: number, turn: number]

export const waypoint = ([x, y, turn]: Waypoint): string =>
  `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg)`

export const flight = (path: readonly Waypoint[], at: number): Marks => ({
  "data-move": "flight",
  "data-at": Math.round(at),
  "data-path": path.map(waypoint).join("|"),
})

export function movingOf(part: HTMLElement | SVGElement): Moving {
  const { move: name = "", stop, path, about } = part.dataset
  if (name === "reel")
    return {
      ms: 1150,
      easing: curves.out,
      frames: [{ transform: "translateY(0)" }, { transform: `translateY(-${stop ?? "0"}em)` }],
    }
  if (name === "flight")
    return {
      ms: 1000,
      easing: curves.swing,
      frames: (path ?? "").split("|").map((transform, index) => ({ transform, opacity: index === 0 ? 0 : 1 })),
    }
  const known: Moving = moves[name as Move]
  return about === undefined ? known : { ...known, origin: about }
}
