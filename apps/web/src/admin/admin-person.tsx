import { adminPaths, type AdminActivity, type AdminPersonView } from "@airdesign/catalog"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  adminActivity,
  adminConnected,
  adminCopy,
  adminDate,
  adminLastActive,
  adminMinutes,
  adminMoney,
  adminOpenCount,
  adminSignedUp,
  adminWhen,
} from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { AdminCreditsPanel } from "./admin-credits"
import type { AdminCreditDesk } from "./admin-load"
import { adminRow, adminText, displayName, followLink, type AdminNavigate } from "./admin-nav"
import { ConversationList, FeedbackList, IssueList } from "./admin-overview"
import { AdminAvatar, AdminPanel, AdminQuiet, AdminTile } from "./admin-parts"
import { AdminServicePanel, type PersonServices } from "./admin-services"

const shownErrors = 2
const shownConversations = 3

function byDay(activity: readonly AdminActivity[]): [string, AdminActivity[]][] {
  const days = new Map<string, AdminActivity[]>()
  for (const line of activity) days.set(line.day, [...(days.get(line.day) ?? []), line])
  return [...days.entries()].sort(([a], [b]) => b.localeCompare(a))
}

function CopyEmail({ email }: { email: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void navigator.clipboard.writeText(email).then(() => setCopied(true))}
      onBlur={() => setCopied(false)}
      onMouseLeave={() => setCopied(false)}
    >
      <span aria-live="polite">{copied ? adminCopy.copied : adminCopy.copyEmail}</span>
    </Button>
  )
}

export function AdminPersonPage({
  data,
  services,
  navigate,
  desk,
}: {
  data: AdminPersonView
  services: PersonServices
  navigate: AdminNavigate
  desk: AdminCreditDesk | undefined
}) {
  const person = data.person
  const name = displayName(person)
  const errors = services.sentry.source
  return (
    <>
      <nav aria-label={adminCopy.people} className={cn(adminText.dense, "mb-3 flex items-center gap-1.5")}>
        <a href={adminPaths.people} onClick={followLink(navigate)} className="hover:text-foreground">
          {adminCopy.people}
        </a>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-medium text-foreground">
          {name}
        </span>
      </nav>
      <header className="mb-5 flex items-center gap-3 max-md:flex-wrap">
        <AdminAvatar name={name} size="large" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
            {name}
          </h1>
          <p className={cn(adminText.dense, "[overflow-wrap:anywhere]")}>
            {[person.email, adminSignedUp(person.signedUp), adminLastActive(person.lastActive)].join(", ")}
          </p>
        </div>
        <CopyEmail email={person.email} />
      </header>
      <div className="grid grid-cols-5 gap-3 max-lg:grid-cols-2">
        <AdminTile label={adminCopy.decks} value={person.decks} />
        <AdminTile label={adminCopy.slides} value={person.slides} />
        <AdminTile label={adminCopy.airaTurns} value={person.airaTurns} />
        <AdminTile label={adminCopy.airaCost} value={adminMoney(person.airaCost)} />
        <AdminTile
          label={adminCopy.errorsMonth}
          value={
            errors.state === "live" ? (
              errors.data.unresolved
            ) : errors.state === "waiting" ? (
              <span className="flex h-8 items-center">
                <Skeleton tone="line" className="h-5 w-10" />
              </span>
            ) : (
              adminCopy.none
            )
          }
          note={adminCopy.sourceNames.sentry}
        />
      </div>
      <div className="mt-3 grid grid-cols-[3fr_2fr] items-start gap-3 max-lg:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-3">
          <AdminPanel title={adminCopy.activity} tag={adminCopy.database}>
            {data.activity.length === 0 ? (
              <AdminQuiet>{adminCopy.noActivity}</AdminQuiet>
            ) : (
              <div className="flex flex-col gap-4">
                {byDay(data.activity).map(([day, lines]) => (
                  <section key={day}>
                    <h3 className="text-[length:var(--type-caption)] leading-4 font-medium text-muted-foreground uppercase">
                      {adminDate(day)}
                    </h3>
                    <ul className="mt-1.5 flex flex-col gap-2">
                      {lines.map((line) => (
                        <li key={`${line.kind}${line.agent ?? ""}`} className="flex items-center gap-3">
                          <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-primary" />
                          <span className={adminText.body}>{adminActivity(line)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </AdminPanel>
          <AdminServicePanel title={adminCopy.errors} name="sentry" service={services.sentry} height="min-h-32">
            {(issues) => <IssueList data={issues} rows={shownErrors} />}
          </AdminServicePanel>
          <AdminPanel title={adminCopy.feedback} tag={adminCopy.database}>
            <FeedbackList feedback={data.feedback} links={services.links} />
          </AdminPanel>
          <AdminServicePanel
            title={adminCopy.support}
            name="intercom"
            service={services.intercom}
            count={(conversations) => adminOpenCount(conversations.open)}
            height="min-h-32"
          >
            {(conversations) => <ConversationList data={conversations} rows={shownConversations} />}
          </AdminServicePanel>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <AdminCreditsPanel key={person.email} data={data} desk={desk} />
          <AdminPanel title={adminCopy.theirAgents} tag={adminCopy.database}>
            {data.agents.length === 0 ? (
              <AdminQuiet>{adminCopy.noAgents}</AdminQuiet>
            ) : (
              <ul>
                {data.agents.map((agent) => (
                  <li key={agent.name} className={cn(adminRow, "justify-start gap-3")}>
                    <AdminAvatar name={agent.name} />
                    <div className="min-w-0">
                      <div className={adminText.body}>{agent.name}</div>
                      <div className={adminText.dense}>{adminConnected(agent.connected)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </AdminPanel>
          <AdminServicePanel title={adminCopy.replays} name="posthog" service={services.posthog} height="min-h-64">
            {(product) => (
              <div>
                {product.replays.length === 0 ? (
                  <AdminQuiet>{adminCopy.noReplays}</AdminQuiet>
                ) : (
                  <ul>
                    {product.replays.map((replay) => (
                      <li key={replay.link} className={adminRow}>
                        <a
                          href={replay.link}
                          target="_blank"
                          rel="noreferrer"
                          className={cn(adminText.body, "hover:underline")}
                        >
                          {adminWhen(replay.at)}
                        </a>
                        <span className={adminText.dense}>{adminMinutes(replay.seconds)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {product.events.length === 0 ? null : (
                  <div className="mt-4">
                    <h3 className={adminText.dense}>{adminCopy.events}</h3>
                    <ul className="mt-1">
                      {product.events.slice(0, 8).map((event) => (
                        <li key={`${event.at}${event.event}`} className={adminRow}>
                          <span className={adminText.body}>{event.event}</span>
                          <span className={cn(adminText.dense, "tabular-nums")}>{adminWhen(event.at)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </AdminServicePanel>
        </div>
      </div>
    </>
  )
}
