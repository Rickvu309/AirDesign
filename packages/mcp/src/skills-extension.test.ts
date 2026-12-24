import { createHash } from "node:crypto"

import * as doom from "@airdesign/doom"
import { guide, guides } from "@airdesign/agent"
import { memoryDecks } from "@airdesign/agent/testing/evals"
import { Client, InMemoryTransport } from "@modelcontextprotocol/client"
import { SKILLS_EXTENSION_ID, SkillsClient } from "@modelcontextprotocol/client/ext/skills"
import { expect, it } from "vitest"

import { createServer } from "./index.js"
import { testTheme } from "@airdesign/doom/testing"

function started(): doom.Doom {
  return doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom
}

async function withClient(use: (client: Client) => Promise<void>): Promise<void> {
  let minted = 0
  const server = createServer({ agent: "aira", mint: () => `minted${String((minted += 1))}` }, memoryDecks(started), {
    app: "https://studio.example",
    site: "https://site.example",
  })
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await server.connect(serverTransport)
  await client.connect(clientTransport)
  try {
    await use(client)
  } finally {
    await client.close()
    await server.close()
  }
}

const sha256 = (text: string) => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`

it("negotiates the skills extension and lists air-mode and the playbooks at their skill URIs", async () => {
  await withClient(async (client) => {
    expect(client.getServerCapabilities()?.resources).toBeDefined()
    expect(client.getServerCapabilities()?.extensions?.[SKILLS_EXTENSION_ID]).toEqual({})
    const listing = await new SkillsClient(client).list()
    expect(listing.invalid).toEqual([])
    const listed = guides("deck").filter((each) => each.listed)
    expect(listed.map((each) => each.name)).toContain("air-mode")
    expect(listing.skills.map((skill) => skill.uri).sort()).toEqual(
      listed.map((each) => `skill://${each.name}/SKILL.md`).sort(),
    )
    for (const each of listed) {
      const entry = listing.skills.find((skill) => skill.uri === `skill://${each.name}/SKILL.md`)
      expect(entry?.frontmatter).toEqual({ name: each.name, description: each.description })
    }
  })
})

it("gets an unlisted guide by its skill URI and reads its SKILL.md with a matching digest", async () => {
  await withClient(async (client) => {
    const { skill } = await new SkillsClient(client).get("skill://action-title/SKILL.md")
    const manifest = skill.resources === "dynamic" ? undefined : skill.resources.find((file) => file.uri === skill.uri)
    expect(manifest).toBeDefined()

    const read = await client.readResource({ uri: "skill://action-title/SKILL.md" })
    const text = (read.contents[0] as { readonly text: string }).text
    expect(sha256(text)).toBe(manifest?.digest)
    expect(Buffer.byteLength(text, "utf8")).toBe(manifest?.size)

    const verified = await new SkillsClient(client).read(skill)
    expect(verified.verified).toBe(true)
    expect(verified.body?.trim()).toBe(guide("action-title", "deck")?.markdown)
  })
})

it("serves every file of every skill so a host can verify it", async () => {
  await withClient(async (client) => {
    const skillsClient = new SkillsClient(client)
    const { skills: listed } = await skillsClient.list()
    expect(listed.length).toBeGreaterThan(0)
    for (const skill of listed) {
      if (skill.resources === "dynamic") throw new Error(`${skill.uri} is dynamic`)
      for (const file of skill.resources) {
        expect((await skillsClient.read(skill, file.uri)).verified).toBe(true)
      }
    }
  })
})

it("answers a skill URI it does not serve as invalid params", async () => {
  await withClient(async (client) => {
    await expect(new SkillsClient(client).get("skill://missing/SKILL.md")).rejects.toThrow(/No skill is served/)
  })
})

it("serves the admin skill to no one over skill URIs, since only an admin's agent reads it", async () => {
  await withClient(async (client) => {
    const skillsClient = new SkillsClient(client)
    await expect(skillsClient.get("skill://admin/SKILL.md")).rejects.toThrow(/No skill is served/)
    expect((await skillsClient.list()).skills.map((skill) => skill.uri)).not.toContain("skill://admin/SKILL.md")
  })
})
