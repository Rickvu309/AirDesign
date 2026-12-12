import type { ServerResponse } from "node:http"
import { bytesOf } from "@airdesign/doom"

import { StreamedJson } from "./doom/streamed-json.js"

type Cookie = string | readonly string[]

export function sendJson(res: ServerResponse, status: number, body: unknown, cookie?: Cookie): void {
  if (res.writableEnded || res.destroyed) return
  const payload = JSON.stringify(body)
  if (cookie !== undefined) res.setHeader("set-cookie", cookie)
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": bytesOf(payload),
  })
  res.end(payload)
}

export async function sendStreamed(res: ServerResponse, status: number, body: StreamedJson): Promise<void> {
  if (res.writableEnded || res.destroyed) return
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" })
  try {
    for await (const piece of body.pieces()) {
      if (res.destroyed) return
      if (!res.write(piece)) await drained(res)
      if (res.destroyed) return
    }
  } catch (error) {
    res.destroy()
    throw error
  }
  res.end()
}

function drained(res: ServerResponse): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      res.off("drain", done)
      res.off("close", done)
      resolve()
    }
    res.on("drain", done)
    res.on("close", done)
  })
}

export async function sendAnswer(res: ServerResponse, body: unknown): Promise<void> {
  if (body instanceof StreamedJson) await sendStreamed(res, 200, body)
  else sendJson(res, 200, body)
}

export function redirect(res: ServerResponse, location: string, cookie?: Cookie): void {
  if (res.writableEnded || res.destroyed) return
  if (cookie !== undefined) res.setHeader("set-cookie", cookie)
  res.writeHead(302, { location })
  res.end()
}

export function answerSize(res: ServerResponse): void {
  res.setHeader("connection", "close")
  sendJson(res, 413, { ok: false, refusal: "size" })
}

export function notFound(res: ServerResponse): void {
  res.writeHead(404)
  res.end()
}

export function answerNoRoute(res: ServerResponse, url: URL | undefined): void {
  if (url === undefined) sendJson(res, 400, { ok: false, refusal: "The request target could not be read." })
  else notFound(res)
}
