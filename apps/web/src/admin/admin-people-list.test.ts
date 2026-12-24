import type { AdminPerson } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import { everyone, peopleAddress, peopleAskRead, peopleList, sortedBy, type PeopleAsk } from "./admin-people-list"
import { samplePeople } from "./admin-sample"

const people = samplePeople.people
const names = (ask: Partial<PeopleAsk>, from: readonly AdminPerson[] = people) =>
  peopleList([...from], { ...everyone, ...ask }).shown.map((person) => person.email.split("@")[0])

describe("the people shown", () => {
  it("starts with the newest activity, people who never came last", () => {
    expect(names({})).toEqual(["mia", "ana", "leo", "sam", "ben", "noname"])
  })

  it("answers who signed up and never made a file, and who costs the most", () => {
    expect(names({ stage: "never-started" })).toEqual(["leo", "noname"])
    expect(names(sortedBy(everyone, "aira-cost")).slice(0, 2)).toEqual(["ana", "sam"])
  })

  it("joins the search and every filter", () => {
    expect(names({ aira: true, agent: true })).toEqual(["ana", "sam", "ben"])
    expect(names({ aira: true, agent: true, stage: "quiet" })).toEqual(["ben"])
    expect(names({ aira: true, search: " MIA@ " })).toEqual(["mia"])
  })

  it("turns the order over on the second click and keeps missing dates last both ways", () => {
    const once = sortedBy(everyone, "signed-up")
    expect(names(once)).toEqual(["mia", "leo", "ben", "ana", "noname", "sam"])
    expect(names(sortedBy(once, "signed-up"))).toEqual(["ben", "leo", "mia", "ana", "noname", "sam"])
  })

  it.each([
    ["name", ["ana", "ben", "leo", "mia", "noname", "sam"]],
    ["stage", ["mia", "ana", "sam", "ben", "leo", "noname"]],
    ["active-days", ["ana", "sam", "ben", "mia", "leo", "noname"]],
    ["decks", ["ben", "ana", "sam", "mia", "leo", "noname"]],
    ["aira-turns", ["sam", "ben", "ana", "mia", "leo", "noname"]],
    ["agents", ["ana", "sam", "ben", "leo", "mia", "noname"]],
  ] as const)("sorts by %s", (sort, expected) => {
    expect(names(sortedBy(everyone, sort))).toEqual(expected)
  })
})

describe("the counts", () => {
  it("say how many people each filter would show beside the others", () => {
    expect(peopleList(people, everyone).counts).toEqual({
      all: 6,
      new: 1,
      active: 2,
      quiet: 1,
      "never-started": 2,
      aira: 4,
      agent: 3,
    })
    expect(peopleList(people, { ...everyone, agent: true, stage: "active" }).counts).toEqual({
      all: 3,
      new: 0,
      active: 2,
      quiet: 1,
      "never-started": 0,
      aira: 2,
      agent: 2,
    })
  })
})

describe("the address", () => {
  it("is plain for everyone and holds each choice", () => {
    expect(peopleAddress(everyone)).toBe("/admin/people")
    const ask: PeopleAsk = {
      search: "a&b ",
      stage: "quiet",
      aira: true,
      agent: true,
      sort: "aira-cost",
      direction: "up",
    }
    const address = peopleAddress(ask)
    expect(address).toBe("/admin/people?stage=quiet&aira=yes&agent=yes&sort=aira-cost&order=up&q=a%26b+")
    expect(peopleAskRead(new URL(address, "https://studio.example.com").search)).toEqual(ask)
  })

  it("reads an address nobody wrote as everyone", () => {
    expect(peopleAskRead("?stage=gone&sort=toString&order=sideways&aira=1")).toEqual(everyone)
  })
})
