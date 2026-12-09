import { reloadHeader, reloadStamp } from "@airdesign/catalog"
import { afterEach, expect, it, vi } from "vitest"
import { httpDoomRemote } from "./doom-remote.js"
import { staleBuild } from "./stale-build.js"

afterEach(() => vi.unstubAllGlobals())

const answered = (stamp: string | undefined) =>
  vi.stubGlobal("fetch", async () =>
    Response.json({ ok: false, refusal: "deck" }, stamp === undefined ? {} : { headers: { [reloadHeader]: stamp } }),
  )

it("learns that the served build is newer from any deck answer, keeps the answer, and tells each listener once", async () => {
  let told = 0
  const stop = staleBuild.subscribe(() => (told += 1))
  answered(undefined)
  await httpDoomRemote().since({ deck: "d1", rev: 0 })
  answered(String(reloadStamp))
  await httpDoomRemote().since({ deck: "d1", rev: 0 })
  answered("garbage")
  await httpDoomRemote().open({ deck: "d1" })
  expect(staleBuild.stale()).toBe(false)
  answered(String(reloadStamp + 1))
  expect(await httpDoomRemote().open({ deck: "d1" })).toEqual({ ok: false, refusal: "deck" })
  expect(staleBuild.stale()).toBe(true)
  answered(String(reloadStamp + 2))
  await httpDoomRemote().since({ deck: "d1", rev: 0 })
  staleBuild.mark()
  expect(told).toBe(1)
  stop()
})
