import * as z from "zod/v4"
import { inputRefusal, readInput } from "./wire.js"

export const crashStackLimit = 8_192

const request = z.strictObject({ type: z.string(), stack: z.string().exactOptional(), handled: z.boolean() })
export type CrashReport = z.infer<typeof request>

export const crashRoute = {
  method: "POST",
  path: "/crash",
  cap: 16_384,
  read: readInput(request, inputRefusal),
} as const
