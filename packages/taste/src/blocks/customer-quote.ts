import { aspect, BlockPropertyError, filled, picture, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

export const quoteRules = counts({ mostWords: 43 })

const severalQuotes = /[”"»]\s*\S{0,2}\s+[“"«]/u
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `customer-quote: ${note}`)
}

export const customerQuote = defineBlock({
  name: "customer-quote",
  need: "show",
  purpose: "Let a customer make the point in their own words, with their name, role and company.",
  guidance:
    "Use title for the claim the quote supports if the slide title does not already state it. Cut the words to the sentence that makes the point, at most 30 words, with an ellipsis (…) for any gap. Give person, role and company; for an interview quote without a name, give the role and the kind of organisation in role and leave person and company empty. Give picture only for a real photo of the person quoted, and logo only for the company's own logo with logoRatio its width over its height. One block holds one voice.",
  layout: "sequence",
  minimum: { w: "{sizing.customerQuote.minimum.w}" },
  props: {
    title: text("", titleMeaning),
    words: filled(
      "We cut the month-end close from nine days to four, and nobody works the weekend any more.",
      "one person's words on one line; a block holds one voice, so several quotes go in a quote wall",
    ),
    person: text("Maya Chen"),
    role: text("Finance Director"),
    company: text("Northwind"),
    picture: picture(),
    logo: picture(),
    logoRatio: aspect(3),
  },
  variants: [],
  build: ({ title, words, person, role, company, picture, logo, logoRatio }, kit) => {
    if (severalQuotes.test(words.trim()))
      refuse(
        "words",
        "one block holds one voice. Put several quotes in a quote wall, or one customer quote on each slide.",
      )
    const counted = words.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length
    if (counted > quoteRules.mostWords)
      refuse(
        "words",
        `the quote has ${String(counted)} words. Cut it to the sentence that makes the point, at most ${String(quoteRules.mostWords)} words, with an ellipsis (…) for any gap.`,
      )
    const named = person.trim() !== ""
    if (!named && picture !== "")
      refuse("picture", "a photo needs the name of the person quoted. Give person, or leave picture empty.")
    const firm = company.trim()
    if (logo !== "" && (!named || firm === ""))
      refuse("logo", "a logo needs the person quoted and their company. Give person and company, or leave logo empty.")
    const byline = [role.trim(), firm].filter((part) => part !== "").join(", ")
    const quote = kit.part("quote", { name: "Quote", words, person, role: byline, size: "large", attribution: "label" })
    const voice: Child =
      picture === ""
        ? quote
        : {
            type: "frame",
            name: "Voice",
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "row", gap: "{space.400}", padding: flat, align: "top-left" },
            },
            children: [kit.part("avatar", { name: "Photo", person, picture, size: "large" }), quote],
          }
    return {
      type: "frame",
      name: "Customer quote",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.statement.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
      },
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        ...(logo !== ""
          ? [
              kit.part("logo", {
                name: "Company",
                company: firm,
                picture: logo,
                ratio: logoRatio,
                align: "left",
                on: "slide",
              }),
            ]
          : []),
        voice,
      ],
    }
  },
})
