import type { Fixture } from "../../../../testing/fixture.js"

export const thirtySixtyNinety = {
  sample: {
    title: "The new operations lead brings two-day delivery to three stores by day 90",
    windows: [
      {
        focus: "Learn",
        actions: "Meet all store managers\nReview store costs\nJoin delivery runs\nMap the order flow",
        result: "Cost and delivery baseline agreed",
      },
      {
        focus: "Decide",
        actions: "Set team priorities\nChoose three pilot stores\nAgree the pilot budget\nName the store leads",
        result: "Priorities and pilot agreed",
      },
      {
        focus: "Deliver",
        actions: "Train the store crews\nLaunch two-day delivery\nTrack times weekly\nReport to the board",
        result: "Two-day delivery live in three stores",
        marker: "number",
      },
    ],
  },
  parts: ["titled-box", "header", "list-item"],
} satisfies Fixture
