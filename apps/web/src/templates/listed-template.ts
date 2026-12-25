import { templateMediaPath, type templateRoutes as templateApi } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { templateCopy, type GeneralAccess } from "@/copy/template-copy"
import { productOf } from "@/decks/deck-listing"
import { templatePaths } from "@/templates/template-routes"

export type CommunityTab = "explore" | "shared" | "mine"

export type TemplateSummary = Extract<
  ReturnType<(typeof templateApi)["get"]["result"]>,
  { readonly ok: true }
>["template"]

export type AssetUrl = (asset: string) => string | undefined

export type SlidePreview = { readonly doom: doom.Doom; readonly slide: doom.NodeId; readonly assetUrl?: AssetUrl }

export type TemplateAuthor = { readonly name: string; readonly handle: string }

export type ListedTemplate = {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly tags: readonly string[]
  readonly access: GeneralAccess
  readonly author: TemplateAuthor
  readonly product: doom.Product
  readonly uses: number
  readonly slideCount: number
  readonly preview: SlidePreview | undefined
  readonly fonts: readonly string[]
  readonly href: string
}

export function listedOf(summary: TemplateSummary, tab: CommunityTab): ListedTemplate {
  return {
    id: summary.template,
    name: summary.name,
    description: summary.description,
    tags: summary.tags,
    access: summary.visibility,
    author: summary.author,
    product: productOf(summary),
    uses: summary.useCount,
    slideCount: summary.slideCount,
    preview: previewOf(summary),
    fonts:
      summary.themeSummary.fonts === undefined
        ? []
        : [summary.themeSummary.fonts.heading, summary.themeSummary.fonts.body],
    href:
      tab === "mine" && summary.deck !== undefined
        ? templatePaths.deck(summary.deck)
        : templatePaths.template(summary.template),
  }
}

export function authorName(author: TemplateAuthor): string {
  return author.name.trim() === "" ? `@${author.handle}` : author.name
}

export function initialOf(name: string): string {
  return Array.from(name.replace(/^@/, "").trim())[0]?.toUpperCase() ?? "A"
}

const avatarTones = ["bg-primary-strong", "bg-navy", "bg-ink", "bg-positive-text"] as const

export function avatarTone(handle: string): string {
  let sum = 0
  for (const char of handle) sum = (sum * 31 + (char.codePointAt(0) ?? 0)) % 9973
  return avatarTones[sum % avatarTones.length] ?? avatarTones[0]
}

export function templateAssets(template: string, card = false): AssetUrl {
  return (asset) => (/^[0-9a-f]{64}$/.test(asset) ? templateMediaPath(template, asset, card) : undefined)
}

function previewOf(summary: TemplateSummary): SlidePreview | undefined {
  const fold = summary.preview === undefined ? undefined : doom.readFold(summary.preview)
  const slide = fold === undefined ? undefined : doom.slidesOf(fold)[0]
  return fold === undefined || slide === undefined
    ? undefined
    : { doom: fold, slide: slide.id, assetUrl: templateAssets(summary.template, true) }
}

const tagged = (template: ListedTemplate, category: string) =>
  template.tags.some((tag) => tag.toLowerCase() === category.toLowerCase())

export function templateMarker(products: readonly doom.Product[]): (product: doom.Product) => doom.Product | undefined {
  const marked = products.some((product) => product !== productOf({}))
  return (product) => (marked ? product : undefined)
}

export function categoriesIn(templates: readonly ListedTemplate[], chosen?: string): readonly string[] {
  return [
    templateCopy.allCategories,
    ...templateCopy.categoryNames.filter(
      (category) => category === chosen || templates.some((template) => tagged(template, category)),
    ),
  ]
}

export function templatesMatching(
  templates: readonly ListedTemplate[],
  category: string,
  query: string,
): readonly ListedTemplate[] {
  const wanted = query.trim().toLowerCase()
  return templates.filter((template) => {
    const inCategory = category === templateCopy.allCategories || tagged(template, category)
    const found =
      wanted === "" ||
      template.name.toLowerCase().includes(wanted) ||
      template.description.toLowerCase().includes(wanted) ||
      authorName(template.author).toLowerCase().includes(wanted) ||
      template.tags.some((tag) => tag.toLowerCase().includes(wanted))
    return inCategory && found
  })
}
