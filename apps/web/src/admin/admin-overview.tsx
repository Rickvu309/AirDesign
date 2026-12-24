import {
  adminPaths,
  type AdminConversations,
  type AdminOverview,
  type AdminPeriod,
  type AdminSentryIssues,
} from "@airdesign/catalog"
import { Check, LoaderCircle, X } from "lucide-react"
import {
  adminBarsTitle,
  adminChecks,
  adminCompared,
  adminCopy,
  adminDay,
  adminExports,
  adminFeedbackFrom,
  adminOpenCount,
  adminPlural,
  adminToolShare,
  adminWhen,
} from "@/copy/admin-copy"
import { adminFeedbackCopy, adminHandledBy } from "@/copy/admin-feedback-copy"
import { adminFormats } from "@/copy/admin-agents-copy"
import { cn } from "@/lib/class-names"
import { Funnel, PeriodChart } from "./admin-charts"
import { Figures } from "./admin-figures"
import { AdminHeader, AdminHideTeam, AdminLink, AdminPanel, AdminQuiet, AdminTag } from "./admin-parts"
import { adminRow, adminReach, adminText, followLink, type AdminNavigate } from "./admin-nav"
import { NeedsYou } from "./admin-needs"
import { AdminPeriodControl } from "./admin-period"
import { SiteVisits } from "./admin-visits"
import { ReturnedByAgent, ReturningGrid } from "./admin-returning"
import { AdminServicePanel, type IssueLinks, type OverviewServices } from "./admin-services"

type Feedback = AdminOverview["feedback"]

const shownErrors = 3
const shownConversations = 5

function IssueList({ data, rows }: { data: AdminSentryIssues; rows: number }) {
  if (data.issues.length === 0) return <AdminQuiet>{adminCopy.noErrors}</AdminQuiet>
  return (
    <ul>
      {data.issues.slice(0, rows).map((issue) => (
        <li key={issue.link} className={adminRow}>
          <div className="relative min-w-0">
            <a
              href={issue.link}
              target="_blank"
              rel="noreferrer"
              title={issue.title}
              className={cn(adminText.body, adminReach, "block truncate hover:underline")}
            >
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

function FeedbackList({
  feedback,
  links,
  clamped = false,
}: {
  feedback: Feedback
  links: IssueLinks
  clamped?: boolean
}) {
  if (feedback.length === 0) return <AdminQuiet>{adminCopy.noFeedback}</AdminQuiet>
  return (
    <ul>
      {feedback.map((item) => (
        <li key={item.id} className={adminRow}>
          <div className="min-w-0">
            <p
              dir="auto"
              className={cn(
                adminText.body,
                "[overflow-wrap:anywhere]",
                clamped ? "line-clamp-3" : "whitespace-pre-line",
              )}
            >
              {item.words}
            </p>
            <p className={cn(adminText.dense, "mt-0.5 [overflow-wrap:anywhere]")}>
              {adminFeedbackFrom(item.email, item.from, item.at)}
            </p>
            {item.handled === null ? null : (
              <p className={cn(adminText.dense, "mt-0.5 [overflow-wrap:anywhere]")}>{adminHandledBy(item.handled)}</p>
            )}
          </div>
          {item.issue === null ? null : (
            <span className={cn("shrink-0", !links.has(item.issue) && "invisible")}>
              <AdminLink href={links.get(item.issue)}>{adminCopy.linearIssue}</AdminLink>
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

function ConversationList({ data, rows }: { data: AdminConversations; rows: number }) {
  if (data.conversations.length === 0) return <AdminQuiet>{adminCopy.noConversations}</AdminQuiet>
  return (
    <ul>
      {data.conversations.slice(0, rows).map((item) => (
        <li key={item.link} className={cn(adminRow, "relative")}>
          <a
            href={item.link}
            target="_blank"
            rel="noreferrer"
            title={item.title}
            className={cn(adminText.body, adminReach, "min-w-0 truncate hover:underline")}
          >
            {item.title}
          </a>
          <span className={cn(adminText.dense, "shrink-0")}>{adminDay(item.at)}</span>
        </li>
      ))}
    </ul>
  )
}

export function ShipRow({
  ok,
  title,
  note,
  link,
}: {
  ok: boolean | undefined
  title: string
  note: string
  link?: string
}) {
  const Icon = ok === undefined ? LoaderCircle : ok ? Check : X
  return (
    <li className={cn(adminRow, "justify-start gap-3")}>
      <span
        className={cn(
          "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full",
          ok === undefined
            ? "bg-muted text-quiet"
            : ok
              ? "bg-positive/15 text-positive-text"
              : "bg-negative/15 text-danger-text",
        )}
      >
        <Icon aria-hidden="true" className="size-2.5" strokeWidth={3} />
      </span>
      <div className="relative min-w-0">
        {link === undefined ? (
          <div className={adminText.body}>{title}</div>
        ) : (
          <a href={link} target="_blank" rel="noreferrer" className={cn(adminText.body, adminReach, "hover:underline")}>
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
  services,
  days,
  onDays,
  hideTeam,
  onHideTeam,
  navigate,
}: {
  data: AdminOverview
  services: OverviewServices
  days: AdminPeriod
  onDays: (days: AdminPeriod) => void
  hideTeam: boolean
  onHideTeam: (next: boolean) => void
  navigate: AdminNavigate
}) {
  return (
    <>
      <AdminHeader title={adminCopy.overview} note={adminCompared(data.at, data.period.days)}>
        <AdminPeriodControl days={days} onDays={onDays} />
        <AdminHideTeam hideTeam={hideTeam} hidden={data.hidden} onHideTeam={onHideTeam} />
      </AdminHeader>
      <NeedsYou needsYou={data.needsYou} navigate={navigate} />
      <div
        aria-busy={days !== data.period.days || hideTeam !== data.hideTeam}
        className="transition-opacity duration-150 aria-busy:opacity-60 motion-reduce:transition-none"
      >
        <Figures data={data} />
        <SiteVisits service={services.visits} days={days} />
        <div className="mt-3 grid grid-cols-[3fr_2fr] gap-3 max-lg:grid-cols-1">
          <AdminPanel title={adminBarsTitle(data.bars.length === data.period.days)}>
            <PeriodChart key={data.bars[0]?.from} bars={data.bars} navigate={navigate} />
          </AdminPanel>
          <AdminPanel title={adminCopy.funnelTitle}>
            <Funnel funnel={data.funnel} />
          </AdminPanel>
        </div>
        <div className="mt-3 grid grid-cols-[3fr_2fr] gap-3 max-xl:grid-cols-1">
          <AdminPanel title={adminCopy.whoComesBack}>
            <ReturningGrid key={String(data.hideTeam)} returning={data.returning} navigate={navigate} />
          </AdminPanel>
          <AdminPanel title={adminCopy.agentSplit}>
            <ReturnedByAgent agentSplit={data.returning.agentSplit} />
          </AdminPanel>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1.2fr_1fr_1fr] gap-3 max-lg:grid-cols-1">
        <AdminServicePanel
          title={adminCopy.errors}
          name="sentry"
          service={services.sentry}
          count={(issues) => String(issues.unresolved)}
          height="min-h-42 lg:max-xl:min-h-51"
        >
          {(issues) => <IssueList data={issues} rows={shownErrors} />}
        </AdminServicePanel>
        <AdminServicePanel title={adminCopy.product} name="posthog" service={services.posthog} height="min-h-44">
          {(product) => (
            <div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className={adminText.figure}>{product.exports}</div>
                  <div className={adminText.dense}>{adminExports(days)}</div>
                  {product.formats.length === 0 ? null : (
                    <div className={adminText.dense}>{adminFormats(product.formats)}</div>
                  )}
                </div>
                <div>
                  <div className={adminText.figure}>{product.toolCalls}</div>
                  <div className={adminText.dense}>{adminCopy.toolCalls}</div>
                </div>
              </div>
              <div className="mt-4 border-t border-line pt-3">
                <div className={adminText.body}>{adminCopy.topTool}</div>
                <div className={cn(adminText.dense, "mt-0.5 line-clamp-2")}>
                  {product.topTool === null
                    ? adminCopy.noTool
                    : adminToolShare(product.topTool.name, product.topTool.share)}
                </div>
              </div>
            </div>
          )}
        </AdminServicePanel>
        <AdminServicePanel title={adminCopy.shipping} name="github" service={services.github} height="min-h-40">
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
        </AdminServicePanel>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        <AdminPanel
          title={adminCopy.feedback}
          count={data.openFeedback === 0 ? undefined : adminOpenCount(data.openFeedback)}

          action={
            <a
              href={adminPaths.feedback}
              onClick={followLink(navigate)}
              className="relative text-[length:var(--type-dense)] leading-ui-tight whitespace-nowrap text-tint-text hover:underline max-md:after:absolute max-md:after:-inset-x-2 max-md:after:-inset-y-3.5"
            >
              {adminFeedbackCopy.seeAll}
            </a>
          }
        >
          <FeedbackList feedback={data.feedback} links={services.links} clamped />
        </AdminPanel>
        <AdminServicePanel
          title={adminCopy.support}
          name="intercom"
          service={services.intercom}
          count={(conversations) => adminOpenCount(conversations.open)}
          height="min-h-52"
        >
          {(conversations) => <ConversationList data={conversations} rows={shownConversations} />}
        </AdminServicePanel>
      </div>
    </>
  )
}
