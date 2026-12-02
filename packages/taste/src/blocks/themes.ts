import { BlockPropertyError, type Item, items, keysOf, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 2, most: 6, quoteWords: 33 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

type Theme = Item<"theme" | "quote" | "by", "raised">

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

const refuse = (note: string): never => {
  throw new BlockPropertyError("themes", `themes: ${note}`)
}

function checked(themes: readonly Theme[]): readonly Theme[] {
  if (themes.length < rules.fewest || themes.length > rules.most)
    refuse(
      `give two to six themes, three or four by default, not ${String(themes.length)}. ${themes.length < rules.fewest ? "One finding is a statement or a customer-quote block." : "Group related themes, or split them by audience across slides."}`,
    )
  themes.forEach(({ theme, quote, by, raised = "" }, at) => {
    const n = String(at + 1)
    if (theme.trim() === "") refuse(`give theme ${n} a name that states the finding`)
    if (quote.trim() === "" && raised.trim() === "")
      refuse(
        `theme ${n} has neither a quote nor a count of who raised it. Give it one, or drop it: nothing supports it.`,
      )
    if (quote.trim() !== "" && by.trim() === "")
      refuse(`say who gave theme ${n}'s quote, as a role or a group, never a private person's name`)
    if (wordsIn(quote) > rules.quoteWords)
      refuse(
        `theme ${n}'s quote runs past about thirty words. Edit it to the passage that makes the point and mark cuts with an ellipsis.`,
      )
  })
  return themes
}

export const themes = defineBlock({
  name: "themes",
  need: "state",
  purpose: "Report what interviews or research found.",
  guidance:
    "Give three or four themes, six at most, the most often raised first. Name each theme as a finding about what people believe, do or need, never a topic. Back each with a quote of about thirty words or fewer, edited to the passage that makes the point and attributed to a role or group, and with how many raised it, such as 9 of 18 managers. A theme with no quote shows the count alone.",
  layout: "grid",
  minimum: { w: "{sizing.themes.minimum.w}" },
  props: {
    themes: items(
      ["theme", "quote", "by"],
      [
        {
          theme: "Managers need the rota two weeks ahead",
          quote:
            "When the rota lands on Thursday for Monday, half my team has already promised that weekend to something else.",
          by: "Store manager, Lyon",
          raised: "12 of 18 managers",
        },
        {
          theme: "Staff swap shifts by text, outside the app",
          quote:
            "Nobody uses the app to swap. They agree it on WhatsApp, and I find out when the wrong person turns up.",
          by: "Store manager, Lille",
          raised: "9 of 18 managers",
        },
        {
          theme: "Managers trust their own forecast over the system's",
          quote:
            "The system told me to cut two people on the Saturday before Christmas. I ignored it, and we still ran out of hands by eleven.",
          by: "Store manager, Nantes",
          raised: "7 of 18 managers",
        },
      ],
      { min: 1, max: 12 },
      ["raised"],
    ),
  },
  variants: [],
  build: ({ themes: given }, kit) => {
    const keys = keysOf(checked(given).map(({ theme }) => theme))
    const laid = given.flatMap(({ theme, quote, by, raised = "" }, at): Child[] => {
      const key = keys[at]!
      const count =
        raised.trim() === ""
          ? []
          : [kit.part("tag", { name: `Raised: ${key}`, text: raised.trim(), appearance: "caption" })]
      const quoted = quote.trim() !== ""
      const named: Child = {
        type: "frame",
        name: `Theme: ${key}`,
        props: {
          sizing: { w: "fill", h: "hug" },
          cell: { row: at, col: 0 },
          layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
        },
        children: [
          kit.part("header", { name: `Finding: ${key}`, text: theme.trim(), size: "smaller", lastWords: "together" }),
          ...(quoted ? count : []),
        ],
      }
      const said: Child = {
        type: "frame",
        name: `Evidence: ${key}`,
        props: {
          sizing: { w: "fill", h: "hug" },
          cell: { row: at, col: 1 },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
        },
        children: quoted
          ? [
              kit.part("quote", {
                name: `Quote: ${key}`,
                words: quote.trim(),
                person: "",
                role: by.trim(),
                size: "small",
              }),
            ]
          : count,
      }
      return [named, said]
    })
    return {
      type: "frame",
      name: "Themes",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: [{ fr: "{layout.region.themes.nameShare}" }, { fr: "{layout.region.themes.quoteShare}" }],
          rows: given.map(() => "hug" as const),
          gap: "{gap.section}",
          padding: flat,
        },
      },
      children: laid,
    }
  },
})
