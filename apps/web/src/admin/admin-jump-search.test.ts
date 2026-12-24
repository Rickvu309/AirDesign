import type { AdminPerson } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { jumpTo } from "./admin-jump-search"
import { samplePeople } from "./admin-sample"

const pages = ["Overview", "People", "Aira"].map((label) => ({ id: label, href: `/${label}`, label }))
const people = samplePeople.people
const [someone] = people
const names = (typed: string, list = people) => jumpTo(typed, pages, list).people.map((person) => person.email)

function many(count: number): AdminPerson[] {
  return Array.from({ length: count }, (_, at) => ({ ...someone!, name: `Kim ${at}`, email: `kim${at}@example.com` }))
}

it.each([
  "sam@example.com",
  "  SAM@Example.com ",
  "Sam Okafor <sam@example.com>",
  "mailto:sam@example.com",
  "(sam@example.com).",
  "[sam@example.com]",
  "'sam@example.com'",
  "`sam@example.com`!",
  "mailto:sam@example.com?subject=Hello",
  "sam@example.com\u200b",
  "sam@example.com…",
])("finds the person in a pasted %s", (typed) => {
  const found = jumpTo(typed, pages, people)
  expect(found.people[0]?.email).toBe("sam@example.com")
  expect(found.noAccount).toBe(false)
})

it("keeps an apostrophe, and never cuts a name it cannot read", () => {
  expect(jumpTo("o'brien@example.com", pages, people).email).toBe("o'brien@example.com")
  expect(jumpTo("josé.m@example.com", pages, people).noAccount).toBe(false)
})

it("puts the exact email before longer ones that hold it", () => {
  const list = many(12).map((person, at) => (at === 11 ? { ...person, email: "ann@example.com" } : person))
  const longer = [{ ...someone!, email: "joann@example.com" }, ...list]
  expect(names("ann@example.com", longer)).toEqual(["ann@example.com", "joann@example.com"])
})

it("says an email has no account only when it has read everyone", () => {
  const stranger = "zed@example.com"
  expect(jumpTo(stranger, pages, people).noAccount).toBe(true)
  expect(jumpTo("ana", pages, people).noAccount).toBe(false)
  expect(jumpTo(stranger, pages, "loading").noAccount).toBe(false)
  expect(jumpTo(stranger, pages, "failed").noAccount).toBe(false)
  expect(jumpTo(stranger, pages, many(5_000)).noAccount).toBe(false)
})

it("says so when only a longer email holds the one asked for", () => {
  const found = jumpTo("na@example.com", pages, people)
  expect(found.noAccount).toBe(true)
  expect(found.people.map((person) => person.email)).toContain("ana@example.com")
})

it("shows eight people and leads to the rest", () => {
  const found = jumpTo("kim", pages, many(20))
  expect(found.people).toHaveLength(8)
  expect(found.all).toEqual({ href: "/admin/people?q=kim" })
  expect(jumpTo("kim", pages, many(8)).all).toBeUndefined()
})

it("starts with every page and the five people seen last", () => {
  const found = jumpTo("", pages, people)
  expect(found.pages).toHaveLength(3)
  expect(found.people).toHaveLength(5)
  expect(found.all).toBeUndefined()
})
