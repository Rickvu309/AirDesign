import type { IntentLook } from "./intent-read.js"
import type { Values } from "./intent-draft.js"
import {
  type Effect,
  type EffectStyleName,
  type Theme,
  effectStyleNames,
  sameColor as samePaint,
} from "../model/index.js"
import type { Now } from "./intent-look.js"
import { colorOf } from "./intent-color.js"

function sameEffect(a: Effect, b: Effect): boolean {
  if (a.kind !== b.kind) return false
  if ("radius" in a || "radius" in b) return "radius" in a && "radius" in b && a.radius === b.radius
  return a.x === b.x && a.y === b.y && a.blur === b.blur && a.spread === b.spread && samePaint(a.color, b.color)
}

function styleName(held: Now["effects"], theme: Theme | undefined): EffectStyleName | undefined {
  if (theme === undefined || held === undefined) return undefined
  if (typeof held === "string") return effectStyleNames.find((name) => name === held)
  return effectStyleNames.find((name) => {
    const style = theme.effectStyles[name]
    return style.length === held.length && style.every((effect, at) => sameEffect(effect, held[at]!))
  })
}

function writtenEffects(look: IntentLook, held: Now["effects"], theme: Theme | undefined): Values["effects"] {
  if (look.effect === undefined && look.effectOpacity === undefined) return undefined
  if (look.effect === "none") return []
  if (look.effectOpacity === undefined) return look.effect
  const opacity = look.effectOpacity
  const name = look.effect ?? styleName(held, theme)
  if (name === undefined || theme === undefined) return undefined
  return theme.effectStyles[name].map((effect) => ("color" in effect ? { ...effect, opacity } : effect))
}

const listed = (
  effects: readonly Effect[] | EffectStyleName | undefined,
  theme: Theme | undefined,
): readonly Effect[] => {
  if (effects === undefined) return []
  return typeof effects === "string" ? (theme === undefined ? [] : theme.effectStyles[effects]) : effects
}

const heldEffects = (
  produced: readonly Effect[] | EffectStyleName | undefined,
  now: Now["effects"],
): readonly Effect[] | EffectStyleName | undefined => (produced !== undefined ? produced : now)

type Swap = { readonly kind: Effect["kind"]; readonly next: Effect | null }

function swapped(
  current: readonly Effect[] | EffectStyleName | undefined,
  now: Now["effects"],
  theme: Theme | undefined,
  { kind, next }: Swap,
): readonly Effect[] | EffectStyleName {
  const base = heldEffects(current, now)
  const list = listed(base, theme)
  if (next === null && !list.some((effect) => effect.kind === kind)) return base === undefined ? [] : base
  const kept = list.filter((effect) => effect.kind !== kind)
  return next === null ? kept : [...kept, next]
}

function blurSwap(kind: "layerBlur" | "backgroundBlur", radius: number | undefined): Swap | undefined {
  if (radius === undefined) return undefined
  return { kind, next: radius === 0 ? null : { kind, radius } }
}

function shadowSwap(
  kind: "innerShadow" | "dropShadow",
  shadow: IntentLook["innerShadow"],
  shadowOpacity: number,
): Swap | undefined {
  if (shadow === undefined) return undefined
  if (shadow === "none") return { kind, next: null }
  return {
    kind,
    next: {
      kind,
      color: colorOf(shadow.color),
      x: shadow.x,
      y: shadow.y,
      blur: shadow.blur,
      spread: shadow.spread,
      opacity: shadow.opacity ?? shadowOpacity,
    },
  }
}

export const needsTheme = (look: IntentLook): boolean =>
  look.effectOpacity !== undefined ||
  look.blur !== undefined ||
  look.backgroundBlur !== undefined ||
  look.innerShadow !== undefined ||
  look.dropShadow !== undefined

export function effectsOf(
  look: IntentLook,
  now: Now["effects"],
  shadowOpacity: number,
  theme?: Theme,
): readonly Effect[] | EffectStyleName | undefined {
  const swaps = [
    blurSwap("layerBlur", look.blur),
    blurSwap("backgroundBlur", look.backgroundBlur),
    shadowSwap("innerShadow", look.innerShadow, shadowOpacity),
    shadowSwap("dropShadow", look.dropShadow, shadowOpacity),
  ].filter((swap) => swap !== undefined)
  return swaps.reduce<readonly Effect[] | EffectStyleName | undefined>(
    (current, swap) => swapped(current, now, theme, swap),
    writtenEffects(look, now, theme),
  )
}
