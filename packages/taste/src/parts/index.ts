import { markPart } from "../block-tree.js"
import { bigNumber } from "./big-number.js"
import { caption } from "./caption.js"
import type { Kit } from "./definition.js"
import { label } from "./label.js"
import { rule } from "./rule.js"

type Part = {
  readonly name: string
  readonly tier: "simple" | "compound"
  readonly build: (props: unknown, kit: Kit) => Parameters<typeof markPart>[0]
}

export const parts: readonly Part[] = [bigNumber, caption, label, rule]

const registered = new Map(parts.map((part) => [part.name, part]))

export function kitFor(owner: { readonly name: string; readonly tier?: Part["tier"] }): Kit {
  return {
    part(name, props = {}) {
      const part = registered.get(name)
      if (part === undefined) throw new Error(`${owner.name}: unknown part ${name}`)
      if (owner.tier === "compound" && part.tier !== "simple")
        throw new Error(`${owner.name}: use a simple part in place of ${name}`)
      return markPart(part.build(props, kitFor(part)))
    },
  }
}
