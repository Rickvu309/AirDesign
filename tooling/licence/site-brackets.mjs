import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const self = fileURLToPath(import.meta.url)
const root = path.resolve(path.dirname(self), "../..")
export const siteDist = path.join(root, "apps/site", "dist")

const htmlFiles = (folder) =>
  readdirSync(folder, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(".html"))
    .sort()

const shownText = (html) =>
  html
    .replace(/<(script|style|pre|code)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replaceAll("&#91;", "[")
    .replaceAll("&#93;", "]")

export const bracketFaults = (dist) =>
  htmlFiles(dist).flatMap((file) =>
    [...shownText(readFileSync(path.join(dist, file), "utf8")).matchAll(/\[[^\]\n]{1,120}\]/g)].map(
      ([words]) => `${file.split(path.sep).join("/")} shows ${words}`,
    ),
  )

if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  if (!existsSync(siteDist)) {
    console.error(
      "site-brackets reads the built site, and the site is not built. Build it with pnpm --filter @airdesign/site... run build.",
    )
    process.exit(1)
  }
  const faults = bracketFaults(siteDist)
  for (const fault of faults) console.error(fault)
  if (faults.length > 0) {
    console.error(
      "A visitor would read a placeholder. Fill the value with pnpm licence set legal.<name>=<value>, or show a sentence that says it is being settled. The rule: tooling/licence/site-brackets.rule.md",
    )
    process.exit(1)
  }
  console.log("site-brackets: no page of the built site shows a bracketed placeholder")
}
