import type { AdminChange, AdminChanges } from "@airdesign/catalog"
import { Bot } from "lucide-react"
import { adminChangeBy, adminChangesCopy, adminChangeTitle } from "@/copy/admin-changes-copy"
import { adminCopy, adminQuote, adminWhen } from "@/copy/admin-copy"
import { adminShownOf } from "@/copy/admin-feedback-copy"
import { cn } from "@/lib/class-names"
import { adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { AdminAvatar, AdminHeader, AdminPanel, AdminQuiet } from "./admin-parts"

function ChangeRow({ change, navigate }: { change: AdminChange; navigate: AdminNavigate }) {
  const name = displayName(change)
  const quote = "words" in change ? change.words : change.note
  return (
    <li
      data-change={change.id}
      className="grid grid-cols-[13rem_minmax(0,1fr)_auto] gap-x-6 gap-y-3 border-b border-line py-4 last:border-b-0 max-lg:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div className="flex min-w-0 items-center gap-3 self-start">
        <AdminAvatar name={name} />
        <div className="min-w-0">
          <a
            href={personPath(change.email)}
            onClick={followLink(navigate)}
            className={cn(adminText.body, "block truncate font-medium hover:underline")}
          >
            {name}
          </a>
          <div className={cn(adminText.dense, "truncate")} title={change.email}>
            {change.email}
          </div>
        </div>
      </div>
      <div className="min-w-0 max-lg:col-span-2 max-lg:row-start-2">
        <p className={adminText.body}>{adminChangeTitle(change)}</p>
        {quote === null ? null : (
          <p dir="auto" className={cn(adminText.dense, "mt-0.5 line-clamp-2 max-w-[65ch] [overflow-wrap:anywhere]")}>
            {adminQuote(quote)}
          </p>
        )}
        <p className={cn(adminText.dense, "mt-0.5 flex items-start gap-1.5 text-quiet [overflow-wrap:anywhere]")}>
          {change.agent === true ? <Bot aria-hidden="true" className="size-4 shrink-0" /> : null}
          {adminChangeBy(change)}
        </p>
      </div>
      <time dateTime={change.at} className={cn(adminText.dense, "pt-0.5 text-end tabular-nums")}>
        {adminWhen(change.at)}
      </time>
    </li>
  )
}

export function AdminChangesPage({ data, navigate }: { data: AdminChanges; navigate: AdminNavigate }) {
  return (
    <>
      <AdminHeader title={adminChangesCopy.title} note={adminChangesCopy.note} />
      <AdminPanel
        title={adminChangesCopy.all}
        count={data.total === 0 ? undefined : String(data.total)}
        tag={adminCopy.database}
      >
        {data.items.length === 0 ? (
          <AdminQuiet>{adminChangesCopy.empty}</AdminQuiet>
        ) : (
          <ul className="-my-1">
            {data.items.map((change) => (
              <ChangeRow key={change.id} change={change} navigate={navigate} />
            ))}
          </ul>
        )}
        {data.items.length < data.total ? (
          <p className={cn(adminText.dense, "mt-3")}>{adminShownOf(data.items.length, data.total)}</p>
        ) : null}
      </AdminPanel>
    </>
  )
}
