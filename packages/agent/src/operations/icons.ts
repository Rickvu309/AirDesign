import { findIcons, iconPacks, type IconPack } from "@airdesign/catalog/icon-search"

import { told } from "../answer.js"
import { listed } from "../icon-names.js"
import { defineOperation } from "../operation.js"

const iconsShown = 12

const isPack = (pack: unknown): pack is IconPack => (iconPacks as readonly unknown[]).includes(pack)

export const icons = defineOperation({
  name: "icons",
  readsNoDeck: true,
  fields: ["query", "pack"],
  example: 'icons({ query: "load balancer", pack: "aws" })',
  run: (at, { query, pack }) => {
    if (typeof query !== "string")
      return at.refuse(
        told(false, {
          ok: false,
          refusal: "field",
          field: "query",
          note: 'field query. Give the words to look for, such as "load balancer".',
        }),
      )
    if (pack !== undefined && !isPack(pack))
      return at.refuse(
        told(false, {
          ok: false,
          refusal: "field",
          field: "pack",
          note: `field pack. ${String(pack)} is not a pack AirDesign holds. Name ${listed([...iconPacks])}, or leave pack out.`,
        }),
      )
    return findIcons(query, pack, iconsShown).map(({ name, label }) => ({ name, label }))
  },
})
