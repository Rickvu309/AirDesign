import type { TemplatePage } from "./template-pages"
import { creatorRoutes, templateRoutes as templateApi, type TemplateScope } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { loadFontLayout } from "@airdesign/fonts"
import { fontsFor } from "@airdesign/render"
import { useEffect } from "react"
import { post } from "@/decks/deck-request"
import { listedOf, type CommunityTab, type ListedTemplate, type TemplateSummary } from "@/templates/listed-template"

type Ask<Answer> = { readonly path: string; readonly result: (raw: unknown) => Answer }

async function ask<Answer>(route: Ask<Answer>, body: object): Promise<Answer | undefined> {
  try {
    return route.result(await post(route.path, body))
  } catch {
    return undefined
  }
}

const scopes: Readonly<Record<CommunityTab, TemplateScope>> = { explore: "community", shared: "shared", mine: "mine" }

const templatePage = 24

export async function listTemplates(
  tab: CommunityTab,
  product?: doom.Product,
  after?: string,
): Promise<TemplatePage | "restart" | undefined> {
  const answer = await ask(templateApi.list, {
    scope: scopes[tab],
    limit: templatePage,
    ...(product === undefined ? {} : { product }),
    ...(after === undefined ? {} : { after }),
  })
  if (answer?.ok === false && answer.refusal === "field" && after !== undefined) return "restart"
  return answer?.ok === true
    ? {
        templates: answer.templates.map((summary) => listedOf(summary, tab)),
        next: answer.next,
        products: answer.products,
      }
    : undefined
}

export async function readTemplate(template: string): Promise<TemplateSummary | undefined> {
  const answer = await ask(templateApi.get, { template })
  return answer?.ok === true ? answer.template : undefined
}

export async function readPublished(template: string): Promise<doom.Doom | undefined> {
  const answer = await ask(templateApi.published, { template })
  return answer?.ok === true ? answer.fold : undefined
}

const fontsKey = "airdesign.template-fonts"
const fontsKept = 8

function rememberedFonts(): readonly string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(fontsKey) ?? "[]")
    return Array.isArray(kept)
      ? kept.filter((font): font is string => typeof font === "string").slice(0, fontsKept)
      : []
  } catch {
    return []
  }
}

function rememberFonts(fonts: readonly string[]): void {
  try {
    localStorage.setItem(fontsKey, JSON.stringify(fonts.slice(0, fontsKept)))
  } catch {
    return
  }
}

function startFonts(fonts: readonly string[]): void {
  const loader = fontsFor(document)
  for (const font of fonts) void loader?.load(font)
}

export function usePaintStart(templates: readonly ListedTemplate[]): void {
  useEffect(() => {
    void loadFontLayout().catch(() => undefined)
    startFonts(rememberedFonts())
  }, [])
  useEffect(() => {
    const fonts = [...new Set(templates.flatMap((template) => template.fonts))]
    startFonts(fonts)
    if (fonts.length > 0) rememberFonts(fonts)
  }, [templates])
}

export async function readCreator(handle: string) {
  const answer = await ask(creatorRoutes.profile, { handle })
  return answer?.ok === true ? answer : undefined
}

export async function startFromTemplate(template: string, name: string): Promise<string | undefined> {
  const answer = await ask(templateApi.use, name.trim() === "" ? { template } : { template, name })
  return answer?.ok === true ? answer.deck : undefined
}
