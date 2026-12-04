import { Pool, type Client, type PoolClient } from "pg"

export type Sql = Pool | PoolClient | Client

export function openPool(connectionString: string, applicationName = "api"): Pool {
  return new Pool({
    connectionString,
    max: 10,
    application_name: applicationName,
  })
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505"
}

export async function inTransaction<T>(db: Sql, run: (client: Sql) => Promise<T>): Promise<T> {
  const owned = db instanceof Pool ? await db.connect() : undefined
  const client = owned ?? db
  let broken: Error | undefined
  const noteBroken = (error: Error): void => {
    broken = error
  }
  owned?.on("error", noteBroken)
  try {
    await client.query("begin")
    const value = await run(client)
    await client.query("commit")
    return value
  } catch (error) {
    await client.query("rollback").catch(noteBroken)
    throw error
  } finally {
    owned?.off("error", noteBroken)
    owned?.release(broken)
  }
}

export function withLock<T>(db: Sql, key: string, run: (client: Sql) => Promise<T>): Promise<T> {
  return inTransaction(db, async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [key])
    return run(client)
  })
}
