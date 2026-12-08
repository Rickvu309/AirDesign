import type { Fixture } from "../../../../testing/fixture.js"
import { eventDrivenPoster } from "./poster-sample.js"

export const eventDriven = {
  fixtureVariants: { poster: eventDrivenPoster },
  handEdit: {
    links: [
      { from: "Checkout", to: "orders", says: "New order", over: "REST" },
      { from: "Payments", to: "orders", says: "Paid order", over: "SDK" },
      { from: "orders", to: "shipping-sub", says: "All events", over: "fan" },
      { from: "orders", to: "email-sub", says: "Each event", over: "fan" },
      { from: "shipping-sub", to: "Shipping", says: "Event batch", over: "gRPC" },
      { from: "email-sub", to: "Email", says: "One event", over: "HTTP" },
    ],
  },
} satisfies Fixture
