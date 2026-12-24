import type { AdminFeedback, AdminFeedbackItem } from "@airdesign/catalog"
import { Bot, Check, Mail, RotateCcw } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { ActionPill } from "@/components/ui/action-pill"
import { Button, buttonVariants } from "@/components/ui/button"
import { settle, showFailed, showStatus } from "@/components/ui/page-notice"
import { toast } from "@/components/ui/toast"
import { adminCopy, adminWhen } from "@/copy/admin-copy"
import {
  adminFailedFrom,
  adminFeedbackCopy,
  adminFeedbackSource,
  adminHandledBy,
  adminMarkFrom,
  adminReopenFrom,
  adminReplyTo,
  adminShownOf,
} from "@/copy/admin-feedback-copy"
import { cn } from "@/lib/class-names"
import { replyLink } from "./admin-feedback-reply"
import type { AdminFeedbackDesk } from "./admin-load"
import { adminReach, adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import type { IssueLinks } from "./admin-services"
import { AdminAvatar, AdminHeader, AdminHideTeam, AdminLink, AdminPanel, AdminQuiet } from "./admin-parts"

type Change = (item: AdminFeedbackItem, handled: boolean) => void

const words = cn(adminText.body, "max-w-[65ch] whitespace-pre-wrap text-pretty [overflow-wrap:anywhere]")

function isLong(text: string): boolean {
  return text.length > 240 || text.split("\n").length > 3
}

function HandledWords({ text }: { text: string }) {
  const [whole, setWhole] = useState(false)
  if (!isLong(text))
    return (
      <p dir="auto" className={cn(words, "text-quiet")}>
        {text}
      </p>
    )
  return (
    <>
      <p dir="auto" className={cn(words, "text-quiet", !whole && "line-clamp-3")}>
        {text}
      </p>
      <Button
        type="button"
        variant="link"
        size="bare"
        className="mt-1 max-md:h-11"
        aria-expanded={whole}
        onClick={() => setWhole(!whole)}
      >
        {whole ? adminFeedbackCopy.showLess : adminFeedbackCopy.showMore}
      </Button>
    </>
  )
}

function FeedbackRow({
  item,
  links,
  busy,
  onChange,
  navigate,
}: {
  item: AdminFeedbackItem
  links: IssueLinks
  busy: boolean
  onChange: Change
  navigate: AdminNavigate
}) {
  const name = displayName(item)
  const { handled } = item
  return (
    <li
      data-feedback={item.id}
      className="grid grid-cols-[13rem_minmax(0,1fr)_auto] grid-rows-[auto_1fr] gap-x-6 gap-y-3 border-b border-line py-4 first:pt-1.5 last:border-b-0 last:pb-0 max-xl:grid-cols-[minmax(0,1fr)_auto] max-xl:grid-rows-none"
    >
      <div className="relative row-span-2 flex min-w-0 items-center gap-3 self-start max-xl:row-span-1">
        <AdminAvatar name={name} />
        <div className="min-w-0">
          <a
            href={personPath(item.email)}
            onClick={followLink(navigate)}
            className={cn(adminText.body, adminReach, "block truncate font-medium hover:underline")}
          >
            {name}
          </a>
          <div className={cn(adminText.dense, "truncate")} title={item.email}>
            {item.email}
          </div>
        </div>
      </div>
      <div className="row-span-2 min-w-0 max-xl:col-span-2 max-xl:row-span-1">
        {handled === null ? (
          <p dir="auto" className={words}>
            {item.words}
          </p>
        ) : (
          <HandledWords text={item.words} />
        )}
        <div className={cn(adminText.dense, "mt-2 flex flex-wrap items-center gap-x-3 gap-y-1")}>
          <span className="flex min-w-0 items-start gap-1.5 [overflow-wrap:anywhere]">
            {item.from === "agent" ? <Bot aria-hidden="true" className="size-4 shrink-0" /> : null}
            {adminFeedbackSource(item)}
          </span>
          {item.issue === null ? null : (
            <span className={cn("shrink-0", !links.has(item.issue) && "invisible")}>
              <AdminLink href={links.get(item.issue)}>{adminCopy.linearIssue}</AdminLink>
            </span>
          )}
        </div>
        {handled === null ? null : (
          <p className={cn(adminText.dense, "mt-0.5 flex items-start gap-1.5 [overflow-wrap:anywhere]")}>
            <Check aria-hidden="true" className="size-4 shrink-0 text-positive-text" />
            {adminHandledBy(handled)}
          </p>
        )}
      </div>
      <time
        dateTime={item.at}
        className={cn(adminText.dense, "pt-0.5 text-end tabular-nums max-xl:col-start-2 max-xl:row-start-1")}
      >
        {adminWhen(item.at)}
      </time>
      <div className="col-start-3 flex items-start justify-end gap-2 max-xl:col-span-2 max-xl:col-start-1 max-xl:justify-start">
        <a
          href={replyLink(item)}
          aria-label={adminReplyTo(name)}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "max-md:h-11 max-md:flex-1")}
        >
          <Mail aria-hidden="true" />
          {adminFeedbackCopy.reply}
        </a>
        <span className={cn("flex transition-opacity max-md:flex-1", busy && "opacity-50")}>
          {handled === null ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-feedback-change
              className="max-md:h-11 max-md:flex-1"
              aria-label={adminMarkFrom(name)}
              aria-busy={busy}
              onClick={() => onChange(item, true)}
            >
              <Check aria-hidden="true" />
              {adminFeedbackCopy.mark}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-feedback-change
              className="max-md:h-11 max-md:flex-1"
              aria-label={adminReopenFrom(name)}
              aria-busy={busy}
              onClick={() => onChange(item, false)}
            >
              <RotateCcw aria-hidden="true" />
              {adminFeedbackCopy.reopen}
            </Button>
          )}
        </span>
      </div>
    </li>
  )
}

export function AdminFeedbackPage({
  data,
  links,
  hideTeam,
  onHideTeam,
  navigate,
  desk,
  onHandled,
}: {
  data: AdminFeedback
  links: IssueLinks
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  navigate: AdminNavigate
  desk: AdminFeedbackDesk
  onHandled: (id: string, handled: AdminFeedbackItem["handled"]) => void
}) {
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const working = useRef(new Set<string>())
  const lists = useRef<HTMLDivElement>(null)
  const next = useRef<{ readonly list: string; readonly at: number } | null>(null)

  useEffect(() => {
    const target = next.current
    next.current = null
    if (target === null) return
    const list = lists.current?.querySelector<HTMLElement>(`[data-feedback-list="${target.list}"]`)
    const buttons = list?.querySelectorAll<HTMLElement>("[data-feedback-change]")
    const button = buttons?.[Math.min(target.at, buttons.length - 1)]
    ;(button ?? list)?.focus({ preventScroll: true })
  }, [data])

  async function change(item: AdminFeedbackItem, handled: boolean, once = desk.once()) {
    if (working.current.has(item.id)) return
    working.current.add(item.id)
    setBusy(new Set(working.current))
    settle(item.id)
    const focused = () =>
      lists.current?.querySelector(`[data-feedback="${item.id}"]`)?.contains(document.activeElement) === true
    const pressed = focused()
    const answer = await desk.handleFeedback({ id: item.id, handled, once })
    working.current.delete(item.id)
    setBusy(new Set(working.current))
    if (answer === undefined || !answer.ok) {
      if (answer === undefined)
        showFailed(item.id, adminFailedFrom(displayName(item)), () => void change(item, handled, once))
      else showStatus(adminFeedbackCopy.gone, `gone ${item.id}`, 10_000)
      return
    }
    const list = handled ? "open" : "handled"
    const at = data[list].items.findIndex((each) => each.id === item.id)
    if (focused() || (pressed && document.activeElement === document.body)) next.current = { list, at }
    onHandled(item.id, answer.handled)
    if (!handled || answer.handled === null) return
    toast.notice((_, close) => (
      <ActionPill
        text={adminFeedbackCopy.marked}
        action={adminFeedbackCopy.undo}
        onAct={() => {
          close()
          void change(item, false)
        }}
        onClose={close}
      />
    ))
  }

  const sections = [
    { id: "open", title: adminFeedbackCopy.open, empty: adminFeedbackCopy.nothingOpen, list: data.open },
    { id: "handled", title: adminFeedbackCopy.handled, empty: adminFeedbackCopy.nothingHandled, list: data.handled },
  ] as const
  return (
    <>
      <AdminHeader title={adminFeedbackCopy.title} note={adminFeedbackCopy.note}>
        <AdminHideTeam hideTeam={hideTeam} hidden={data.hidden} onHideTeam={onHideTeam} />
      </AdminHeader>
      <div ref={lists} className="flex flex-col gap-3">
        {sections.map(({ id, title, empty, list }) => (
          <AdminPanel key={id} title={title} count={list.total === 0 ? undefined : String(list.total)}>
            <div data-feedback-list={id} tabIndex={-1} aria-label={title} role="group" className="outline-none">
              {list.items.length === 0 ? (
                <AdminQuiet>{empty}</AdminQuiet>
              ) : (
                <ul>
                  {list.items.map((item) => (
                    <FeedbackRow
                      key={item.id}
                      item={item}
                      links={links}
                      busy={busy.has(item.id)}
                      onChange={(each, handled) => void change(each, handled)}
                      navigate={navigate}
                    />
                  ))}
                </ul>
              )}
            </div>
            {list.items.length < list.total ? (
              <p className={cn(adminText.dense, "mt-4")}>{adminShownOf(list.items.length, list.total)}</p>
            ) : null}
          </AdminPanel>
        ))}
      </div>
    </>
  )
}
