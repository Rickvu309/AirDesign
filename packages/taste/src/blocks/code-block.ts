import { textLayer } from "../parts/text-layer.js"
import { BlockPropertyError, filled, items, counts } from "../block-props.js"
import {
  drawBlock,
  type Child,
  type LayoutFrame,
  type PartNode,
  columnFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../block-tree.js"
import { codeExcerpt, codeLines } from "../code-property.js"
import { defineBlock } from "./define-block.js"

const limits = counts({ lines: 12, columns: 80, notes: 2 })
const listingInset = "{space.300}"
const sample = [
  "function readyJobs(queue) {",
  "  const ready = queue.filter(job => {",
  '    return job.status === "ready";',
  "  });",
  "  // Input validation omitted.",
  "",
  "  return ready.sort((a, b) => {",
  "    return a.priority - b.priority;",
  "  });",
  "}",
].join("\n")

function footnote(number: number, text: string) {
  const name = `Line ${String(number)} note`
  const look = { style: "body2", size: "{part.footnote.size}", color: { var: "text2" } } as const
  return drawBlock(
    rowFrame(name, { sizing: { w: "fill", h: "hug" }, gap: "{part.footnote.gap}" }, [
      textLayer(
        { name: `${name} number`, text: `[${String(number)}]`, emphasis: "default" },
        { ...look, hug: true, figures: "tabular", bold: true },
      ),
      textLayer({ name: `${name} text`, text, emphasis: "default" }, { ...look, lastWordsTogether: true }),
    ]),
  )
}

function besideListing(listing: PartNode, notes: ReadonlyMap<number, Child>, lines: readonly string[]): LayoutFrame {
  return rowFrame("Annotated listing", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [
    listing,
    columnFrame(
      "Line notes",
      {
        box: originBox("{sizing.codeBlock.notes}", 0),
        sizing: { w: "fixed", h: "hug" },
        padding: { ...noPadding, t: listingInset },
      },
      lines.map((_, at) => {
        const number = at + 1
        const note = notes.get(number)
        return columnFrame(
          `Note at line ${String(number)}`,
          { box: originBox(0, "{part.code-snippet.height}"), sizing: { w: "fill", h: "fixed" }, align: "center-left" },
          note === undefined ? [] : [note],
        )
      }),
    ),
  ])
}

export const codeBlock = defineBlock({
  name: "code-block",
  need: "show",
  purpose: "Show how a short code excerpt works.",
  guidance:
    'Introduce the excerpt with one sentence that says what to look for. Use a language or file name as the code label. Preserve indentation and show omissions with a comment in the language’s syntax. Break lines at syntactically valid points before they reach 80 characters or run past the box. Give up to two notes, each with its visible line number as text, such as { line: "8", text: "Low numbers first." }.',
  layout: "sequence",
  forms: ["beside", "below"],
  partBindings: { "part.code-snippet.height": "layout.region.codeBlock.line.h" },
  minimum: { w: "{sizing.codeBlock.minimum.w}", h: "{sizing.codeBlock.minimum.h}" },
  props: {
    introduction: filled("the function returns ready jobs in ascending priority order."),
    file: filled("queue.js", "the language or file name"),
    code: codeExcerpt(sample),
    notes: items(
      ["line", "text"],
      [
        { line: "3", text: "Keep ready jobs." },
        { line: "8", text: "Low numbers first." },
      ],
      { min: 0, max: 99 },
    ),
  },
  variants: [],
  advice: "Break the code at a valid boundary or move the full listing to an appendix.",
  build: ({ introduction, file, code, notes }, kit, form) => {
    const lines = codeLines(code)
    if (lines.length > limits.lines)
      throw new BlockPropertyError(
        "code",
        "code-block: show up to 12 lines. Split the listing across code-block blocks or move the full listing to an appendix.",
      )
    if (lines.some((line) => [...line].length > limits.columns))
      throw new BlockPropertyError("code", "code-block: break lines at a valid boundary within 80 characters.")
    if (notes.length > limits.notes)
      throw new BlockPropertyError(
        "notes",
        "code-block: use up to two notes. Split the listing across code-block blocks.",
      )
    const annotations = notes
      .map(({ line, text }) => {
        const number = Number(line)
        if (!/^\d+$/u.test(line) || number < 1 || number > lines.length || text.trim() === "" || text.includes("\n"))
          throw new BlockPropertyError(
            "notes",
            "code-block: give each note one short explanation and a visible line number.",
          )
        return { number, text }
      })
      .toSorted((left, right) => left.number - right.number)
    if (new Set(annotations.map(({ number }) => number)).size !== annotations.length)
      throw new BlockPropertyError("notes", "code-block: give each noted line one explanation.")

    const beside = form === "beside" && annotations.length > 0
    const heading = `In ${file}, ${introduction}`
    const snippet = kit.part("code-snippet", { code, highlights: annotations.map(({ number }) => number) })
    const notesByLine = new Map(annotations.map(({ number, text }) => [number, footnote(number, text)]))
    const listing = kit.part("panel", { name: "Listing", title: "" }, { children: [snippet] })
    const sideInset = beside ? 0 : listingInset
    const paddedListing = {
      ...listing,
      props: {
        ...listing.props,
        layout: {
          mode: "column",
          gap: "{part.panel.gap}",
          padding: { t: listingInset, r: sideInset, b: listingInset, l: sideInset },
          align: "top-left",
        },
      },
    } satisfies PartNode

    return columnFrame(
      "Code block",
      {
        box: originBox("{layout.region.codeBlock.w}", "{layout.region.codeBlock.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: beside ? "{space.400}" : "{gap.related}",
      },
      [
        drawBlock({
          type: "shape",
          name: "Introduction",
          props: {
            geometry: { kind: "rect" },
            sizing: { w: "fill", h: "hug" },
            text: {
              chars: heading,
              spans: [{ end: heading.length, bold: true, color: { var: "text" } }],
              paras: [{}],
              style: "body2",
              resize: "height",
              alignV: "top",
              wrap: "words",
            },
          },
        }),
        ...(beside ? [besideListing(paddedListing, notesByLine, lines)] : [paddedListing, ...notesByLine.values()]),
      ],
    )
  },
})
