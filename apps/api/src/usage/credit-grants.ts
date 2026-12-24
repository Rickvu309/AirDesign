import { mostAddedCents, noteLength, type AdminCredits } from "@airdesign/catalog"
import { accountMade } from "../account/account.js"
import { type Sql, withLock } from "../platform/pool.js"
import { adminEntry, creditRows } from "./credit-rows.js"

type Given = {
  readonly email: string
  readonly by: string
  readonly agent: boolean
  readonly once: string
  readonly now: number
}
type Done<Refusal> = { readonly ok: true } | { readonly ok: false; readonly refusal: Refusal }

const done = { ok: true as const }
const refuse = <Refusal>(refusal: Refusal) => ({ ok: false as const, refusal })

async function asked(db: Sql, email: string, once: string): Promise<boolean> {
  const found = await db.query("select 1 from session.credit_history where email=$1 and once=$2", [email, once])
  return found.rows.length > 0
}

async function balanceOf(db: Sql, email: string): Promise<number> {
  const found = await db.query<{ cents: number }>("select cents from session.credits where email=$1", [email])
  return found.rows[0]?.cents ?? 0
}

export async function adminCredits(db: Sql, email: string): Promise<AdminCredits> {
  const [balance, rows] = await Promise.all([balanceOf(db, email), creditRows(db, email)])
  return { credits: balance, creditHistory: rows.map((row) => adminEntry(row, balance)) }
}

export function addCredits(
  db: Sql,
  ask: Given & { readonly cents: number; readonly note?: string | undefined },
): Promise<Done<"cents" | "note" | "person">> {
  if (!Number.isInteger(ask.cents) || ask.cents < 1 || ask.cents > mostAddedCents)
    return Promise.resolve(refuse("cents"))
  const note = ask.note?.trim() ?? ""
  if (note.length > noteLength) return Promise.resolve(refuse("note"))
  const once = `added_${ask.by}_${ask.once}`
  return withLock(db, ask.email, async (client) => {
    if (await asked(client, ask.email, once)) return done
    if ((await accountMade(client, ask.email)) === null) return refuse("person" as const)
    await client.query(
      `insert into session.credits(email,cents) values ($1,$2)
      on conflict(email) do update set cents=credits.cents+excluded.cents`,
      [ask.email, ask.cents],
    )
    await client.query(
      "insert into session.credit_history(email,once,at,cents,kind,note,admin,by_agent) values ($1,$2,$3,$4,'added',$5,$6,$7)",
      [ask.email, once, new Date(ask.now), ask.cents, note === "" ? null : note, ask.by, ask.agent],
    )
    return done
  })
}

export function takeBackCredits(db: Sql, ask: Given & { readonly entry: string }): Promise<Done<"entry" | "spent">> {
  if (!/^[0-9]{1,18}$/.test(ask.entry)) return Promise.resolve(refuse("entry"))
  const once = `taken_${ask.by}_${ask.once}`
  return withLock(db, ask.email, async (client) => {
    if (await asked(client, ask.email, once)) return done
    const [row] = await creditRows(client, ask.email, ask.entry)
    if (row?.kind !== "added") return refuse("entry" as const)
    const cents = Math.min(row.remaining ?? 0, await balanceOf(client, ask.email))
    if (cents <= 0) return refuse("spent" as const)
    await client.query("update session.credits set cents=cents-$2 where email=$1", [ask.email, cents])
    await client.query(
      "insert into session.credit_history(email,once,at,cents,kind,admin,by_agent,takes) values ($1,$2,$3,$4,'taken back',$5,$6,$7)",
      [ask.email, once, new Date(ask.now), -cents, ask.by, ask.agent, ask.entry],
    )
    return done
  })
}

type CreditChangeRow = {
  readonly id: string
  readonly at: Date
  readonly admin: string
  readonly by_agent: boolean | null
  readonly email: string
  readonly kind: "added" | "taken back"
  readonly cents: number
  readonly note: string | null
}

export async function creditChanges(
  db: Sql,
  most: number,
): Promise<{ readonly total: number; readonly rows: readonly CreditChangeRow[] }> {
  const [counted, found] = await Promise.all([
    db.query<{ total: number }>("select count(*)::int as total from session.credit_history where kind <> 'reset'"),
    db.query<CreditChangeRow>(
      `select id, at, admin, by_agent, email, kind, cents, note from session.credit_history
       where kind <> 'reset' order by at desc, id desc limit $1`,
      [most],
    ),
  ])
  return { total: counted.rows[0]?.total ?? 0, rows: found.rows }
}
