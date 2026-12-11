const brands = new Map([
  [
    "EditBy",
    {
      home: "apps/api/src/doom/edit-by.ts",
      fix: "take an EditBy from byPerson(email) in a route that proved a person's session, or from the agent host, which holds the caller's AgentKey",
    },
  ],
  [
    "AgentKey",
    {
      home: "apps/api/src/oauth/agent-key.ts",
      fix: "take an AgentKey from agentKey() in server.ts, which hashes the bearer's grant or the signed-in person's email",
    },
  ],
  [
    "StoredPicture",
    {
      home: "packages/catalog/src/stored-picture.ts",
      fix: "parse the name with readStoredPicture(), or storedPictureInput in a route reader, which takes only 64 lowercase hex",
    },
  ],
  [
    "WebAddress",
    {
      home: "apps/api/src/platform/web-address.ts",
      fix: "parse the address with imageAddress(), which takes only https with no user, password or port",
    },
  ],
  [
    "Quoted",
    {
      home: "packages/taste/src/tree/deck-words.ts",
      fix: "wrap deck words in quote() or verbatim()",
    },
  ],
  [
    "Said",
    {
      home: "packages/taste/src/tree/deck-words.ts",
      fix: "build the words with the say tag, which takes numbers, our own fixed words and quoted deck words",
    },
  ],
])

const mints = new Map([
  [
    "agentKey",
    {
      homes: ["apps/api/src/server.ts", "apps/api/src/oauth/agent-key.ts"],
      fix: "hash only the grant a bearer token proved or the email a session proved, in caller()",
    },
  ],
  [
    "byAgent",
    {
      homes: ["apps/api/src/doom/agent-host.ts", "apps/api/src/doom/edit-by.ts"],
      fix: "the agent host mints it from the AgentKey server.ts proved; a page route takes byPerson(email)",
    },
  ],
  [
    "figureWords",
    {
      homes: ["packages/agent/src/problem-words.ts", "packages/taste/src/tree/deck-words.ts"],
      fix: "a figure check's words enter an agent's notes only there; build any other note with say and quote()",
    },
  ],
  [
    "bySweep",
    {
      homes: ["apps/api/src/doom/idle-runs.ts", "apps/api/src/doom/edit-by.ts"],
      fix: "only the idle-run sweep stops a run it read from the database; a page route takes byPerson(email)",
    },
  ],
])

const filenameOf = (context) => String(context.filename ?? context.getFilename?.() ?? "").replaceAll("\\", "/")

const isTest = (filename) => /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(filename) || /\/(?:testing|tests)\//u.test(filename)

const inFile = (filename, home) => filename === home || filename.endsWith(`/${home}`)

const castMessage = (name) =>
  `Cast to ${name} only in ${brands.get(name).home}, which mints it once from proof: ${brands.get(name).fix}.`

const renamedMessage = (name) =>
  `Re-export ${name} under its own name, so every file that calls it is still checked: ${mints.get(name).fix}.`

const mintMessage = (name) => {
  const mint = mints.get(name)
  return `Call ${name} only in ${mint.homes[0]}, where the caller it names was proven: ${mint.fix}.`
}

const brandNamesIn = (node, into) => {
  if (node === null || typeof node !== "object") return into
  if (Array.isArray(node)) {
    for (const each of node) brandNamesIn(each, into)
    return into
  }
  if (node.type === "TSTypeReference") {
    const name = node.typeName?.type === "TSQualifiedName" ? node.typeName.right?.name : node.typeName?.name
    if (brands.has(name)) into.add(name)
  }
  for (const [key, value] of Object.entries(node)) if (key !== "parent") brandNamesIn(value, into)
  return into
}

const rule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Reject a cast to a brand that proves who called, or a call to its mint, outside the file the brand names as its home.",
    },
  },
  create(context) {
    const filename = filenameOf(context)
    if (isTest(filename)) return {}
    const cast = (node) => {
      for (const name of brandNamesIn(node.typeAnnotation, new Set()))
        if (!inFile(filename, brands.get(name).home)) context.report({ node, message: castMessage(name) })
    }
    const named = (node, name) => {
      const mint = mints.get(name)
      if (mint !== undefined && !mint.homes.some((home) => inFile(filename, home)))
        context.report({ node, message: mintMessage(name) })
    }
    return {
      TSAsExpression: cast,
      TSTypeAssertion: cast,
      ImportSpecifier(node) {
        named(node, node.imported?.name ?? node.imported?.value)
      },
      MemberExpression(node) {
        if (!node.computed) named(node, node.property?.name)
        else if (node.property?.type === "Literal") named(node, node.property.value)
      },
      ExportSpecifier(node) {
        const local = node.local?.name ?? node.local?.value
        const exported = node.exported?.name ?? node.exported?.value
        if (mints.has(local) && exported !== local) context.report({ node, message: renamedMessage(local) })
      },
      Property(node) {
        if (node.parent?.type === "ObjectPattern" && !node.computed) named(node, node.key?.name ?? node.key?.value)
      },
    }
  },
}

export default rule
