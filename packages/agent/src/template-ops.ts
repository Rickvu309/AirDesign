import {
  agentTemplateLimits,
  fileWords,
  readTemplateAsk,
  readTemplatesAsk,
  type TemplateSummary,
} from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"

import { hostRefused, refused, type Answer } from "./answer.js"
import type { AccountHost } from "./operation.js"

type TemplateVerb = "templates" | "template"

export const templateMissing =
  "No template with this id is open to you. templates() lists the ones you can use; a Restricted template opens only to the people its owner invites."

export const templatePublishFirst = (product: Product): string =>
  `This template is not published yet, so no ${fileWords[product].file} can start from it. Publish it from its Share dialog first.`

export const templateImagesMissing =
  "This template's images are missing, so no file was made. Ask its creator to publish it again."

export type TemplateOpAnswer =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly answer: Answer }

function listedTemplate(summary: TemplateSummary) {
  return {
    id: summary.template,
    name: summary.name,
    description: summary.description,
    tags: summary.tags,
    author: summary.author,
    visibility: summary.visibility,
    ...(summary.product === undefined ? {} : { product: summary.product }),
    slides: summary.slideCount,
    uses: summary.useCount,
    mine: summary.mine,
    published: summary.publishedRev !== null,
  }
}

function readTemplate(summary: TemplateSummary) {
  const { fonts, colors, size } = summary.themeSummary
  return {
    ...listedTemplate(summary),
    outline: summary.slideOutline.slice(0, agentTemplateLimits.outline),
    ...(fonts === undefined ? {} : { fonts }),
    ...(colors === undefined ? {} : { colors }),
    ...(size === undefined ? {} : { size }),
    ...(summary.deck === undefined ? {} : { deck: summary.deck }),
  }
}

export async function runTemplateOp(host: AccountHost, verb: TemplateVerb, fields: unknown): Promise<TemplateOpAnswer> {
  const sent = fields === undefined ? {} : fields
  if (verb === "templates") {
    const asked = readTemplatesAsk(sent)
    if (!asked.ok) {
      const { ok: _ok, refusal, ...detail } = asked
      return { ok: false, answer: refused(refusal, detail) }
    }
    const found = await host.templates({
      query: asked.query,
      scope: asked.scope ?? "all",
      product: asked.product,
      limit: asked.limit ?? agentTemplateLimits.shown,
    })
    if (!found.ok) return { ok: false, answer: hostRefused(found) }
    return { ok: true, value: found.templates.map(listedTemplate) }
  }
  const asked = readTemplateAsk(sent)
  if (!asked.ok) {
    const { ok: _ok, refusal, ...detail } = asked
    return { ok: false, answer: refused(refusal, detail) }
  }
  const found = await host.template(asked.id)
  if (found.ok) return { ok: true, value: readTemplate(found.template) }
  if (found.refusal === "missing")
    return { ok: false, answer: refused("field", { field: "id", note: templateMissing }) }
  return { ok: false, answer: hostRefused(found) }
}
