import { adminPaths, type AdminPersonView } from "@airdesign/catalog"
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react"
import { adminConnected, adminCopy, adminLastActive, adminSignedUp } from "@/copy/admin-copy"
import { personTotals, timelineCopy, timelinePlace } from "@/copy/admin-timeline-copy"
import { adminWaitingSince } from "@/copy/admin-waitlist-copy"
import { cn } from "@/lib/class-names"
import { AdminCreditsPanel } from "./admin-credits"
import type { AdminCreditDesk } from "./admin-load"
import { adminRow, adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"
import { AdminAvatar, AdminCopy, AdminPanel, AdminQuiet } from "./admin-parts"
import type { PersonServices } from "./admin-services"
import { TimelinePanel } from "./admin-timeline"
import { placeInTrail, type AdminPlace } from "./admin-trail"

const step = "flex size-7 max-md:size-11 items-center justify-center rounded-md"

function Step({
  email,
  label,
  icon: Icon,
  navigate,
}: {
  email: string | undefined
  label: string
  icon: LucideIcon
  navigate: AdminNavigate
}) {
  const icon = <Icon aria-hidden="true" className="size-4" />
  return email === undefined ? (
    <span className={cn(step, "opacity-40")}>{icon}</span>
  ) : (
    <a
      href={personPath(email)}
      onClick={followLink(navigate)}
      aria-label={label}
      title={label}
      className={cn(step, "text-foreground hover:bg-line")}
    >
      {icon}
    </a>
  )
}

function Neighbours({ place, navigate }: { place: AdminPlace; navigate: AdminNavigate }) {
  return (
    <span className="ms-auto flex shrink-0 items-center gap-1 max-md:ms-0 max-md:flex-1">
      <span className="me-1 tabular-nums max-md:me-auto">{timelinePlace(place.place, place.total)}</span>
      <Step email={place.previous} label={timelineCopy.previous} icon={ChevronLeft} navigate={navigate} />
      <Step email={place.next} label={timelineCopy.next} icon={ChevronRight} navigate={navigate} />
    </span>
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
  const place = placeInTrail(person.email)
  const steps = place !== undefined && place.total > 1 ? place : undefined
  return (
    <>
      <nav
        aria-label={adminCopy.people}
        className={cn(adminText.dense, "mb-3 flex items-center gap-1.5", steps === undefined && "max-md:hidden")}
      >
        <a href={adminPaths.people} onClick={followLink(navigate)} className="hover:text-foreground max-md:hidden">
          {adminCopy.people}
        </a>
        <span aria-hidden="true" className="max-md:hidden">
          /
        </span>
        <span aria-current="page" className="font-medium text-foreground max-md:hidden">
          {name}
        </span>
        {steps === undefined ? null : <Neighbours place={steps} navigate={navigate} />}
      </nav>
      <header className="mb-5 flex items-start gap-3 max-md:flex-wrap">
        <AdminAvatar name={name} size="large" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
            {name}
          </h1>
          <p className={cn(adminText.dense, "[overflow-wrap:anywhere]")}>
            {[person.email, adminSignedUp(person.signedUp), adminLastActive(person.lastActive)].join(", ")}
          </p>
          <p className={cn(adminText.dense, "mt-1 tabular-nums")}>{personTotals(person)}</p>
          {data.waiting.length === 0 ? null : (
            <p className={cn(adminText.dense, "mt-1 font-medium text-foreground")}>{adminWaitingSince(data.waiting)}</p>
          )}
        </div>
        <AdminCopy text={person.email} label={adminCopy.copyEmail} />
      </header>
      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,3fr)] items-start gap-3 max-lg:grid-cols-1">
        <TimelinePanel key={person.email} timeline={data.timeline} services={services} />
        <div className="flex min-w-0 flex-col gap-3">
          <AdminCreditsPanel key={person.email} data={data} desk={desk} />
          <AdminPanel title={adminCopy.theirAgents}>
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
        </div>
      </div>
    </>
  )
}
