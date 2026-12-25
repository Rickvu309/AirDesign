import { existsSync, readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { installStepsOf, renderLlmsTxt } from "../install/install-guide"
import { canonicalUrlFor, pageMetadata } from "../site/site-metadata"
import { docsPageOf, docsPages, readableMarkdown } from "./docs-pages"

const readme = readFileSync(new URL("../../../../README.md", import.meta.url), "utf8")
const walk = readFileSync(new URL("../../../../tests/self-host/walk.sh", import.meta.url), "utf8")
const shellBlock = (markdown: string) => /```sh\n([\s\S]*?)```/.exec(markdown)?.[1]

it("opens with four doors, for a deck, a page, an agent and a developer, and links every other docs page", () => {
  const entry = docsPageOf("/docs")?.markdown ?? ""
  const doors = [...entry.matchAll(/^## \[.+\]\((\/docs\/[a-z]+\/)\)$/gm)].map((match) => match[1])
  expect(doors).toEqual(["/docs/person/", "/docs/page/", "/docs/agent/", "/docs/developer/"])
  for (const page of docsPages.filter((each) => each.route !== "/docs"))
    expect(entry, `${page.route} is not linked from the docs entry page`).toContain(`](${page.route}/)`)
})

it("runs it yourself with the README's own command, the one the self-host walk runs", () => {
  const command = shellBlock(readme.slice(readme.indexOf("## Run it yourself")))
  expect(command).toContain("docker compose up")
  expect(shellBlock(docsPageOf("/docs/developer")?.markdown ?? "")).toBe(command)
  const walked = /^start="(.+)"$/m.exec(walk)?.[1]
  expect(command?.trim().split("\n").at(-1), "the README's last line is the command tests/self-host/walk.sh runs").toBe(
    walked,
  )
})

it("signs in a second account the way the README says", () => {
  const signIn = /^Open http:\/\/localhost:3000 .+$/m
  expect(signIn.exec(docsPageOf("/docs/developer")?.markdown ?? "")?.[0]).toContain(
    signIn.exec(readme)?.[0] ?? "the README's sign-in line",
  )
})

it("names every agent the connect page has lines for", () => {
  const named = installStepsOf("https://studio.airdesign.app").steps.filter((step) => step.lines.length > 0)
  const agent = docsPageOf("/docs/agent")?.markdown ?? ""
  for (const step of named) expect(agent).toContain(step.name)
})

it("links from the site's root only to a docs page or a site page", () => {
  const sitePage = (target: string) =>
    [".astro", ".ts", "/index.astro"].some((end) => existsSync(new URL(`../pages${target}${end}`, import.meta.url)))
  for (const page of docsPages)
    for (const [, target] of page.markdown.matchAll(/\]\((\/[^)#]*?)\/?(?:#[\w-]*)?\)/g)) {
      const docs = /^\/docs(?:\/([a-z-]+))?$/.exec(target ?? "")
      const reached =
        docs === null ? sitePage(target ?? "") : docsPages.some((each) => each.slug === (docs[1] ?? "index"))
      expect(reached, `${page.slug} links ${String(target)}, which the site does not serve`).toBe(true)
    }
})

it("lists every docs page in llms.txt, linked to its markdown", () => {
  const text = renderLlmsTxt("https://studio.airdesign.app")
  for (const page of docsPages)
    expect(text).toContain(`- [${page.title}](https://airdesign.app/docs/${page.slug}.md): ${page.description}`)
})

it("lists the pricing, licence, security and Enterprise pages in llms.txt", () => {
  const text = renderLlmsTxt("https://studio.airdesign.app")
  for (const route of ["/pricing", "/licence", "/security", "/enterprise"] as const) {
    const page = pageMetadata[route]
    expect(text).toContain(`- [${page.title}](${canonicalUrlFor(route)}): ${page.description}`)
  }
})

it("links llms.txt from the docs entry page", () => {
  expect(docsPageOf("/docs")?.markdown).toContain("](/llms.txt)")
})

it("serves markdown whose links leave the page whole for a reader with no site around it", () => {
  for (const page of docsPages) {
    const markdown = readableMarkdown(page, "https://airdesign.app")
    expect(markdown, page.slug).not.toMatch(/\]\(\//)
    for (const [, target] of markdown.matchAll(/\]\(https:\/\/airdesign\.app\/docs\/([a-z-]+)\.md/g))
      expect(
        docsPages.map((each) => each.slug),
        `${page.slug} links ${String(target)}`,
      ).toContain(target)
  }
})
