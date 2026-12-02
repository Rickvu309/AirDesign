export const plan: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  calendar: { weekStarts: "Sunday" },
  "critical-path": { near: 4, finish: "Plant handover" },
  gantt: {
    tasks: [
      { group: "Open stores", task: "Sign store leases", start: "2027-02-01", end: "2027-03-31", owner: "Lea" },
      { group: "Open stores", task: "Fit the stores", start: "2027-04-01", end: "~2027-06-30", owner: "" },
      { group: "Grow online", task: "Rebuild the app", start: "2027-03-01", end: "2027-08-31", owner: "Ana" },
    ],
    milestones: [{ group: "Open stores", milestone: "First store opened", date: "2027-07-01" }],
    today: "2027-05-03",
    focus: "Fit the stores",
  },
  "lesson-plan": { sessionMinutes: 50 },
  "resource-plan": { bars: "show" },
  roadmap: {
    themes: ["Open stores", "Grow online"],
    items: [
      { theme: "Open stores", label: "Pilot", start: "2027-03", end: "2027-08" },
      { theme: "Open stores", label: "Roll out", start: "2027-09", end: "2028-02" },
      { theme: "Grow online", label: "New app", start: "2027-05", end: "2027-12" },
      { theme: "Grow online", label: "Click and collect", start: "2027-10", end: "2028-03" },
    ],
    milestones: [{ label: "Go-live", date: "2027-12" }],
    period: "quarter",
    focus: "New app",
  },
  "rollout-map": {
    phases: [
      { id: "pilot", date: "Mar 2027" },
      { id: "central", date: "Jul 2027" },
      { id: "north", date: "Oct 2027" },
      { id: "west", date: "Dec 2027" },
    ],
  },
  timeline: {
    steps: [
      { date: "May", label: "Sign the lease", note: "Two sites" },
      { date: "July", label: "Fit out", note: "Eight weeks" },
      { date: "September", label: "Open", note: "Both sites" },
    ],
    focus: "Open",
  },
  "use-of-funds": { heading: "Pilot plants account for half of the raise" },
  workstreams: {
    work: [
      { team: "Store team", work: "Sign leases", start: "2027-03", end: "2027-05" },
      { team: "Store team", work: "Open stores", start: "2027-06", end: "2027-12" },
      { team: "Tech team", work: "Rebuild the app", start: "2027-03", end: "2027-08" },
      { team: "Tech team", work: "Train staff", start: "2027-06", end: "2027-07" },
    ],
    handoffs: [{ team: "Store team", handoff: "App live", date: "2027-08" }],
    period: "quarter",
    focus: "Tech team",
  },
}
