import { creatorRoutes, templateRoutes as templateApi, type TemplateScope } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { loadFontLayout } from "@airdesign/fonts"
import { fontsFor } from "@airdesign/render"
import { useEffect, useState } from "react"
import { post } from "@/decks/deck-request"
import {
  listedOf,
  slidePreviewOf,
  type CommunityTab,
  type ListedTemplate,
  type SlidePreview,
  type TemplateSummary,
} from "@/templates/listed-template"

type Ask<Answer> = { readonly path: string; readonly result: (raw: unknown) => Answer }

async function ask<Answer>(route: Ask<Answer>, body: object): Promise<Answer | undefined> {
  try {
    return route.result(await post(route.path, body))
  } catch {
    return undefined
  }
}

const scopes: Readonly<Record<CommunityTab, TemplateScope>> = { explore: "community", shared: "shared", mine: "mine" }

export async function listTemplates(tab: CommunityTab): Promise<readonly ListedTemplate[] | undefined> {
  const answer = await ask(templateApi.list, { scope: scopes[tab] })
  return answer?.ok === true ? answer.templates.map((summary) => listedOf(summary, tab)) : undefined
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

const previews = new Map<string, Promise<SlidePreview | undefined>>()

export function readPreview(template: string, publishedRev: number | null): Promise<SlidePreview | undefined> {
  if (publishedRev === null) return Promise.resolve(undefined)
  const key = `${template}@${String(publishedRev)}`
  const known = previews.get(key)
  if (known !== undefined) return known
  const asked = ask(templateApi.preview, { template }).then((answer) => {
    const fold = foldOf(answer)
    if (fold === undefined) previews.delete(key)
    return fold === undefined ? undefined : slidePreviewOf(fold)
  })
  previews.set(key, asked)
  return asked
}

export function useSlidePreviews(templates: readonly ListedTemplate[]): ReadonlyMap<string, SlidePreview> {
  const [shown, setShown] = useState<ReadonlyMap<string, SlidePreview>>(new Map())
  useEffect(() => {
    void loadFontLayout().catch(() => undefined)
  }, [])
  useEffect(() => {
    let live = true
    const loader = fontsFor(document)
    for (const font of new Set(templates.flatMap((template) => template.fonts))) void loader?.load(font)
    for (const template of templates)
      void readPreview(template.id, template.publishedRev).then((preview) => {
        if (!live || preview === undefined) return
        setShown((was) => (was.get(template.id) === preview ? was : new Map(was).set(template.id, preview)))
      })
    return () => {
      live = false
    }
  }, [templates])
  return shown
}

export async function readCreator(handle: string) {
  const answer = await ask(creatorRoutes.profile, { handle })
  return answer?.ok === true ? answer : undefined
}

export async function startFromTemplate(template: string, name: string): Promise<string | undefined> {
  const answer = await ask(templateApi.use, name.trim() === "" ? { template } : { template, name })
  return answer?.ok === true ? answer.deck : undefined
}
