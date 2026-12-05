import { textLayer } from "../parts/text-layer.js"
import { BlockPropertyError, filled, items, counts } from "../block-props.js"
import { drawBlock, type Child, type LayoutFrame, type PartNode } from "../block-tree.js"
import { codeExcerpt, codeLines } from "../code-property.js"
import { defineBlock } from "./define-block.js"

const limits = counts({ lines: 12, columns: 80, notes: 2 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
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
  return drawBlock({
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{part.footnote.gap}", padding: flat, align: "top-left" },
    },
    children: [
      textLayer(
        { name: `${name} number`, text: `[${String(number)}]`, emphasis: "default" },
        { ...look, hug: true, figures: "tabular", bold: true },
      ),
      textLayer({ name: `${name} text`, text, emphasis: "default" }, { ...look, lastWordsTogether: true }),
    ],
  })
}

function besideListing(snippet: PartNode, notes: ReadonlyMap<number, Child>, lines: readonly string[]): LayoutFrame {
  return {
    type: "frame",
    name: "Annotated listing",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "top-left" },
    },
    children: [
      snippet,
      {
        type: "frame",
        name: "Line notes",
        props: {
          box: { x: 0, y: 0, w: "{sizing.codeBlock.notes}", h: 0, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "hug" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
        },
        children: lines.map((_, at) => {
          const number = at + 1
          const note = notes.get(number)
          return {
            type: "frame",
            name: `Note at line ${String(number)}`,
            props: {
              box: { x: 0, y: 0, w: 0, h: "{part.code-snippet.height}", rotation: 0, flipH: false, flipV: false },
              sizing: { w: "fill", h: "fixed" },
              layout: { mode: "column", gap: 0, padding: flat, align: "center-left" },
            },
            children: note === undefined ? [] : [note],
          }
        }),
      },
    ],
  }
}

export const codeBlock = defineBlock({
  name: "code-block",
  need: "show",
  purpose: "Show how a short code excerpt works.",
  guidance:
    'Introduce the excerpt with one sentence that says what to look for. Use a language or file name as the code label. Preserve indentation and show omissions with a comment in the language’s syntax. Break lines at syntactically valid points before they reach 80 characters or run past the box. Give up to two notes, each with its visible line number as text, such as { line: "8", text: "Low numbers first." }.',
  layout: "sequence",
  forms: ["beside", "below"],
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
    const snippet = kit.part("code-snippet", { code, highlights: annotations.map(({ number }) => number) })
    const notesByLine = new Map(annotations.map(({ number, text }) => [number, footnote(number, text)]))
    const listing = kit.part(
      "panel",
      { name: "Listing", title: "" },
      { children: beside ? [besideListing(snippet, notesByLine, lines)] : [snippet] },
    )
    const listingInset = "{space.300}"

    return {
      type: "frame",
      name: "Code block",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.codeBlock.w}",
          h: "{layout.region.codeBlock.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: beside ? "{space.400}" : "{gap.related}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("code-mark", {
          name: "Introduction",
          before: "In ",
          code: file,
          after: `, ${introduction}`,
          emphasis: "emphasised",
        }),
        {
          ...listing,
          props: {
            ...listing.props,
            layout: {
              mode: "column",
              gap: "{part.panel.gap}",
              padding: { t: listingInset, r: listingInset, b: listingInset, l: listingInset },
              align: "top-left",
            },
          },
        },
        ...(beside ? [] : notesByLine.values()),
      ],
    }
  },
})
