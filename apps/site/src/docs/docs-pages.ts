export type DocsRoute = "/docs" | `/docs/${string}`

export type DocsPage = {
  readonly slug: string
  readonly route: DocsRoute
  readonly title: string
  readonly description: string
  readonly order: number
  readonly markdown: string
}

const sources = import.meta.glob<string>("./*.md", { query: "?raw", import: "default", eager: true })

const frontmatter = /^---\n([\s\S]*?)\n---\n+/

const fields = {
  title: /^title: (.+)$/m,
  description: /^description: (.+)$/m,
  order: /^order: (.+)$/m,
} as const

function field(head: string, name: keyof typeof fields, file: string): string {
  const value = fields[name].exec(head)?.[1]
  if (value === undefined) throw new Error(`${file} has no ${name} in its frontmatter`)
  return value.startsWith('"') ? (JSON.parse(value) as string) : value
}

function pageOf(file: string, text: string): DocsPage {
  const slug = file.slice("./".length, -".md".length)
  const head = frontmatter.exec(text)
  if (head === null) throw new Error(`${file} starts with no frontmatter`)
  return {
    slug,
    route: slug === "index" ? "/docs" : `/docs/${slug}`,
    title: field(head[1] ?? "", "title", file),
    description: field(head[1] ?? "", "description", file),
    order: Number(field(head[1] ?? "", "order", file)),
    markdown: text.slice(head[0].length),
  }
}

export const docsPages: readonly DocsPage[] = Object.entries(sources)
  .map(([file, text]) => pageOf(file, text))
  .sort((left, right) => left.order - right.order)

export const docsPageOf = (route: string): DocsPage | undefined => docsPages.find((page) => page.route === route)

export const readableMarkdown = (page: DocsPage, origin: string): string =>
  page.markdown
    .replace(
      /\]\(\/docs\/([a-z-]*)\/?(#[\w-]+)?\)/g,
      (_, slug: string, anchor: string | undefined) =>
        `](${origin}/docs/${slug === "" ? "index" : slug}.md${anchor ?? ""})`,
    )
    .replace(/\]\(\//g, `](${origin}/`)
