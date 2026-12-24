import type { AdminOverview } from "@airdesign/catalog"
import { Check, X } from "lucide-react"
import {
  adminChecks,
  adminCopy,
  adminCostTitle,
  adminDay,
  adminFeedbackFrom,
  adminMoney,
  adminOpenCount,
  adminPlural,
  adminStamp,
  adminThisWeek,
  adminToolShare,
  adminUnresolved,
  adminWhen,
  adminWithOwnUse,
} from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { Funnel, WeekChart } from "./admin-charts"
import {
  AdminHeader,
  AdminHideTeam,
  AdminLink,
  AdminPanel,
  AdminQuiet,
  AdminSourceBody,
  AdminTag,
  AdminTile,
} from "./admin-parts"
import { adminRow, adminText, sourceLink, type AdminNavigate } from "./admin-nav"
import { NeedsYou } from "./admin-needs"

type Feedback = AdminOverview["feedback"]
type Issues = Extract<AdminOverview["sentry"], { state: "live" }>["data"]
type Conversations = Extract<AdminOverview["intercom"], { state: "live" }>["data"]

function growth(count: number) {
  return <span className={count > 0 ? "text-positive-text" : undefined}>{adminThisWeek(count)}</span>
}

export function IssueList({ data }: { data: Issues }) {
  if (data.issues.length === 0) return <AdminQuiet>{adminCopy.noErrors}</AdminQuiet>
  return (
    <ul>
      {data.issues.slice(0, 5).map((issue) => (
        <li key={issue.link} className={adminRow}>
          <div className="min-w-0">
            <a href={issue.link} target="_blank" rel="noreferrer" className={cn(adminText.body, "hover:underline")}>
              {issue.title}
            </a>
            <div className={cn(adminText.dense, "mt-0.5 flex items-center gap-1.5")}>
              <span className="truncate">{`${issue.project}, ${issue.where}`}</span>
              {issue.fresh ? <AdminTag>{adminCopy.isNew}</AdminTag> : null}
            </div>
          </div>
          <div className={cn(adminText.dense, "shrink-0 text-end tabular-nums")}>
            <div>{adminPlural(issue.events, "event")}</div>
            <div className="mt-0.5">{adminDay(issue.seen)}</div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function FeedbackList({ feedback, clamped = false }: { feedback: Feedback; clamped?: boolean }) {
  if (feedback.length === 0) return <AdminQuiet>{adminCopy.noFeedback}</AdminQuiet>
  return (
    <ul>
      {feedback.map((item) => (
        <li key={`${item.at}${item.email}`} className={adminRow}>
          <div className="min-w-0">
            <p
              className={cn(adminText.body, "whitespace-pre-line [overflow-wrap:anywhere]", clamped && "line-clamp-3")}
            >
              {item.words}
            </p>
            <p className={cn(adminText.dense, "mt-0.5 [overflow-wrap:anywhere]")}>
              {adminFeedbackFrom(item.email, item.from, item.at)}
            </p>
          </div>
          {item.link === null ? null : <AdminLink href={item.link}>{adminCopy.linearIssue}</AdminLink>}
        </li>
      ))}
    </ul>
  )
}

export function ConversationList({ data }: { data: Conversations }) {
  if (data.conversations.length === 0) return <AdminQuiet>{adminCopy.noConversations}</AdminQuiet>
  return (
    <ul>
      {data.conversations.map((item) => (
        <li key={item.link} className={adminRow}>
          <a
            href={item.link}
            target="_blank"
            rel="noreferrer"
            className={cn(adminText.body, "min-w-0 hover:underline")}
          >
            {item.title}
          </a>
          <span className={cn(adminText.dense, "shrink-0")}>{adminDay(item.at)}</span>
        </li>
      ))}
    </ul>
  )
}

function ShipRow({ ok, title, note, link }: { ok: boolean; title: string; note: string; link?: string }) {
  const Icon = ok ? Check : X
  return (
    <li className={cn(adminRow, "justify-start gap-3")}>
      <span
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full",
          ok ? "bg-positive/15 text-positive-text" : "bg-negative/15 text-danger-text",
        )}
      >
        <Icon aria-hidden="true" className="size-2.5" strokeWidth={3} />
      </span>
      <div className="min-w-0">
        {link === undefined ? (
          <div className={adminText.body}>{title}</div>
        ) : (
          <a href={link} target="_blank" rel="noreferrer" className={cn(adminText.body, "hover:underline")}>
            {title}
          </a>
        )}
        <div className={cn(adminText.dense, "mt-0.5 line-clamp-2")}>{note}</div>
      </div>
    </li>
  )
}

export function AdminOverviewView({
  data,
  hideTeam,
  onHideTeam,
  navigate,
}: {
  data: AdminOverview
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  navigate: AdminNavigate
}) {
  return (
    <>
      <AdminHeader title={adminCopy.overview} note={adminStamp(data.at)}>
        <AdminHideTeam hideTeam={hideTeam} hidden={data.hidden} onHideTeam={onHideTeam} />
      </AdminHeader>
      <NeedsYou needsYou={data.needsYou} navigate={navigate} />
      <div className="grid grid-cols-5 gap-3 max-lg:grid-cols-2">
        <AdminTile label={adminCopy.people} value={data.people} note={growth(data.newPeople)} />
        <AdminTile label={adminCopy.activePeople} value={data.active} note={adminCopy.editedDeck} />
        <AdminTile label={adminCopy.decksMade} value={data.decks} note={growth(data.newDecks)} />
        <AdminTile
          label={adminCopy.connectedAgent}
          value={data.connected}
          note={data.agents.length === 0 ? adminCopy.noneYet : data.agents.join(", ")}
        />
        <AdminTile
          label={adminCostTitle(data.airaCost.month)}
          value={adminMoney(data.airaCost.people)}
          note={adminWithOwnUse(data.airaCost.all)}
        />
      </div>
      <div className="mt-3 grid grid-cols-[3fr_2fr] gap-3 max-lg:grid-cols-1">
        <AdminPanel title={adminCopy.weeksTitle} tag={adminCopy.database}>
          <WeekChart weeks={data.weeks} />
        </AdminPanel>
        <AdminPanel title={adminCopy.funnelTitle} tag={adminCopy.database}>
          <Funnel funnel={data.funnel} />
        </AdminPanel>
      </div>
      <div className="mt-3 grid grid-cols-[1.2fr_1fr_1fr] gap-3 max-lg:grid-cols-1">
        <AdminPanel
          title={adminCopy.errors}
          count={data.sentry.state === "live" ? adminUnresolved(data.sentry.data.unresolved) : undefined}
          tag={adminCopy.sourceNames.sentry}
          link={sourceLink(data.sentry)}
        >
          <AdminSourceBody name={adminCopy.sourceNames.sentry} source={data.sentry}>
            {(issues) => <IssueList data={issues} />}
          </AdminSourceBody>
        </AdminPanel>
        <AdminPanel title={adminCopy.product} tag={adminCopy.sourceNames.posthog} link={sourceLink(data.posthog)}>
          <AdminSourceBody name={adminCopy.sourceNames.posthog} source={data.posthog}>
            {(product) => (
              <div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className={adminText.figure}>{product.exports}</div>
                    <div className={adminText.dense}>{adminCopy.exports}</div>
                  </div>
                  <div>
                    <div className={adminText.figure}>{product.toolCalls}</div>
                    <div className={adminText.dense}>{adminCopy.toolCalls}</div>
                  </div>
                </div>
                <div className="mt-4 border-t border-line pt-3">
                  <div className={adminText.body}>{adminCopy.topTool}</div>
                  <div className={cn(adminText.dense, "mt-0.5")}>
                    {product.topTool === null
                      ? adminCopy.noTool
                      : adminToolShare(product.topTool.name, product.topTool.share)}
                  </div>
                </div>
              </div>
            )}
          </AdminSourceBody>
        </AdminPanel>
        <AdminPanel title={adminCopy.shipping} tag={adminCopy.sourceNames.github} link={sourceLink(data.github)}>
          <AdminSourceBody name={adminCopy.sourceNames.github} source={data.github}>
            {(shipping) => (
              <ul>
                {shipping.deploy === null ? (
                  <li className={adminRow}>
                    <AdminQuiet>{adminCopy.noDeploy}</AdminQuiet>
                  </li>
                ) : (
                  <ShipRow
                    ok={shipping.deploy.ok}
                    title={adminCopy.lastDeploy}
                    note={`${adminWhen(shipping.deploy.at)}, ${shipping.deploy.title}`}
                    link={shipping.deploy.link}
                  />
                )}
                {shipping.checks === null ? (
                  <li className={adminRow}>
                    <AdminQuiet>{adminCopy.noChecks}</AdminQuiet>
                  </li>
                ) : (
                  <ShipRow
                    ok={shipping.checks.passed === shipping.checks.total}
                    title={adminCopy.checks}
                    note={adminChecks(shipping.checks.passed, shipping.checks.total)}
                    link={shipping.checks.link}
                  />
                )}
              </ul>
            )}
          </AdminSourceBody>
        </AdminPanel>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <AdminPanel title={adminCopy.feedback} tag={adminCopy.database}>
          <FeedbackList feedback={data.feedback} clamped />
        </AdminPanel>
        <AdminPanel
          title={adminCopy.support}
          count={data.intercom.state === "live" ? adminOpenCount(data.intercom.data.open) : undefined}
          tag={adminCopy.sourceNames.intercom}
          link={sourceLink(data.intercom)}
        >
          <AdminSourceBody name={adminCopy.sourceNames.intercom} source={data.intercom}>
            {(conversations) => <ConversationList data={conversations} />}
          </AdminSourceBody>
        </AdminPanel>
      </div>
    </>
  )
}
