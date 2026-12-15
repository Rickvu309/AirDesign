import type { Kit } from "../../parts/index.js"
import { type Child, type LayoutFrame } from "../../tree/index.js"
import { drawPeep, peepChoices, type PeepLook } from "./draw.js"

export const personFaces = ["bust", "initials"] as const
export type PersonFace = (typeof personFaces)[number]

const clothes = [
  "{color.series.2}",
  "{color.series.3}",
  "{color.series.4}",
  "{color.series.5}",
  "{color.text.muted}",
] as const
const skins = ["light", "warm", "tan", "brown", "deep"] as const
const hairOnLight = ["black", "brown", "blonde", "auburn", "gray"] as const
const hairOnDark = ["blonde", "gray", "auburn", "{color.text.muted}"] as const
const faces = [
  "awe",
  "bigsmile",
  "blank",
  "calm",
  "cheeky",
  "cute",
  "driven",
  "explaining",
  "serious",
  "smile",
  "smile-big",
  "smile-teeth",
  "smile-teeth-gap",
  "solemn",
] as const

const choices = peepChoices()
const hair = choices.hair.filter((name) => name !== "bear")
const fnvOffset = Number.parseInt("2166136261")
const fnvPrime = Number.parseInt("16777619")

function mix(text: string): number {
  let hash = fnvOffset
  for (const char of text.trim().toLocaleLowerCase()) {
    hash ^= char.codePointAt(0)!
    hash = Math.imul(hash, fnvPrime)
  }
  return hash >>> 0
}

function pick<T>(pool: readonly T[], person: string, salt: string): T {
  return pool[mix(`${salt}\n${person}`) % pool.length]!
}

export function bustLook(person: string, lightOnDark: boolean): PeepLook {
  return {
    pose: choices.alias.pose.bust ?? "bust-tee",
    face: pick(faces, person, "face"),
    hair: pick(hair, person, "hair"),
    beard: "none",
    accessory: "none",
    skin: pick(skins, person, "skin"),
    hairInk: pick(lightOnDark ? hairOnDark : hairOnLight, person, "hairInk"),
    clothes: pick(clothes, person, "clothes"),
    ink: "{color.text.default}",
    light: "none",
    flip: "no",
  }
}

function isFrame(node: Child): node is LayoutFrame {
  return node.type === "frame" && Array.isArray(node.children)
}

function titled(node: Child, title: string): Child {
  const name = `${title} ${node.name}`
  if (!isFrame(node)) return { ...node, name }
  return { ...node, name, children: node.children.map((child) => titled(child, title)) }
}

const sides = {
  small: "{sizing.avatar.small}",
  medium: "{sizing.avatar.medium}",
  large: "{sizing.avatar.large}",
} as const

export function personBust(
  kit: { readonly number: (reference: `{${string}}`) => number; readonly lightOnDark: boolean },
  title: string,
  person: string,
  size: keyof typeof sides,
): LayoutFrame {
  return bustFrame(title, person, kit.number(sides[size]), kit.lightOnDark)
}

export function personMark(
  kit: Kit,
  title: string,
  person: string,
  size: keyof typeof sides,
  picture: string,
  face: PersonFace,
  appearance?: "portrait",
): Child {
  if (picture !== "")
    return kit.part("avatar", {
      name: title,
      person,
      picture,
      size,
      ...(appearance === undefined ? {} : { appearance }),
    })
  if (face === "initials") return kit.part("avatar", { name: title, person, size, appearance: "initials" })
  return personBust(kit, title, person, size)
}

export function bustFrame(title: string, person: string, side: number, lightOnDark: boolean): LayoutFrame {
  const drawn = drawPeep(bustLook(person, lightOnDark), side, side)
  return { ...drawn, name: title, children: drawn.children.map((child) => titled(child, title)) }
}
