---
name: admin
description: "Run when an AirDesign admin asks how AirDesign is doing or about one person."
---

# Admin

`admin()` in `airdesign_execute` answers what the admin page shows, to admins only. It needs no deck.

```js
const overview = admin({ view: "overview" })
const people = admin({ view: "people" })
const ana = admin({ view: "person", email: "ana@example.com" })
;[overview.people, people.people.length, ana.person.decks]
```

- `view`: `"overview"` for totals, weekly people, the funnel, feedback and the linked services; `"people"` for every person; `"person"` for one person's account, usage, activity and services.
- `email`: the person to read, with `view: "person"` only.
- `hideTeam`: `true`, the default, leaves the team out and counts them in `hidden`. Send `false` to count the team too.

It answers counts and dates, never a deck's words or pictures. Money, such as `airaCost` and the `week` allowance, is in nanodollars: divide by 1,000,000,000 for dollars. A linked service answers `state` `"live"` with `data`, `"off"` with the `settings` it needs, or `"unreachable"`.
