import type { Fixture } from "../../../../testing/fixture.js"
import { dataPipelinePoster } from "./poster-sample.js"

export const dataPipeline = {
  fixtureVariants: { poster: dataPipelinePoster },
  handEdit: {
    links: [
      { from: "orders_raw", to: "Order schema", says: "Raw orders", over: "CSV" },
      { from: "tax_raw", to: "Order schema", says: "Tax events", over: "JSON" },
      { from: "tax_raw", to: "Duplicate removal", says: "Groups taxes", over: "CSV" },
      { from: "Order schema", to: "orders_clean", says: "Clean orders", over: "SQL" },
      { from: "Duplicate removal", to: "tax_clean", says: "Unique events", over: "ORC" },
    ],
  },
} satisfies Fixture
