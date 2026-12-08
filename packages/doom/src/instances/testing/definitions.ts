import type { Definition, DrawPart, Layer, Parts } from "../definition.js"
import featureCardsData from "./definitions/feature-cards.json" with { type: "json" }
import heroPicture from "./definitions/hero-picture.json" with { type: "json" }
import cloudZone from "./definitions/kit-cloud-zone.json" with { type: "json" }
import coBrandHeader from "./definitions/kit-co-brand-header.json" with { type: "json" }
import cover from "./definitions/kit-cover.json" with { type: "json" }
import logoCover from "./definitions/kit-logo-cover.json" with { type: "json" }
import logoStrip from "./definitions/kit-logo-strip.json" with { type: "json" }
import partnerWall from "./definitions/kit-partner-wall.json" with { type: "json" }
import serviceCard from "./definitions/kit-service-card.json" with { type: "json" }
import pictureWithCaption from "./definitions/picture-with-caption.json" with { type: "json" }
import statement from "./definitions/statement.json" with { type: "json" }
import expanded from "./expanded.json" with { type: "json" }

export const definitions: Readonly<Record<string, Definition>> = {
  "hero-picture": heroPicture as unknown as Definition,
  "kit-cloud-zone": cloudZone as unknown as Definition,
  "kit-co-brand-header": coBrandHeader as unknown as Definition,
  "kit-cover": cover as unknown as Definition,
  "kit-logo-cover": logoCover as unknown as Definition,
  "kit-logo-strip": logoStrip as unknown as Definition,
  "kit-partner-wall": partnerWall as unknown as Definition,
  "kit-service-card": serviceCard as unknown as Definition,
  "picture-with-caption": pictureWithCaption as unknown as Definition,
  statement: statement as unknown as Definition,
}

export const featureCards = featureCardsData as unknown as Definition

export const prototypeTrees = expanded as unknown as Readonly<
  Record<string, readonly { readonly given: Readonly<Record<string, unknown>>; readonly tree: Layer }[]>
>

const drawn =
  (name: string): DrawPart =>
  (props, place) => {
    const { children, ...rest } = place as { readonly children?: readonly Layer[] }
    return {
      type: "frame",
      name: `part ${name}`,
      props: { part: name, given: props, place: rest },
      ...(children === undefined ? {} : { children }),
    }
  }

const codeParts = new Set(["caption", "card", "header", "icon-badge", "kicker", "picture-mask"])

export const parts: Parts = (name) => (codeParts.has(name) ? drawn(name) : undefined)

export const partsWith =
  (held: Readonly<Record<string, Definition>>): Parts =>
  (name) =>
    Object.hasOwn(held, name) ? held[name] : parts(name)

const isAlias = (value: string): boolean => value.length > 2 && value.startsWith("{") && value.endsWith("}")

export const resolve = (value: unknown): unknown => {
  if (typeof value === "string") return isAlias(value) ? 8 : value
  if (Array.isArray(value)) return value.map(resolve)
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, resolve(each)]))
}
