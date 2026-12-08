import type { Fixture } from "../../../../testing/fixture.js"

export const messageWithSupport = {
  parts: ["header", "card", "list-item", "icon-badge"],
  deviations: {
    "list-item": "Each matching support card gives one short piece of evidence for the message.",
  },
} satisfies Fixture
