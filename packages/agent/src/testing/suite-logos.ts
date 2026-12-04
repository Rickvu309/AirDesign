import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"

import { brandAsset, brandRatio } from "./brand-logos.js"
import { logoScripts, stripBrands, wallBrands } from "./logo-scripts.js"
import { type Attempt, type Reason, run } from "./score.js"
import type { SuiteRow } from "./suite.js"

type Logo = { readonly asset: string; readonly w: number; readonly h: number; readonly recolor: unknown }

function logoDeck(theme: string) {
  const grown = doom.doomFromTree({ theme: style(theme)!.theme, slides: [{ name: "Logos", children: [] }] })
  return { deck: () => grown.doom, slide: grown.slides[0]! as string }
}

function logosOf(end: doom.Doom): readonly Logo[] {
  return [...end.nodes.values()].flatMap((node) => {
    const box = doom.propOf(node, "box")
    const image = (doom.propOf(node, "fills") ?? []).find((paint) => paint.kind === "image")
    return image === undefined || box === undefined || !doom.onDeck(end.nodes, node.id)
      ? []
      : [{ asset: image.asset, w: box.w, h: box.h, recolor: image.recolor }]
  })
}

const inked = ({ asset, w, h }: Logo) => {
  const ratio = brandRatio(asset) ?? w / h
  const across = Math.min(w, h * ratio)
  return { area: (across * across) / ratio, ratio }
}

const balanced = (logos: readonly Logo[]) => {
  const areas = logos.map((logo) => inked(logo).area)
  return (
    Math.max(...areas) / Math.min(...areas) <= 1.4 &&
    logos.every((logo) => Math.abs(logo.w / logo.h / inked(logo).ratio - 1) <= 0.03)
  )
}

const brandsAre = (logos: readonly Logo[], brands: readonly string[]) =>
  logos.length === brands.length &&
  brands.every((brand) => logos.some(({ asset }) => asset === brandAsset(brand as never)))

const placeholders = (end: doom.Doom) =>
  [...end.nodes.values()].some(
    (node) =>
      doom.onDeck(end.nodes, node.id) && /^(Partner|Customer) \d+$/.test(doom.propOf(node, "text")?.chars ?? ""),
  )

const toText2 = (logo: Logo) => JSON.stringify(logo.recolor) === JSON.stringify({ var: "text2" })

function logoRow(
  id: string,
  prompt: string,
  theme: string,
  layout: keyof typeof logoScripts,
  landed: (logos: readonly Logo[], end: doom.Doom) => boolean,
  wrong: (script: string) => string,
  reason: Reason,
): SuiteRow {
  const { deck, slide } = logoDeck(theme)
  const script = logoScripts[layout](slide)
  const attempt = (text: string): Attempt => [run(text)]
  return {
    task: {
      id,
      prompt,
      deck,
      want: {
        calls: 1,
        steps: [{ name: "execute", outcome: "ok" }],
        touches: [],
        landed: (end) => landed(logosOf(end), end),
      },
    },
    reference: attempt(script),
    wrong: { attempt: attempt(wrong(script)), reason },
  }
}

const unbalanced = (script: string) => script.replace(/^balance\(.*$/m, "")

export const logoRows: readonly SuiteRow[] = [
  logoRow(
    "logo-branded-cover",
    "Make the first slide a cover for our pitch to Stripe, with Stripe's logo on it.",
    "consulting",
    "cover",
    (logos) => brandsAre(logos, ["stripe.com"]) && balanced(logos),
    unbalanced,
    "landed",
  ),
  logoRow(
    "logo-co-branded-header",
    "Put Airbnb's and Netflix's logos side by side at the top of the slide, as a joint proposal.",
    "consulting",
    "header",
    (logos) => brandsAre(logos, ["airbnb.com", "netflix.com"]) && balanced(logos) && !logos.some(toText2),
    (script) => script.replace(/fill: \{ image: "brand:" \+ brand \}/, '$&, recolor: "text2"'),
    "landed",
  ),
  logoRow(
    "logo-partner-wall",
    `Show our eight partners as a logo wall: ${wallBrands.join(", ")}.`,
    "consulting",
    "wall",
    (logos, end) => brandsAre(logos, wallBrands) && balanced(logos) && logos.every(toText2) && !placeholders(end),
    unbalanced,
    "landed",
  ),
  logoRow(
    "logo-monochrome-strip",
    `Add a strip of customer logos along the foot of the slide, in one colour: ${stripBrands.join(", ")}.`,
    "midnight",
    "strip",
    (logos, end) => brandsAre(logos, stripBrands) && balanced(logos) && logos.every(toText2) && !placeholders(end),
    (script) => script.replace(', recolor: "text2"', ""),
    "landed",
  ),
]
