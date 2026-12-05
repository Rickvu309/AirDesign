import * as z from "zod/v4"

import { inputRefusal, readInput } from "./wire.js"

const deckCursor = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,99}$/)
  .describe("Next from the previous page.")

export const readAppState = readInput(z.strictObject({ cursor: deckCursor.exactOptional() }), inputRefusal)
