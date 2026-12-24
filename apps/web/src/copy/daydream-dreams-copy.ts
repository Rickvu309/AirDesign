export const daydreamDreams = [
  {
    name: "Why cats should run the board",
    looks: ["navy", "navy", "navy", "pink", "sun", "swiss"],
    slides: [
      { family: "dual", head: "More naps, more revenue", look: "navy", lay: 3 },
      {
        family: "seats",
        head: "The new board has already sat down",
        look: "pink",
        lay: 0,
        detail: {
          cats: true,
          names: [
            ["Biscuit", "Chair"],
            ["Shadow", "Finance"],
            ["Milk", "Legal"],
            ["Ash", "Naps"],
            ["Salem", "Audit"],
          ],
        },
      },
      {
        family: "number",
        head: "",
        look: "sun",
        lay: 1,
        detail: { count: "9", sub: "lives, and not one of them spent in a status meeting" },
      },
      {
        family: "matrix",
        head: "Dogs agree to everything. That is the problem.",
        look: "blue",
        lay: 1,
        detail: {
          axes: ["Obedient", "Independent", "Asleep", "Awake"],
          them: [
            ["Dogs", -0.76, 0.62],
            ["Goldfish", -0.5, -0.4],
            ["Consultants", 0.06, 0.4],
          ],
          us: "Cats",
        },
      },
      {
        family: "timeline",
        head: "Full control of the company by Thursday",
        look: "mint",
        lay: 0,
        detail: {
          steps: [
            ["Mon", "Enter the box"],
            ["Tue", "Own the box"],
            ["Wed", "Own the desk"],
            ["Thu", "Own the firm"],
          ],
        },
      },
      {
        family: "donut",
        head: "How a cat spends a board meeting",
        look: "swiss",
        lay: 0,
        detail: {
          parts: [
            ["Asleep", 64],
            ["Staring", 21],
            ["Pushing", 12],
            ["Voting", 3],
          ],
        },
      },
      {
        family: "list",
        head: "The agenda, as filed by the cats",
        look: "paper",
        lay: 0,
        detail: {
          inset: 92,
          rows: [
            ["9:00", "Arrive late", "Everyone"],
            ["9:05", "Sit on the forecast", "Biscuit"],
            ["9:10", "Nap", "All"],
            ["4:00", "Adjourn", "Shadow"],
          ],
        },
      },
    ],
  },
  {
    name: "A friendly merger with the moon",
    looks: ["blue"],
    slides: [
      { family: "moon", head: "One small step, one large valuation", look: "navy", lay: 0 },
      {
        family: "tiers",
        head: "Parking on the moon: three plans",
        look: "swiss",
        lay: 0,
        detail: {
          plans: [
            ["Crater", "$9", "Dusty", "Free returns"],
            ["Ridge", "$29", "Earth view", "Some shade"],
            ["Dark side", "$79", "Very quiet", "No signal"],
          ],
        },
      },
      {
        family: "number",
        head: "",
        look: "sky",
        lay: 0,
        detail: { count: "83%", sub: "lighter costs from day one, thanks to gravity" },
      },
      {
        family: "hundred",
        head: "Nobody on the moon has complained",
        look: "paper",
        lay: 0,
        detail: { yes: 100 },
      },
      {
        family: "iceberg",
        head: "What the moon did not tell us",
        look: "sun",
        lay: 0,
        detail: { tags: ["Nice view", "No air", "No lunch", "Cold nights"] },
      },
      {
        family: "thanks",
        head: "",
        look: "pink",
        lay: 0,
        detail: { big: "Over and out", sub: "Questions take 1.3 seconds to arrive" },
      },
    ],
  },
  {
    name: "Pizza is a business model",
    looks: ["paper"],
    slides: [
      { family: "pizza", head: "The only honest pie chart", look: "sun", lay: 3 },
      {
        family: "gantt",
        head: "Dough to dividend in five moves",
        look: "blue",
        lay: 1,
        detail: {
          rows: [
            ["Knead", 0, 0.3],
            ["Rise", 0.16, 0.42],
            ["Top", 0.5, 0.22],
            ["Bake", 0.66, 0.2],
            ["Eat", 0.84, 0.16],
          ],
        },
      },
      {
        family: "clock",
        head: "Thirty minutes, or it is free",
        look: "pink",
        lay: 1,
        detail: { part: 0.5 },
      },
      {
        family: "funnel",
        head: "Nobody drops out at the last slice",
        look: "navy",
        lay: 1,
        detail: {
          steps: [
            ["Smelled it", "48", 1],
            ["Sat down", "47", 0.97],
            ["Ate one", "47", 0.97],
            ["Ate four", "46", 0.94],
          ],
          hot: 3,
        },
      },
      { family: "seats", head: "A board that shares its slices", look: "mint", lay: 0 },
      {
        family: "number",
        head: "",
        look: "swiss",
        lay: 0,
        detail: { count: "8", sub: "slices, seven shareholders, one long meeting" },
      },
    ],
  },
] as const
