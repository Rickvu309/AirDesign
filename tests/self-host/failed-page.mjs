import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

export const limits = { text: 4000, log: 200, entries: 40, line: 300, wait: 10_000, start: 120, listed: 6 }

const removed = "[removed]"

export function cleanAddress(address) {
  try {
    const url = new URL(address)
    const keys = [...new Set(url.searchParams.keys())]
    const query = keys.length === 0 ? "" : `?${keys.map((key) => `${key}=`).join("&")}`
    return `${url.origin === "null" ? `${url.protocol}` : url.origin}${url.pathname}${query}`
  } catch {
    return scrub(String(address), [])
  }
}

export function scrub(text, secrets) {
  let kept = String(text)
  for (const secret of secrets)
    if (typeof secret === "string" && secret.length >= 4) kept = kept.split(secret).join(removed)
  return kept
    .replace(
      /(["']?(?:authorization|proxy-authorization|cookie|set-cookie|x-api-key)["']?\s*[:=]\s*)"[^"\n]*"/gi,
      `$1"${removed}"`,
    )
    .replace(/^(\s*(?:authorization|proxy-authorization|cookie|set-cookie|x-api-key)\s*[:=]).*$/gim, `$1 ${removed}`)
    .replace(/\bBearer\s+[\w.~+/=-]+/gi, `Bearer ${removed}`)
    .replace(/\bsk-ant-[\w-]+/g, removed)
    .replace(/([?&][\w.%[\]-]+)=[^\s&#"'<>)]*/g, "$1=")
}

function line(text, secrets) {
  const flat = scrub(text, secrets).replace(/\s+/g, " ").trim()
  return flat.length > limits.line ? `${flat.slice(0, limits.line)}...` : flat
}

function distinct(entries) {
  const counts = new Map()
  for (const entry of entries) counts.set(entry, (counts.get(entry) ?? 0) + 1)
  return [...counts].map(([entry, count]) => (count === 1 ? entry : `${entry} (x${String(count)})`))
}

function code(text) {
  return `\`${String(text)
    .replace(/[`\n\r]/g, " ")
    .trim()}\``
}

export function watch(page) {
  const activity = { console: [], requests: [] }
  const keep = (list, entry) => {
    if (list.length < limits.entries) list.push(entry)
  }
  page.on("console", (message) => {
    if (message.type() === "error") keep(activity.console, message.text())
  })
  page.on("pageerror", (error) => keep(activity.console, `page error: ${error.message}`))
  page.on("requestfailed", (request) =>
    keep(activity.requests, {
      method: request.method(),
      address: request.url(),
      status: request.failure()?.errorText ?? "failed",
    }),
  )
  page.on("response", (response) => {
    const status = response.status()
    if (status < 200 || status > 299)
      keep(activity.requests, { method: response.request().method(), address: response.url(), status })
  })
  return {
    activity,
    reset() {
      activity.console.length = 0
      activity.requests.length = 0
    },
  }
}

async function within(work) {
  let timer
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer in ${limits.wait / 1000} s`)), limits.wait)
  })
  try {
    return await Promise.race([work(), late])
  } finally {
    clearTimeout(timer)
  }
}

async function look(page) {
  const gone = (error) => `(not read: ${error instanceof Error ? error.message.split("\n")[0] : String(error)})`
  const address = await within(async () => page.url()).catch(gone)
  const title = await within(() => page.title()).catch(gone)
  const text = await within(() => page.locator("body").innerText({ timeout: limits.wait })).catch(gone)
  return { address, title, text }
}

export async function keepFailedPage({ page, step, error, activity, log, secrets, dir }) {
  mkdirSync(dir, { recursive: true })
  const seen = await look(page)
  const shot = await within(() =>
    page.screenshot({ path: path.join(dir, "page.png"), fullPage: true, timeout: limits.wait }),
  ).then(
    () => "page.png",
    (problem) => `none (${line(problem instanceof Error ? problem.message : problem, secrets)})`,
  )
  const address = cleanAddress(seen.address)
  const title = line(seen.title, secrets)
  const failed = distinct(
    activity.requests.map((entry) => `${entry.method} ${cleanAddress(entry.address)} -> ${entry.status}`),
  )
  const errors = distinct(activity.console.map((entry) => line(entry, secrets)))
  const reason = line(
    error instanceof Error ? (error.message.split("\n").find((row) => row.trim() !== "") ?? error.name) : error,
    secrets,
  )
  const tail = scrub(log.split("\n").slice(-limits.log).join("\n"), secrets)
  const text = scrub(seen.text, secrets).slice(0, limits.text)

  const start = line(text, secrets).slice(0, limits.start)
  const headline = `step '${step}' failed on ${address} titled '${title}', page text '${start}'; console: ${errors[0] ?? "no error"}; requests: ${failed[0] ?? "none failed"}`
  const summary = [
    `### The walk failed in step ${code(step)}`,
    "",
    `- Page: ${code(address)}, titled ${code(title)}`,
    `- The page says: ${start === "" ? "nothing" : code(start)}`,
    `- First console error: ${errors[0] === undefined ? "none" : code(errors[0])}`,
    `- First failed or non-2xx request: ${failed[0] === undefined ? "none" : code(failed[0])}`,
    `- Every distinct failed or non-2xx request, up to ${limits.listed}: ${failed.length === 0 ? "none" : failed.slice(0, limits.listed).map(code).join(", ")}`,
    `- The error: ${code(reason)}`,
    `- The artifact keeps the whole page (${dir.split(path.sep).slice(-2).join("/")}): report.md and ${shot}`,
    "",
  ].join("\n")
  const report = [
    summary,
    `## Page\n\nAddress: ${address}\nTitle: ${title}\nScreenshot: ${shot}\n`,
    `## Visible text (first ${limits.text} characters)\n\n${text}\n`,
    `## Console errors in this step (${errors.length})\n\n${errors.join("\n") || "none"}\n`,
    `## Failed and non-2xx requests in this step (${failed.length})\n\n${failed.join("\n") || "none"}\n`,
    `## The error\n\n${scrub(error instanceof Error ? (error.stack ?? error.message) : String(error), secrets)}\n`,
    `## The last ${limits.log} lines of the app's log\n\n${tail}\n`,
  ].join("\n")
  writeFileSync(path.join(dir, "report.md"), report)
  writeFileSync(path.join(dir, "summary.md"), summary)
  writeFileSync(path.join(dir, "headline.txt"), `${headline}\n`)
  return { headline, summary }
}
