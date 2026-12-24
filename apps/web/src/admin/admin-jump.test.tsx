import type { AdminPeople } from "@airdesign/catalog"
import { act } from "react"
import { expect, it, vi } from "vitest"
import { sampleOverview, samplePeople, samplePerson } from "./admin-sample"
import { click, held, loader, show, window } from "./testing/admin-dom"

const field = () => window.document.querySelector<HTMLInputElement>('[role="combobox"]')
const options = () => [...window.document.querySelectorAll('[role="option"]')]
const chosen = () => {
  const id = field()?.getAttribute("aria-activedescendant")
  return id ? window.document.getElementById(id)?.textContent : undefined
}
const status = () => window.document.querySelector('[role="dialog"] [role="status"]')?.textContent

async function press(key: string, more: KeyboardEventInit = {}) {
  const target = window.document.activeElement ?? window.document.body
  await act(async () => {
    target.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }))
  })
}

async function type(words: string) {
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!
  await act(async () => {
    setValue.call(field(), words)
    field()!.dispatchEvent(new window.Event("input", { bubbles: true }))
  })
}

async function open(people: () => Promise<AdminPeople | undefined> = async () => samplePeople) {
  const navigate = vi.fn()
  const { load } = loader(sampleOverview, samplePeople, samplePerson)
  const asked = vi.fn(people)
  await show({ ...load, people: asked }, "/admin", navigate)
  await press("k", { metaKey: true })
  return { navigate, asked }
}

it("opens with the keys, finds a pasted email and goes to that person", async () => {
  const { navigate, asked } = await open()
  expect(asked).toHaveBeenCalledWith(false)
  await type("Sam Okafor <sam@example.com>")
  expect(options()).toHaveLength(1)
  expect(chosen()).toContain("Sam Okafor")
  expect(status()).toBe("1 result")
  await press("Enter")
  expect(navigate).toHaveBeenCalledWith("/admin/people/sam%40example.com")
  expect(field()).toBeNull()
})

it("walks pages and people with the arrows, round both ends", async () => {
  const { navigate } = await open()
  expect(chosen()).toBe("Overview")
  await press("ArrowUp")
  expect(chosen()).toContain(options().at(-1)?.textContent)
  await press("ArrowDown")
  await press("ArrowDown")
  expect(chosen()).toBe("People")
  await press("Enter")
  expect(navigate).toHaveBeenCalledWith("/admin/people")
})

it("says when an email has no account, and when nothing matches", async () => {
  await open()
  await type("zed@example.com")
  expect(status()).toBe("No account has the email zed@example.com.")
  await type("qqq")
  expect(status()).toBe("Nothing matches “qqq”.")
  expect(field()?.getAttribute("aria-expanded")).toBe("false")
})

it("never says an email has no account before people arrive or when they cannot", async () => {
  const people = held<AdminPeople>()
  await open(() => people.promise)
  await type("zed@example.com")
  expect(status()).toBe("Loading people.")
  await act(async () => people.answer(undefined))
  expect(status()).toBe("Unable to load people. Check your connection and try again.")
})

it("asks again at each opening before it says an email has no account", async () => {
  const later = held<AdminPeople>()
  const answers = [async () => samplePeople, () => later.promise]
  await open(() => answers.shift()!())
  await press("Escape")
  await press("k", { ctrlKey: true })
  await type("zed@example.com")
  expect(status()).toBe("Loading people.")
  const [someone] = samplePeople.people
  await act(async () => later.answer({ ...samplePeople, people: [{ ...someone!, email: "zed@example.com" }] }))
  expect(status()).toBe("1 result")
})

it("keeps the keys from the browser while they are held", async () => {
  await open()
  const again = new window.KeyboardEvent("keydown", {
    key: "k",
    ctrlKey: true,
    repeat: true,
    bubbles: true,
    cancelable: true,
  })
  await act(async () => window.document.body.dispatchEvent(again))
  expect(again.defaultPrevented).toBe(true)
  expect(field()).not.toBeNull()
})

it("closes with the same keys and leaves another dialog alone", async () => {
  await open()
  await press("k", { ctrlKey: true })
  expect(field()).toBeNull()
  const other = window.document.body.appendChild(window.document.createElement("div"))
  other.setAttribute("role", "dialog")
  await press("k", { ctrlKey: true })
  expect(field()).toBeNull()
  other.remove()
  await press("k", { ctrlKey: true, shiftKey: true })
  expect(field()).toBeNull()
})

it("opens from the sidebar", async () => {
  await show(loader(sampleOverview, samplePeople).load)
  await act(async () => click(window.document.querySelector('[aria-keyshortcuts="Meta+K Control+K"]')))
  expect(field()).not.toBeNull()
})

it("gives the focus back to where it was, and to the page after a jump", async () => {
  const { load } = loader(sampleOverview, samplePeople, samplePerson)
  await show(load, "/admin/people")
  const search = window.document.querySelector<HTMLInputElement>("main input[type=search]")!
  search.focus()
  await press("k", { ctrlKey: true })
  await vi.waitFor(() => expect(window.document.activeElement).toBe(field()))
  await press("Escape")
  await vi.waitFor(() => expect(window.document.activeElement).toBe(search))
  await press("k", { ctrlKey: true })
  await vi.waitFor(() => expect(window.document.activeElement).toBe(field()))
  await press("Enter")
  await vi.waitFor(() => expect(window.document.activeElement?.tagName).toBe("MAIN"))
  await press("k", { ctrlKey: true })
  await vi.waitFor(() => expect(window.document.activeElement).toBe(field()))
  await press("Escape")
  await vi.waitFor(() => expect(window.document.activeElement?.tagName).toBe("MAIN"))
})

it("leads to everyone who matches, also from the People page itself", async () => {
  const [someone] = samplePeople.people
  const kims = Array.from({ length: 12 }, (_, at) => ({
    ...someone!,
    name: `Kim ${at}`,
    email: `kim${at}@example.com`,
  }))
  const { load } = loader(sampleOverview, { ...samplePeople, people: [...samplePeople.people, ...kims] }, samplePerson)
  window.history.replaceState(null, "", "/admin/people")
  const navigate = vi.fn((path: string) => window.history.pushState(null, "", path))
  await show(load, "/admin/people", navigate)
  await press("k", { ctrlKey: true })
  await type("kim")
  expect(options()).toHaveLength(9)
  await press("ArrowUp")
  await press("Enter")
  expect(navigate).toHaveBeenCalledWith("/admin/people")
  expect(window.location.search).toBe("?q=kim")
  expect(window.document.querySelector<HTMLInputElement>("main input[type=search]")?.value).toBe("kim")
  window.history.replaceState(null, "", "/admin")
})
