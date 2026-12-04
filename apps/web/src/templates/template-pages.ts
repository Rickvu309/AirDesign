import type { ListedTemplate } from "./listed-template"

export type TemplatePage = { readonly templates: readonly ListedTemplate[]; readonly next: string | undefined }

export type PageRead = (after?: string) => Promise<TemplatePage | "restart" | undefined>

export async function morePool(held: TemplatePage, read: PageRead): Promise<TemplatePage | undefined> {
  const page = await read(held.next)
  if (page === "restart") {
    const fresh = await read()
    return fresh === "restart" ? undefined : fresh
  }
  if (page === undefined) return undefined
  const shown = new Set(held.templates.map((each) => each.id))
  return { templates: [...held.templates, ...page.templates.filter((each) => !shown.has(each.id))], next: page.next }
}
