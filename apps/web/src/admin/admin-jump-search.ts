import type { AdminPeople, AdminPerson } from "@airdesign/catalog"
import { everyone, peopleAddress, peopleList } from "./admin-people-list"

export type JumpPeople = AdminPeople["people"] | "loading" | "failed"

export type JumpPage = { readonly id: string; readonly href: string; readonly label: string }

export type JumpResult<Page extends JumpPage> = {
  readonly words: string
  readonly email: string | undefined
  readonly pages: readonly Page[]
  readonly people: readonly AdminPerson[]
  readonly all: { readonly href: string } | undefined
  readonly noAccount: boolean
}

const recentPeople = 5
const shownPeople = 8
const mostListed = 5_000
const emailIn = /(?<![\p{L}\p{N}._%+-])[a-z0-9_%+][a-z0-9._%+'-]*@[a-z0-9.-]+\.[a-z]{2,}(?![\p{L}\p{N}])/iu

export function jumpTo<Page extends JumpPage>(
  typed: string,
  pages: readonly Page[],
  people: JumpPeople,
): JumpResult<Page> {
  const email = emailIn.exec(typed)?.[0].toLowerCase()
  const words = email ?? typed.trim()
  const listed = typeof people === "string" ? [] : people
  const { shown } = peopleList(listed, { ...everyone, search: words })
  const exact = shown.filter((person) => person.email.toLowerCase() === words.toLowerCase())
  const found = [...exact, ...shown.filter((person) => !exact.includes(person))]
  return {
    words,
    email,
    pages: pages.filter((page) => page.label.toLowerCase().includes(words.toLowerCase())),
    people: found.slice(0, words === "" ? recentPeople : shownPeople),
    all:
      words !== "" && found.length > shownPeople ? { href: peopleAddress({ ...everyone, search: words }) } : undefined,
    noAccount: email !== undefined && typeof people !== "string" && people.length < mostListed && exact.length === 0,
  }
}
