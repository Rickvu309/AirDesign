import { admit, type Admission, type CallerLog, type LimitKind } from "./admit.js"
import { type Sql, withLock } from "../platform/pool.js"

export async function lockedLog(client: Sql, email: string): Promise<CallerLog> {
  const found = await client.query<{ events: CallerLog["events"] }>(
    `insert into session.caller_log (email, events) values ($1, '[]')
     on conflict (email) do update set email = excluded.email
     returning events`,
    [email],
  )
  return { events: found.rows[0]?.events ?? [] }
}

export async function writeLog(client: Sql, email: string, log: CallerLog): Promise<void> {
  await client.query("update session.caller_log set events = $2 where email = $1", [email, JSON.stringify(log.events)])
}

const logsHeld = 1_000
const knownLogs = new Map<string, CallerLog>()

function remember(email: string, log: CallerLog): void {
  knownLogs.delete(email)
  knownLogs.set(email, log)
  for (const each of knownLogs.keys()) {
    if (knownLogs.size <= logsHeld) break
    knownLogs.delete(each)
  }
}

async function admittedAsKnown(
  db: Sql,
  email: string,
  kind: LimitKind,
  now: number,
  agent: string | undefined,
  most: number | undefined,
): Promise<Admission | undefined> {
  const known = knownLogs.get(email)
  if (known === undefined) return undefined
  const admission = admit(known, kind, now, agent, most)
  if (!admission.ok) return undefined
  const swapped = await db.query("update session.caller_log set events = $2 where email = $1 and events = $3::jsonb", [
    email,
    JSON.stringify(admission.log.events),
    JSON.stringify(known.events),
  ])
  if (swapped.rowCount !== 1) return undefined
  remember(email, admission.log)
  return admission
}

export async function admitCaller(
  db: Sql,
  email: string,
  kind: LimitKind,
  now: number,
  agent?: string,
  most?: number,
): Promise<Admission> {
  const fast = await admittedAsKnown(db, email, kind, now, agent, most)
  if (fast !== undefined) return fast
  return withLock(db, email, async (client) => {
    const read = await lockedLog(client, email)
    const admission = admit(read, kind, now, agent, most)
    if (admission.ok) await writeLog(client, email, admission.log)
    remember(email, admission.ok ? admission.log : read)
    return admission
  })
}
