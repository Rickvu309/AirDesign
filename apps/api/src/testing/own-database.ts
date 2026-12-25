import { randomBytes } from "node:crypto"
import { Client } from "pg"

import { clusterFile, publishedCluster } from "./published-cluster.js"

export type PostgresInfo = {
  readonly admin: string
  readonly session: string
  readonly deck: string
  readonly listen: string
}

export function inDatabase(url: string, database: string): string {
  const moved = new URL(url)
  moved.pathname = `/${database}`
  return moved.toString()
}

function databaseOf(url: string): string {
  return new URL(url).pathname.slice(1)
}

async function onCluster(info: PostgresInfo, statement: string): Promise<void> {
  const admin = new Client({ connectionString: inDatabase(info.admin, "postgres"), application_name: "api-database" })
  await admin.connect()
  try {
    await admin.query(statement)
  } finally {
    await admin.end()
  }
}

let cluster: Promise<PostgresInfo> | undefined

export function sharedCluster(): Promise<PostgresInfo> {
  cluster ??= publishedCluster<PostgresInfo>(clusterFile(), 120_000)
  return cluster
}

async function createFileDatabase(cluster: PostgresInfo, template: string): Promise<string> {
  const database = `file_${String(process.pid)}_${randomBytes(6).toString("hex")}`
  await onCluster(cluster, `create database ${database} template ${template}`)
  return database
}

export async function unmigratedDatabase(): Promise<{ readonly admin: string; readonly drop: () => Promise<void> }> {
  const cluster = await sharedCluster()
  const database = await createFileDatabase(cluster, "template0")
  return {
    admin: inDatabase(cluster.admin, database),
    drop: () => onCluster(cluster, `drop database ${database}`),
  }
}

async function ownDatabase(): Promise<PostgresInfo> {
  const template = await sharedCluster()
  const database = await createFileDatabase(template, databaseOf(template.admin))
  return {
    admin: inDatabase(template.admin, database),
    session: inDatabase(template.session, database),
    deck: inDatabase(template.deck, database),
    listen: inDatabase(template.listen, database),
  }
}

let own: Promise<PostgresInfo> | undefined

export function postgresInfo(): Promise<PostgresInfo> {
  own ??= ownDatabase()
  return own
}

export async function dropOwnDatabase(): Promise<void> {
  if (own === undefined) return
  const info = await own
  own = undefined
  await onCluster(info, `drop database if exists ${databaseOf(info.admin)}`).catch((error: unknown) => {
    if ((error as { code?: string }).code !== "55006") throw error
  })
}
