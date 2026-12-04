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

export const templatePage = 24

export type TemplatePage = { readonly templates: readonly ListedTemplate[]; readonly next: string | undefined }

export async function listTemplates(tab: CommunityTab, after?: string): Promise<TemplatePage | undefined> {
  const answer = await ask(templateApi.list, {
    scope: scopes[tab],
    limit: templatePage,
    ...(after === undefined ? {} : { after }),
  })
  return answer?.ok === true
    ? { templates: answer.templates.map((summary) => listedOf(summary, tab)), next: answer.next }
    : undefined
}

export async function readTemplate(template: string): Promise<TemplateSummary | undefined> {
  const answer = await ask(templateApi.get, { template })
  return answer?.ok === true ? answer.template : undefined
}

function foldOf(answer: { readonly ok: boolean; readonly fold?: unknown } | undefined): doom.Doom | undefined {
  return answer?.ok === true ? doom.readFold(answer.fold) : undefined
}

export async function readPublished(template: string): Promise<doom.Doom | undefined> {
  return foldOf(await ask(templateApi.published, { template }))
}

export function usePaintStart(templates: readonly ListedTemplate[]): void {
  useEffect(() => {
    void loadFontLayout().catch(() => undefined)
  }, [])
  useEffect(() => {
    const loader = fontsFor(document)
    for (const font of new Set(templates.flatMap((template) => template.fonts))) void loader?.load(font)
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
