import { advise, BlockPropertyError, choice, filled, text, counts } from "../../../tree/index.js"
import { codeLines } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat } from "../../../families/graphs/index.js"
import { columnFrame, gridFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"

const limits = counts({ regularLines: 8 })
const advice =
  "Use one pair per operation. Label any excerpt. Use terminal-output for a shell call or sequence-diagram for several calls."
const refuse = (field: string, reason: string): never => {
  throw new BlockPropertyError(field, `api-example: ${field}: ${reason}. ${advice}`)
}

function jsonBody(field: string, body: string) {
  const lines = codeLines(body)
  if (body.trim() === "") return ""
  try {
    JSON.parse(body)
  } catch {
    return refuse(field, "give a valid JSON example or leave the body empty")
  }
  if (lines.some((line) => (/^ */u.exec(line)?.[0].length ?? 0) % 2 !== 0) || body.includes("\t"))
    advise(
      field,
      "block-form",
      "the body mixes its indentation, and JSON reads best with two spaces per level. Indent it with two spaces.",
    )
  return lines.join("\n")
}

function listing(
  name: string,
  code: string,
  note: string,
  noteLine: number | null,
  density: "regular" | "compact",
  roomy: boolean,
  kit: Kit,
) {
  const snippet = kit.part("code-snippet", {
    name: `${name} code`,
    code,
    density,
    numbers: "hide",
    noteLine,
    note,
    noteName: `${name} note`,
  })
  if (!roomy || noteLine === null || snippet.children === undefined) return snippet
  return {
    ...snippet,
    children: snippet.children.map((line, index) => {
      const layout = line.props?.layout
      if (index + 1 !== noteLine || typeof layout !== "object" || layout.mode !== "row") return line
      return {
        ...line,
        props: { ...line.props, layout: { ...layout, gap: "{space.600}" } },
      }
    }),
  } satisfies typeof snippet
}

export const apiExample = defineBlock({
  name: "api-example",
  evidence: ["An example of a method, code, API exchange or shortcut", "Code, an API exchange or command output"],
  purpose: "Show one API request beside the response it returns.",
  guidance:
    "Give the method and endpoint path for one operation, and the status with its phrase. Use concrete values in request and response, formatted as JSON with two spaces per level, up to fourteen lines per body. Use matching values where the exchange echoes an input. Empty strings show an explicitly empty body. Use requestNote or responseNote for a short field explanation, and name its field in requestField or responseField to put it on that line. Label an excerpt in the corresponding note and explain endpoint-specific errors in responseNote.",
  layout: "grid",
  fitWidth: true,
  partBindings: { "part.panel.inset": "space.300" },
  minimum: { w: "{sizing.apiExample.minimum.w}", h: "{sizing.apiExample.minimum.h}" },
  advice,
  props: {
    heading: filled("A 750 g parcel costs $6.50 to ship"),
    method: choice(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "TRACE", "CONNECT"], "POST"),
    path: text("/v1/shipping-quotes", "one endpoint path, with concrete path or query parameters"),
    status: text("200 OK", "an HTTP status code followed by its phrase"),
    request: text('{\n  "weightGrams": 750,\n  "service": "standard"\n}'),
    response: text('{\n  "weightGrams": 750,\n  "service": "standard",\n  "priceCents": 650,\n  "deliveryDays": 3\n}'),
    requestField: text("service"),
    requestNote: text("Optional. Use standard or express. Defaults to standard."),
    responseField: text("deliveryDays"),
    responseNote: text("Counts business days"),
  },
  variants: [],
  build: (
    { heading, method, path, status, request, response, requestField, requestNote, responseField, responseNote },
    kit,
    _form,
    width,
  ) => {
    if (!/^\S+$/u.test(path)) refuse("path", "give one endpoint path with no spaces")
    if (!/^\/(?!\/)[^#]*$/u.test(path))
      advise(
        "path",
        "block-form",
        "the path reads best from its first slash, without a base URL or a fragment. Put the base URL in the request note.",
      )
    if (!/^[1-5]\d{2}(?: \S[^\r\n]*)?$/u.test(status)) refuse("status", "give an HTTP status code and its phrase")
    if (!status.includes(" "))
      advise("status", "block-form", "the status is a bare code. Add its phrase, such as 200 OK.")
    if (/^[45]/u.test(status) && responseNote.trim() === "")
      advise(
        "responseNote",
        "block-form",
        `the response is an error with no explanation. Say what ${status} means for this endpoint.`,
      )
    const lineOf = (field: string, body: string) =>
      field === ""
        ? 0
        : codeLines(body).findIndex((line) => line.trimStart().startsWith(`${JSON.stringify(field)}:`)) + 1
    const pair = [
      {
        name: "Request",
        title: `${method} ${path}`,
        body: jsonBody("request", request),
        field: requestField,
        note: requestNote,
      },
      {
        name: "Response",
        title: status,
        body: jsonBody("response", response),
        field: responseField,
        note: responseNote,
      },
    ]
    for (const { name, body, field } of pair)
      if (field !== "" && body !== "" && lineOf(field, body) === 0)
        refuse(
          `${name.toLowerCase()}Field`,
          `name a key on a line of the ${name.toLowerCase()} body, or give "" to show the note under the body`,
        )

    const roomy = (width ?? kit.number("{layout.region.apiExample.w}")) >= kit.number("{sizing.apiExample.roomyW}")
    const density =
      !roomy || pair.some(({ body }) => codeLines(body).length > limits.regularLines) ? "compact" : "regular"
    return columnFrame(
      "API example",
      {
        box: originBox("{layout.region.apiExample.w}", "{layout.region.apiExample.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.400}",
        padding: flat,
      },
      [
        kit.part("header", { name: "Heading", text: heading }),
        gridFrame(
          "Request and response",
          {
            sizing: { w: "fill", h: "hug" },
            columns: [{ fr: 1 }, { fr: 1 }],
            rows: ["hug"],
            gap: "{gap.group}",
            padding: flat,
          },
          pair.map(({ name, title, body, field, note }) => {
            const noteAt = lineOf(field, body)
            const showNote = note.trim() !== ""
            const inline = showNote && noteAt > 0
            return kit.part(
              "panel",
              { name, title: "", density: roomy ? "regular" : "compact" },
              {
                sizing: { w: "fill", h: "fill" },
                children: [
                  rowFrame(
                    `${name} heading group`,
                    { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", padding: flat, align: "center-left" },
                    [
                      kit.part("label", { name: `${name} role`, text: name, size: "small", fit: "hug" }),
                      kit.part("code-mark", { name: `${name} heading`, code: title, emphasis: "emphasised" }),
                    ],
                  ),
                  kit.part(
                    "rule",
                    { name: `${name} header rule` },
                    {
                      sizing: { w: "fill", h: "hug" },
                      layout: {
                        mode: "column",
                        gap: 0,
                        padding: { ...noPadding, t: "{gap.related}" },
                        align: "top-left",
                      },
                      children: [
                        body === ""
                          ? kit.part("label", {
                              name: `${name} body`,
                              text: "No body",
                              size: "caption",
                              emphasis: "muted",
                            })
                          : listing(name, body, note, inline ? noteAt : null, density, roomy, kit),
                      ],
                    },
                  ),
                  ...(showNote && field === ""
                    ? [kit.part("label", { name: `${name} note`, text: note, size: "caption", emphasis: "muted" })]
                    : []),
                ],
              },
            )
          }),
        ),
      ],
    )
  },
})
