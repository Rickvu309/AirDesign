import type { Fixture } from "../../../../testing/fixture.js"

export const entityRelationship = {
  parts: ["titled-box", "connector", "label", "key-value-pair"],
  deviations: {
    connector:
      "The branch endpoints show both entities’ cardinalities and the stroke distinguishes identifying relationships.",
  },
} satisfies Fixture
