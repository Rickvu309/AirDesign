import type { AdminWaitlist } from "@airdesign/catalog"

export const sampleWaitlist: AdminWaitlist = {
  hidden: 1,
  waiting: [
    {
      email: "mia@example.com",
      account: { name: "Mia Chen" },
      team: false,
      lists: [{ list: "pro", joined: "2026-12-22T09:05:00Z" }],
    },
    {
      email: "leo@example.com",
      account: { name: "Leo Park" },
      team: false,
      lists: [
        { list: "pro", joined: "2026-12-21T06:00:00Z" },
        { list: "credits", joined: "2026-12-05T06:00:00Z" },
      ],
    },
    {
      email: "kai.longer.address@studio.example.com",
      account: null,
      team: false,
      lists: [{ list: "pro", joined: "2026-12-20T14:30:00Z" }],
    },
    {
      email: "ana@example.com",
      account: { name: "Ana Ruiz" },
      team: false,
      lists: [
        { list: "pro", joined: "2026-12-12T08:00:00Z" },
        { list: "credits", joined: "2026-12-19T03:20:00Z" },
      ],
    },
    {
      email: "noname@example.com",
      account: { name: "" },
      team: false,
      lists: [{ list: "pro", joined: "2026-12-11T10:00:00Z" }],
    },
    {
      email: "sam@example.com",
      account: { name: "Sam Okafor" },
      team: false,
      lists: [{ list: "credits", joined: null }],
    },
  ],
}
