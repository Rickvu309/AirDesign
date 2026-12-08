import type { Fixture } from "../../../../testing/fixture.js"

export const mythAndFact = {
  sample: { title: "What to know about flu and vaccination" },
  parts: ["row", "label", "icon-badge", "header-row"],
  deviations: {
    "icon-badge": "Side headings identify Myth and Fact and bold text draws attention to the correction.",
  },
} satisfies Fixture
