import { offeredProducts } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { sampleDeck, sampleSlides } from "@/samples/sample-slides"
import { samplePages } from "@/templates/page-sample"
import type { PreviewedTemplate } from "@/templates/template-preview-page"
import type { TemplateCreator } from "@/templates/creator-profile-page"
import type { ListedTemplate, SlidePreview, TemplateAuthor } from "@/templates/listed-template"
import { templateRoutes } from "@/templates/template-routes"

import { poolKey, type CommunityPools } from "@/templates/template-pages"

type SampleTemplate = ListedTemplate & { readonly doom: doom.Doom }

const linh: TemplateAuthor = { name: "Linh Nguyen", handle: "linh" }
const david: TemplateAuthor = { name: "David Chen", handle: "davidc" }
const hana: TemplateAuthor = { name: "Hana Sato", handle: "hana" }
const marcus: TemplateAuthor = { name: "Marcus Wu", handle: "marcus" }
const tuan: TemplateAuthor = { name: "Tuan Tran", handle: "tuan" }
const ada: TemplateAuthor = { name: "Ada Lovelace", handle: "ada" }

export const sampleCreator: TemplateCreator = {
  ...linh,
  bio: "Product design lead sharing clear fundraising, board review, and product launch decks.",
  templates: 8,
  uses: 640,
}

function themedFold(source: doom.Doom, styleId: string): doom.Doom {
  const chosen = style(styleId)
  if (chosen === undefined) return source
  const nodes = new Map(source.nodes)
  for (const [id, node] of nodes) {
    if (node.type === "deck") {
      nodes.set(id, { ...node, theme: chosen.theme })
      break
    }
  }
  return { ...source, nodes }
}

const placeholders: Readonly<Record<string, string>> = {
  "Annual strategy review": "Strategy Growth Template",
  "Annual strategy review 2026": "Quarterly Strategy 2026",
  "Scaling profitable growth across three markets": "Scaling growth across core customer segments",
  "Where we invest, what we stop, and how we will measure it":
    "Key priorities, resource focus, and quarterly milestones",
  "Revenue grew 12% while gross margin held at 31%": "Core revenue rose 18% while margin held at 34%",
  "$4.2M": "$2.4M",
  "31%": "34%",
  "218": "140",
  "2.1%": "1.8%",
  "Source: Company finance, fiscal years 2024 and 2025": "Source: Sample internal dataset",
}

function placeholderOf(chars: string): string | undefined {
  return chars.startsWith("Board of Directors") ? "Leadership Team, Q1 2026" : placeholders[chars]
}

function placeholderEdit(): doom.Edit {
  const writes = sampleDeck.edit.writes.map((write): doom.Write => {
    if (write.prop === "name" && typeof write.value === "string") {
      const next = placeholderOf(write.value)
      return next === undefined ? write : { ...write, value: next }
    }
    if (write.prop === "text" && typeof write.value === "object" && write.value !== null && "chars" in write.value) {
      const text = write.value as doom.Text
      const next = placeholderOf(text.chars)
      if (next === undefined) return write
      const firstSpan = text.spans[0]
      const spans: readonly doom.Span[] = firstSpan === undefined ? [] : [{ ...firstSpan, end: next.length }]
      return { ...write, value: { ...text, chars: next, spans } }
    }
    return write
  })
  return { ...sampleDeck.edit, writes }
}

const placeholderFold = (() => {
  const applied = doom.applyEdit(doom.emptyDoom, { ...placeholderEdit(), rev: doom.rev(1) })
  return doom.isRefusal(applied) ? sampleDeck.doom : applied
})()

const slideValues = Object.values(sampleSlides)
const foldFor = (index: number, styleId: string) =>
  themedFold(slideValues[index % slideValues.length]?.doom ?? sampleDeck.doom, styleId)

function firstSlideOf(fold: doom.Doom): SlidePreview | undefined {
  const slide = doom.slidesOf(fold)[0]
  return slide === undefined ? undefined : { doom: fold, slide: slide.id }
}

const sample = (
  fields: Omit<SampleTemplate, "href" | "preview" | "product" | "access" | "slideCount" | "fonts"> &
    Partial<Pick<SampleTemplate, "access" | "slideCount" | "href">>,
): SampleTemplate => ({
  access: "community",
  product: doom.deckProduct(fields.doom),
  slideCount: doom.slidesOf(fields.doom).length,
  preview: firstSlideOf(fields.doom),
  fonts: [],
  href: templateRoutes.templatePreview,
  ...fields,
})

const communitySamples: readonly SampleTemplate[] = [
  sample({
    id: "strategy-growth",
    name: "Series B Growth Deck",
    description:
      "Seven-slide fundraising and strategy narrative with traction KPIs, bar and line charts, feature cards, and roadmap.",
    tags: ["Fundraising", "SaaS", "Editorial"],
    author: linh,
    uses: 142,
    doom: placeholderFold,
  }),
  sample({
    id: "board-review",
    name: "Quarterly Board Review",
    description: "Executive KPI summary and operating metrics designed for quarterly board packets.",
    tags: ["Board review", "Consulting", "Finance"],
    author: david,
    uses: 89,
    doom: foldFor(1, "consulting"),
  }),
  sample({
    id: "midnight-launch",
    name: "Midnight Launch Keynote",
    description: "High-contrast dark launch narrative for product announcements and customer demos.",
    tags: ["Product", "Launch", "Midnight"],
    author: hana,
    uses: 214,
    doom: foldFor(0, "midnight"),
  }),
  sample({
    id: "architecture-rfc",
    name: "System Architecture RFC",
    description: "Clean technical diagrams, service comparisons, and rollout plan for engineering reviews.",
    tags: ["Architecture", "Technical", "Engineering"],
    author: marcus,
    uses: 64,
    doom: foldFor(6, "technical"),
  }),
  sample({
    id: "revenue-charts",
    name: "Quarterly Sales & Pipeline",
    description: "Revenue pacing, segment breakdown, and forecast charts ready for commercial reviews.",
    tags: ["Sales", "Charts", "Editorial"],
    author: linh,
    uses: 118,
    doom: foldFor(3, "editorial"),
  }),
  sample({
    id: "card-grid-overview",
    name: "Product Capabilities Overview",
    description: "Structured capability cards and visual comparisons for enterprise customer pitches.",
    tags: ["Product", "Sales", "Neutral"],
    author: linh,
    uses: 96,
    doom: foldFor(2, "neutral"),
  }),
  sample({
    id: "line-growth",
    name: "Annual Operating Plan",
    description: "Multi-quarter trend charts, headcount plan, and budget trade-offs.",
    tags: ["Strategy", "Board review", "Consulting"],
    author: david,
    uses: 73,
    doom: foldFor(4, "consulting"),
  }),
  sample({
    id: "icon-workflow",
    name: "Customer Onboarding Playbook",
    description: "Step-by-step rollout checklist and milestone visuals for implementation teams.",
    tags: ["Sales", "Onboarding", "Editorial"],
    author: linh,
    uses: 158,
    doom: foldFor(5, "editorial"),
  }),
]

const [growth, board, launch, architecture, sales] = communitySamples as [
  SampleTemplate,
  SampleTemplate,
  SampleTemplate,
  SampleTemplate,
  SampleTemplate,
  ...SampleTemplate[],
]

const sharedSamples: readonly SampleTemplate[] = [
  { ...growth, id: "shared-series-b", slideCount: 7, access: "restricted" },
  { ...sales, id: "shared-sales", name: "Weekly Product Review", author: tuan, slideCount: 6, access: "everyone" },
  { ...launch, id: "shared-critique", name: "Design Critique Deck", author: hana, slideCount: 8, access: "restricted" },
]

const mineSamples: readonly SampleTemplate[] = [
  { ...growth, id: "mine-strategy", name: "Strategy Growth Template", author: ada, slideCount: 7 },
  {
    ...board,
    id: "mine-client-deck",
    name: "Partner QBR Deck",
    author: ada,
    slideCount: 9,
    uses: 19,
    access: "everyone",
  },
  {
    ...architecture,
    id: "mine-draft",
    name: "Q4 Hiring Plan",
    author: ada,
    slideCount: 5,
    uses: 0,
    access: "restricted",
  },
]

export const samplePools = {
  explore: { templates: communitySamples, next: undefined },
  shared: { templates: sharedSamples, next: undefined },
  mine: { templates: mineSamples, next: undefined },
} as const

export const samplePublished: readonly ListedTemplate[] = communitySamples.filter(
  (template) => template.author.handle === sampleCreator.handle,
)

export const samplePreviewed: PreviewedTemplate = {
  ...growth,
  author: linh,
  authorTemplates: sampleCreator.templates,
  styleName: "Editorial",
}

const [poster, report] = [
  sample({
    id: "launch-poster",
    name: "Launch Event Poster",
    description: "One bold poster and a matching one-page update for product launches and open days.",
    tags: ["Product", "Launch"],
    author: hana,
    uses: 97,
    doom: samplePages.poster,
    href: templateRoutes.pagePreview,
  }),
  sample({
    id: "one-page-update",
    name: "One-Page Quarterly Update",
    description: "Headline numbers, wins and risks on a single sheet.",
    tags: ["Board review", "Strategy"],
    author: marcus,
    uses: 53,
    doom: samplePages.report,
    href: templateRoutes.pagePreview,
  }),
] as const

const pageSamples: readonly SampleTemplate[] = [poster, report]
const minePages: readonly SampleTemplate[] = [
  { ...report, id: "mine-update", name: "Team Update", author: ada, access: "restricted", uses: 0 },
]

const listOf = (templates: readonly SampleTemplate[]) => ({ templates, next: undefined })

export const sampleMixedPools: CommunityPools = {
  explore: { ...listOf([growth, poster, board, launch, report, architecture, sales]), products: offeredProducts },
  [poolKey("explore", "deck")]: listOf([growth, board, launch, architecture, sales]),
  [poolKey("explore", "page")]: listOf(pageSamples),
  shared: samplePools.shared,
  mine: { ...listOf([...minePages, ...mineSamples]), products: offeredProducts },
  [poolKey("mine", "deck")]: samplePools.mine,
  [poolKey("mine", "page")]: listOf(minePages),
}

export const samplePagePreviewed: PreviewedTemplate = {
  ...poster,
  authorTemplates: 3,
  styleName: "Editorial",
}
