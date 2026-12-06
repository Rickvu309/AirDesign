import type * as doom from "@airdesign/doom"

import { block, blockDefinitions, blockOf } from "./blocks/index.js"
import { type Box, type Deck, type Exhibit, type Place } from "./compose-grid.js"
import { blockPropsOf } from "./lenient-props.js"
import { variablesOf } from "./variables.js"

const slideOwns = ["title", "subtitle", "source", "focus"] as const

type Prop = { readonly type: string; readonly default: unknown; readonly accepts: (value: unknown) => boolean }

const stringsIn = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(stringsIn)
      : typeof value === "object" && value !== null
        ? Object.values(value).flatMap(stringsIn)
        : []

function pointsAtSample(props: Readonly<Record<string, Prop>>, exhibit: Exhibit, key: string): boolean {
  const fallback = props[key]!.default
  if (typeof fallback !== "string" || fallback === "" || !props[key]!.accepts("")) return false
  return Object.keys(props).some(
    (other) => other !== key && other in exhibit && stringsIn(props[other]!.default).includes(fallback),
  )
}

export function exhibitProps(exhibit: Exhibit, slideTitle: string): Exhibit {
  const props: Readonly<Record<string, Prop>> = blockDefinitions.get(exhibit.block)?.props ?? {}
  const owned = slideOwns.filter((key) => key in props && !(key in exhibit))
  const pointing = Object.keys(props).filter(
    (key) => !(key in exhibit) && !owned.includes(key as never) && pointsAtSample(props, exhibit, key),
  )
  const blank = [...owned, ...pointing]
  const filled = (key: string) => {
    const property = props[key]!
    if (!/not empty/.test(property.type)) return ""
    const fallback = String(property.default)
    return fallback.split(/\s+/).length <= 2 ? fallback : slideTitle
  }
  const given = blockPropsOf(exhibit.block, exhibit) as Exhibit
  return { ...Object.fromEntries(blank.map((key) => [key, filled(key)])), ...given } as Exhibit
}

export function blockHeight(deck: Deck, exhibit: Exhibit, box: Box): number {
  const { block: name, ...props } = exhibit
  const drawn = block(name, props, { ...deck, room: { w: box.w, h: box.h } })
  const { box: laid, sizing } = drawn.props as Partial<doom.Props>
  return sizing?.h === "hug" ? (laid?.h ?? box.h) : Math.min(box.h, laid?.h ?? box.h)
}

export class Unfit extends Error {}

export function exhibitIn(deck: Deck, exhibit: Exhibit, room: Box): Place {
  const least = blockOf(exhibit.block, variablesOf(deck.theme, deck.size), deck.theme)?.minimum.w ?? 0
  if (least > room.w + 1)
    throw new Unfit(
      `${exhibit.block} needs at least ${String(least)} px of width and this layout gives it ${String(Math.round(room.w))} px. Use layout: "exhibit" for the full width, or a narrower block.`,
    )
  const most = Math.min(
    room.h,
    Number((variablesOf(deck.theme, deck.size) as Record<string, unknown>)["layout.region.body.h"]),
  )
  const fitted = { ...room, h: most }
  const needs = Math.ceil(blockHeight(deck, exhibit, fitted))
  if (needs > most + 1)
    throw new Unfit(
      `${exhibit.block} needs ${String(needs)} px of height at ${String(Math.round(room.w))} px wide, and this slide leaves ${String(Math.round(most))} px for it. Shorten the title or text, give the exhibit fewer rows or shorter labels, or split the slide.`,
    )
  return { kind: "block", box: { ...room, h: most }, exhibit }
}
