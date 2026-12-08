import type { Fixture } from "../fixture.js"
import { apollo13Exchange } from "../apollo-13-exchange.js"

export const conversation = {
  sample: apollo13Exchange,
  parts: ["card", "avatar", "label"],
  deviations: {
    avatar: "Each turn names its speaker or role, including in an anonymized conversation.",
  },
} satisfies Fixture
