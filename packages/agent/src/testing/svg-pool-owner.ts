import { readdirSync, readFileSync } from "node:fs"

import type { SvgJob } from "../svg-convert.js"
import { SvgPool } from "../svg-pool.js"

const pool = new SvgPool({ ms: 600_000, startMs: 60_000 }, new URL("./stuck-svg-child.ts", import.meta.url))
const jobOf = (svg: string) => ({ svg }) as SvgJob
const childOf = (parent: number) =>
  readdirSync("/proc").find((pid) => {
    if (!/^\d+$/.test(pid)) return false
    try {
      return new RegExp(`^PPid:\\s+${String(parent)}$`, "m").test(readFileSync(`/proc/${pid}/status`, "utf8"))
    } catch {
      return false
    }
  })

process.on("message", () => process.exit(0))
await pool.convert("ana", jobOf("warm"))
void pool.convert("ana", jobOf("spin"))
process.send?.(childOf(process.pid))
