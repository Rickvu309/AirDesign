import type * as doom from "@airdesign/doom"

import { block, blockDefinitions, blockOf } from "./blocks/index.js"
import { type Box, type Deck, type Exhibit, type Place } from "./compose-grid.js"
import { BlockPropertyError } from "./block-props.js"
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

const emptyOf = (fallback: unknown) => (typeof fallback === "string" ? "" : Array.isArray(fallback) ? [] : undefined)

function pointsAtSample(props: Readonly<Record<string, Prop>>, exhibit: Exhibit, key: string): boolean {
  const fallback = props[key]!.default
  const empty = emptyOf(fallback)
  const names = stringsIn(fallback).filter((name) => name !== "")
  if (empty === undefined || names.length === 0 || !props[key]!.accepts(empty)) return false
  return Object.keys(props).some(
    (other) =>
      other !== key && other in exhibit && stringsIn(props[other]!.default).some((name) => names.includes(name)),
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
    if (Array.isArray(property.default)) return []
    if (!/not empty/.test(property.type)) return ""
    const fallback = String(property.default)
    return fallback.split(/\s+/).length <= 2 ? fallback : slideTitle
  }
  const given = blockPropsOf(exhibit.block, exhibit) as Exhibit
  return { ...Object.fromEntries(blank.map((key) => [key, filled(key)])), ...given } as Exhibit
}

export class Unfit extends Error {}

function blockHeight(deck: Deck, exhibit: Exhibit, box: Box): number {
  const { block: name, ...props } = exhibit
  const poster = () => blockDefinitions.get(name)?.formOf(props) === "poster"
  const unfit = () =>
    new Unfit(
      `${name} holds more than a slide's worth here, so it draws its poster form, which needs a page of its own, and this slide leaves ${String(Math.round(box.h))} px. Cut it to the slide limits in \`airdesign_read_skill({ name: "kit/${name}" })\`, or split it over two slides.`,
    )
  try {
    const drawn = block(name, props, { ...deck, room: { w: box.w, h: box.h } })
    const { box: laid, sizing } = drawn.props as Partial<doom.Props>
    if ((sizing?.minH ?? 0) > box.h + 1 && poster()) throw unfit()
    return sizing?.h === "hug" ? (laid?.h ?? box.h) : Math.min(box.h, laid?.h ?? box.h)
  } catch (error) {
    if (error instanceof BlockPropertyError && error.field.startsWith("box") && poster()) throw unfit()
    throw error
  }
}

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
