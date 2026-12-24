import type { AdminPeople } from "@airdesign/catalog"
import { Search, Users, type LucideIcon } from "lucide-react"
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  adminJumpAll,
  adminJumpCopy,
  adminJumpFound,
  adminJumpNoAccount,
  adminJumpNothing,
} from "@/copy/admin-jump-copy"
import { productCopy } from "@/copy/product-copy"
import { composing } from "@/lib/composing"
import { jumpTo, type JumpPage, type JumpPeople } from "./admin-jump-search"
import { displayName, personPath, type AdminNavigate } from "./admin-nav"
import { AdminAvatar } from "./admin-parts"
import { StageMark } from "./admin-people-columns"

type Page = JumpPage & { readonly icon: LucideIcon }
type Row = { readonly href: string; readonly show: ReactNode }

function onMac(): boolean {
  return /mac|iphone|ipad/i.test(window.navigator.platform)
}

function jumpKey(event: globalThis.KeyboardEvent): boolean {
  return (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k"
}

function anotherDialog(): boolean {
  return window.document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
}

function JumpList({
  pages,
  people,
  field,
  choose,
}: {
  pages: readonly Page[]
  people: JumpPeople
  field: RefObject<HTMLInputElement | null>
  choose: (href: string) => void
}) {
  const id = useId()
  const [typed, setTyped] = useState("")
  const [active, setActive] = useState(0)
  const found = jumpTo(typed, pages, people)
  const pageRows = found.pages.map((page): Row => ({
    href: page.href,
    show: (
      <>
        <span className="flex w-8 shrink-0 justify-center text-quiet">
          <page.icon aria-hidden="true" className="size-4" />
        </span>
        {page.label}
      </>
    ),
  }))
  const personRows = found.people.map((person): Row => ({
    href: personPath(person.email),
    show: (
      <>
        <AdminAvatar name={displayName(person)} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{displayName(person)}</span>
          <span className="truncate text-[length:var(--type-dense)] text-muted-foreground">{person.email}</span>
        </span>
        <span className="shrink-0 text-[length:var(--type-dense)] text-muted-foreground">
          <StageMark stage={person.stage} />
        </span>
      </>
    ),
  }))
  if (found.all !== undefined)
    personRows.push({
      href: found.all.href,
      show: (
        <>
          <span className="flex w-8 shrink-0 justify-center text-quiet">
            <Users aria-hidden="true" className="size-4" />
          </span>
          {adminJumpAll(found.words)}
        </>
      ),
    })
  const peopleGroup = { name: found.words === "" ? adminJumpCopy.recent : adminJumpCopy.people, rows: personRows }
  const pageGroup = { name: adminJumpCopy.pages, rows: pageRows }
  const groups = [pageGroup, peopleGroup].filter((group) => group.rows.length > 0)
  const rows = groups.flatMap((group) => group.rows)
  const at = Math.min(active, rows.length - 1)
  const activeId = at < 0 ? undefined : `${id}-${at}`
  useEffect(() => {
    if (activeId !== undefined) window.document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" })
  }, [activeId])

  const line =
    people === "loading"
      ? adminJumpCopy.loading
      : people === "failed"
        ? adminJumpCopy.failed
        : found.noAccount && found.email !== undefined
          ? adminJumpNoAccount(found.email)
          : rows.length === 0
            ? adminJumpNothing(found.words)
            : undefined

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (composing(event) || rows.length === 0) return
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      setActive((at + (event.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length)
    } else if (event.key === "Enter") {
      event.preventDefault()
      const row = rows[at]
      if (row !== undefined) choose(row.href)
    }
  }

  return (
    <>
      <div className="m-3 mb-1 flex shrink-0 items-center max-md:my-1.5 max-md:me-0">
        <div
          data-focus-ring
          className="relative flex min-w-0 flex-1 items-center gap-2.5 rounded-lg bg-muted px-3 text-base"
        >
          <Search aria-hidden="true" className="size-4 shrink-0 text-quiet" />
          <Input
            ref={field}
            variant="embedded"
            type="text"
            role="combobox"
            aria-label={adminJumpCopy.title}
            aria-autocomplete="list"
            aria-expanded={rows.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={activeId}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder={adminJumpCopy.field}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            className="h-10 w-full"
          />
          <span data-field-ring aria-hidden="true" />
        </div>
        <DialogClose render={<Button type="button" variant="link" size="bare" className="mx-4 h-11 md:hidden" />}>
          {productCopy.cancel}
        </DialogClose>
      </div>
      <div
        id={`${id}-list`}
        role="listbox"
        tabIndex={-1}
        aria-label={adminJumpCopy.title}
        className="min-h-0 overflow-y-auto overscroll-contain px-2 pb-2 empty:hidden max-md:pb-[45dvh]"
        onMouseDown={(event) => event.preventDefault()}
      >
        {groups.map((group, index) => (
          <div key={group.name} role="group" aria-labelledby={`${id}-group-${index}`}>
            <p id={`${id}-group-${index}`} className="px-2 pt-3 pb-1 text-[length:var(--type-dense)] text-quiet">
              {group.name}
            </p>
            {group.rows.map((row) => {
              const place = rows.indexOf(row)
              return (
                <div
                  key={row.href}
                  id={`${id}-${place}`}
                  role="option"
                  aria-selected={place === at}
                  onMouseMove={() => {
                    if (place !== at) setActive(place)
                  }}
                  onClick={() => choose(row.href)}
                  className="flex min-h-9 cursor-default scroll-my-2 items-center gap-2.5 rounded-md px-2 py-1 text-[length:var(--type-body)] leading-5 text-foreground aria-selected:bg-muted max-md:min-h-12"
                >
                  {row.show}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <p
        role="status"
        className={
          line === undefined
            ? "sr-only"
            : "shrink-0 px-4 py-3 text-[length:var(--type-dense)] leading-ui-tight text-muted-foreground"
        }
      >
        {line ?? adminJumpFound(rows.length)}
      </p>
    </>
  )
}

export function AdminJump({
  pages,
  find,
  navigate,
  landing,
  compact = false,
}: {
  pages: readonly Page[]
  find: () => Promise<AdminPeople | undefined>
  navigate: AdminNavigate
  landing: RefObject<HTMLElement | null>
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [people, setPeople] = useState<JumpPeople>("loading")
  const turn = useRef(0)
  const field = useRef<HTMLInputElement>(null)
  const back = useRef<HTMLElement>(null)

  const start = () => {
    const asked = ++turn.current
    const focused = window.document.activeElement
    back.current = focused instanceof HTMLElement && focused.tabIndex >= 0 ? focused : null
    setOpen(true)
    setPeople("loading")
    void find()
      .catch(() => undefined)
      .then((answer) => {
        if (turn.current === asked) setPeople(answer?.people ?? "failed")
      })
  }

  const onKey = useRef<(event: globalThis.KeyboardEvent) => void>(undefined)
  useEffect(() => {
    onKey.current = (event) => {
      if (!jumpKey(event)) return
      event.preventDefault()
      if (event.repeat || composing(event)) return
      if (open) setOpen(false)
      else if (!anotherDialog()) start()
    }
  })
  useEffect(() => {
    const press = (event: globalThis.KeyboardEvent) => onKey.current?.(event)
    window.addEventListener("keydown", press)
    return () => window.removeEventListener("keydown", press)
  }, [])

  return (
    <>
      {compact ? (
        <Button
          type="button"
          variant="quiet"
          size="icon"
          aria-haspopup="dialog"
          aria-label={adminJumpCopy.find}
          onClick={start}
          className="size-11"
        >
          <Search aria-hidden="true" className="size-5.5" />
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline-field"
          size="choice"
          aria-haspopup="dialog"
          aria-keyshortcuts="Meta+K Control+K"
          onClick={start}
          className="mt-4 w-full justify-start"
        >
          <Search aria-hidden="true" className="text-quiet" />
          <span className="flex-1 text-start font-normal text-quiet">{adminJumpCopy.find}</span>
          <kbd aria-hidden="true" className="font-sans text-[length:var(--type-caption)] font-normal text-faint">
            {onMac() ? adminJumpCopy.keys.mac : adminJumpCopy.keys.other}
          </kbd>
        </Button>
      )}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        onOpenChangeComplete={(shown) => {
          if (!shown && !back.current?.isConnected) landing.current?.focus({ preventScroll: true })
        }}
      >
        <DialogPortal>
          <DialogOverlay variant="still" />
          <DialogPopup
            variant="jump"
            initialFocus={field}
            finalFocus={() => (back.current?.isConnected ? back.current : false)}
          >
            <DialogTitle className="sr-only">{adminJumpCopy.title}</DialogTitle>
            <JumpList
              pages={pages}
              people={people}
              field={field}
              choose={(href) => {
                back.current = null
                setOpen(false)
                navigate(href)
              }}
            />
          </DialogPopup>
        </DialogPortal>
      </Dialog>
    </>
  )
}
