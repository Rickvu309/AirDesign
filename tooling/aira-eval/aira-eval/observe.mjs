import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"
import { packageBuild } from "../../../scripts/package-build.mjs"
import { readJson } from "./files.mjs"

const digest = (data) => createHash("sha256").update(data, "base64").digest("hex")
export const imagesIn = (result) => (result.content ?? []).filter((block) => block.type === "image")
export function imageDigest(image) {
  return digest(image.data)
}

const lines = (text) =>
  text
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line))

function rpcResult(text) {
  return (
    text.trimStart().startsWith("{")
      ? lines(text)
      : lines(
          text
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5))
            .join("\n"),
        )
  ).find((item) => item.result)?.result
}

function sentImages(body) {
  const message = body?.messages?.at(-1)
  if (message?.role !== "user" || !Array.isArray(message.content)) return []
  return message.content.flatMap((block) =>
    block.type === "tool_result" && Array.isArray(block.content)
      ? block.content.filter((part) => part.type === "image").map((part) => digest(part.source.data))
      : [],
  )
}

export function watchAira(kit) {
  const starts = new Map()
  const calls = []
  const shots = []
  const pending = []
  const pathname = (request) => new URL(request.url()).pathname
  const request = (req) => {
    if (pathname(req) !== kit.airaRoutes.turn.path || req.method() !== "POST") return
    const call = { requestedAt: Date.now(), images: sentImages(req.postDataJSON()), status: null }
    calls.push(call)
    starts.set(req, call)
  }
  const response = (res) => {
    const call = starts.get(res.request())
    if (call) {
      call.status = res.status()
      pending.push(
        res
          .text()
          .then((text) => {
            const end = lines(text).findLast((line) => line.type === "end")
            const refused = res.status() !== 200 ? JSON.parse(text) : undefined
            Object.assign(call, { stopReason: end?.stop ?? null, refusal: end?.refusal ?? refused?.refusal ?? null })
          })
          .catch((error) => {
            call.streamError = String(error)
          }),
      )
    } else if (pathname(res.request()) === kit.mcpRoutes.mcp.path && res.request().method() === "POST") {
      pending.push(
        res.text().then((text) => {
          const result = rpcResult(text)
          const ids = result?.structuredContent?.screenshots
          if (!Array.isArray(ids)) return
          shots.push(...imagesIn(result).map((image, index) => ({ id: ids[index], hash: imageDigest(image) })))
        }),
      )
    }
  }
  kit.page.on("request", request)
  kit.page.on("response", response)
  return async () => {
    kit.page.off("request", request)
    kit.page.off("response", response)
    await Promise.all(pending)
    const sent = new Set(calls.filter((call) => call.status === 200 && call.stopReason).flatMap((call) => call.images))
    return { calls, shots: shots.filter(({ hash }) => sent.has(hash)) }
  }
}

export async function turnLog(kit, email, calls) {
  const folder = path.dirname(kit.airaCounts)
  const state = readJson(path.join(folder, "state.json"))
  const port = Number(readFileSync(state.postgres.pidFile, "utf8").split("\n")[3])
  if (state.origin !== kit.origin || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Could not locate this verify-airdesign stack's Postgres")
  }
  const { openPool } = await packageBuild(kit.repo, "@airdesign/api", "platform/pool.js")
  const db = openPool(`postgres://postgres@127.0.0.1:${port}/api`, "aira-eval")
  try {
    const { rows } = await db.query(
      `select id, request, started, ended, charged, outcome
       from session.aira_turn where email = $1 order by started, id`,
      [email],
    )
    const admitted = calls.filter(({ status }) => status === 200 || status === null)
    if (rows.length !== admitted.length)
      throw new Error(`Ledger has ${rows.length} turns for ${admitted.length} admitted requests`)
    return rows.map(({ charged, ...row }, index) => ({
      ...row,
      chargeUsd: charged === null ? null : Number(charged) / 1e9,
      stopReason: admitted[index].stopReason ?? null,
      ...(admitted[index].refusal ? { refusal: admitted[index].refusal } : {}),
    }))
  } finally {
    await db.end()
  }
}

export async function watchVisible(button) {
  await button.evaluate((send) => {
    const paintBox = "[data-slide-paint] > div"
    const canvas = `[data-slide-box] ${paintBox}`
    const plan = "[data-aira-tasks], [data-aira-run], [data-aira-plan], [data-aira-plan-rows]"
    const visible = (element) => element?.checkVisibility() === true
    const paint = () => {
      const node = document.querySelector(canvas)
      const strip = document.querySelector("[data-slide-list]")
      const entries = [...(strip?.querySelectorAll("[data-slide-entry]") ?? [])]
      const filmstrip = new Map()
      const bounds = strip?.getBoundingClientRect()
      for (const entry of entries) {
        const id = entry.querySelector("[data-thumb-arrival]")?.getAttribute("data-thumb-arrival")
        const thumb = entry.querySelector(paintBox)
        const rect = thumb?.getBoundingClientRect()
        if (id && visible(thumb) && rect.top < bounds.bottom && rect.bottom > bounds.top) {
          filmstrip.set(id, thumb.innerHTML)
        }
      }
      return { canvas: visible(node) ? node.innerHTML : "", count: entries.length, filmstrip }
    }
    const now = () => performance.timeOrigin + performance.now()
    send.addEventListener(
      "click",
      () => {
        const before = paint()
        const result = { sentAt: now(), first: null }
        window.airaEvalTiming = result
        let frame = 0
        const observer = new MutationObserver(() => {
          if (frame !== 0) return
          frame = requestAnimationFrame(() => {
            frame = 0
            const hasPlan = [...document.querySelectorAll(plan)].some(visible)
            const after = paint()
            const hasEdit =
              after.canvas !== before.canvas ||
              after.count !== before.count ||
              [...after.filmstrip].some(([id, html]) => before.filmstrip.has(id) && before.filmstrip.get(id) !== html)
            if (!hasPlan && !hasEdit) return
            result.first = { at: now(), kind: hasPlan ? "plan" : "edit" }
            observer.disconnect()
          })
        })
        observer.observe(document.body, { attributes: true, childList: true, characterData: true, subtree: true })
      },
      { capture: true, once: true },
    )
  })
}

export async function savedChat({ page, expect }, deck, timeout) {
  let saved
  await expect
    .poll(
      async () => {
        saved = await page.evaluate(async (id) => {
          const rows = await new Promise((resolve, reject) => {
            const opening = indexedDB.open("airdesign")
            opening.onerror = () => reject(opening.error)
            opening.onsuccess = () => {
              const db = opening.result
              const tx = db.transaction("rows")
              const rows = tx.objectStore("rows").getAll()
              rows.onsuccess = () => resolve(rows.result)
              rows.onerror = () => reject(rows.error)
              tx.oncomplete = () => db.close()
            }
          })
          return rows.find(
            (row) => row.deck === id && row.exchanges?.at(-1)?.end !== "working" && row.exchanges?.length,
          )
        }, deck)
        return saved
      },
      { timeout, intervals: [100, 250, 500] },
    )
    .toBeDefined()
  return saved
}
