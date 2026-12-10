import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import { bracketFaults } from "./site-brackets.mjs"

const built = (pages) => {
  const dist = mkdtempSync(path.join(tmpdir(), "site-brackets-"))
  for (const [file, html] of Object.entries(pages)) {
    mkdirSync(path.join(dist, path.dirname(file)), { recursive: true })
    writeFileSync(path.join(dist, file), html)
  }
  try {
    return bracketFaults(dist)
  } finally {
    rmSync(dist, { recursive: true, force: true })
  }
}

const page = (body) =>
  `<!doctype html><html><head><style>.a[data-x]{color:red}</style></head><body class="text-[length:var(--type-body)]">${body}<script>const a = [1, 2]</script></body></html>`

test("a built page that shows a bracketed placeholder fails and names the page and the words", () => {
  const faults = built({ "terms/index.html": page("<p>Our address is [street address, country].</p>") })
  assert.deepEqual(faults, ["terms/index.html shows [street address, country]"])
})

test("brackets in class names, styles and scripts are not shown to a visitor and pass", () => {
  assert.deepEqual(built({ "index.html": page("<p>Our address is set.</p>") }), [])
})

test("code a page shows as code, such as a pattern in a tool's schema, is not a placeholder", () => {
  const faults = built({
    "docs/index.html": page(
      '<pre><code>"pattern": "^[A-Za-z0-9_-]{1,64}$"</code></pre><p>Use <code>[name]</code> here.</p>',
    ),
  })
  assert.deepEqual(faults, [])
})

test("every page is read, not only the legal ones", () => {
  const faults = built({ "a/index.html": page("<li>[legal name]</li>"), "b/index.html": page("<p>Fine.</p>") })
  assert.deepEqual(faults, ["a/index.html shows [legal name]"])
})
