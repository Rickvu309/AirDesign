import { expectAccepts, expectRejects } from "../harness.js"

const rule = { "airdesign/deck-text-quoted": "error" }
const kept = (file, count) => ({ "airdesign/deck-text-quoted": ["error", { kept: { [file]: count } }] })
const message = "Put deck words in an agent's answer only through quote() or verbatim()"
const agentFile = "packages/agent/src/find-answer.ts"
const blockFile = "packages/taste/src/blocks/explain/edge/block.ts"

expectRejects(
  "NV4: a layer's name spliced into an agent's answer fails",
  agentFile,
  "declare const nameOf: (node: unknown) => string\nexport const told = (node: unknown) => `${nameOf(node)} holds no words`\n",
  rule,
  message,
)
expectRejects(
  "NV10: a deck name spliced into a server note fails",
  "apps/api/src/doom/doom-start.ts",
  'declare const deckName: (fold: unknown) => string\nexport const note = (fold: unknown) => ({ note: `Deck "${deckName(fold)}" is open` })\n',
  rule,
  message,
)
expectRejects(
  "a block part's name in a refusal fails",
  blockFile,
  'declare const refuse: (field: string, note: string) => never\nexport const f = (part: { name: string }) => refuse("parts", `give ${part.name} a type`)\n',
  rule,
  message,
)
expectRejects(
  "words in a thrown error fail",
  blockFile,
  "export const f = (node: { text: string }) => { throw new Error(`no room for ${node.text}`) }\n",
  rule,
  message,
)
expectRejects(
  "a file past its kept count fails",
  blockFile,
  'declare const refuse: (field: string, note: string) => never\nexport const f = (part: { name: string }) => refuse("a", `${part.name}`) || refuse("b", `${part.name}`)\n',
  kept(blockFile, 1),
  "This file keeps 1",
)
expectRejects(
  "a file under its kept count asks to lower it",
  blockFile,
  "export const f = () => 1\n",
  kept(blockFile, 2),
  "lower its count to 0 by removing it",
)

const refuseDecl = "declare const refuse: (field: string, note: string) => never\n"
expectRejects(
  "a layer's name joined with + fails",
  agentFile,
  'export const told = (node: { name: string }) => "give " + node.name + " a fill"\n',
  rule,
  message,
)
expectRejects(
  "a layer's name joined through concat fails",
  agentFile,
  'export const told = (layer: { name: string }) => "layer ".concat(layer.name, " is locked")\n',
  rule,
  message,
)
expectRejects(
  "a layer's name inside an array join fails",
  agentFile,
  'export const told = (layer: { name: string }) => [layer.name, "is locked"].join(" ")\n',
  rule,
  message,
)
expectRejects(
  "words joined with + in a thrown error fail",
  blockFile,
  'export const f = (node: { name: string }) => { throw new Error(node.name + " needs a stroke") }\n',
  rule,
  message,
)
expectRejects(
  "words joined into a refusal through an array join fail",
  blockFile,
  `${refuseDecl}export const f = (part: { name: string }) => refuse("parts", ["give", part.name, "a type"].join(" "))\n`,
  rule,
  message,
)
expectRejects(
  "a slide title in a server note fails",
  "apps/api/src/doom/doom-start.ts",
  "export const f = (slide: { title: string }) => ({ note: `${slide.title} has no room` })\n",
  rule,
  message,
)
expectRejects(
  "a part's name passed to a helper that builds the refusal fails",
  blockFile,
  `${refuseDecl}const why = (n: string) => \`\${n} has no type\`\nexport const f = (part: { name: string }) => refuse("parts", why(part.name))\n`,
  rule,
  message,
)
expectRejects(
  "a layer's name passed to a helper that builds an answer fails",
  agentFile,
  "const told = (n: string) => `${n} holds no words`\nexport const f = (node: { name: string }) => told(node.name)\n",
  rule,
  message,
)
expectRejects(
  "a trimmed part's name in a refusal fails",
  blockFile,
  `${refuseDecl}export const f = (part: { name: string }) => refuse("parts", \`give \${part.name.trim()} a type\`)\n`,
  rule,
  message,
)
expectRejects(
  "a part's name given bare as the refusal fails",
  blockFile,
  `${refuseDecl}export const f = (part: { name: string }) => refuse("parts", part.name)\n`,
  rule,
  message,
)
expectAccepts(
  "quoted words pass",
  agentFile,
  "declare const quote: (words: string) => string\ndeclare const nameOf: (node: unknown) => string\nexport const told = (node: unknown) => `${quote(nameOf(node))} holds no words`\n",
  rule,
)
expectAccepts(
  "verbatim words pass",
  agentFile,
  "declare const verbatim: (words: string) => string\nexport const told = (node: { name: string }) => `name=${verbatim(node.name)}`\n",
  rule,
)
expectAccepts(
  "our own catalog names pass",
  agentFile,
  "export const told = (style: { name: string }, skill: { name: string }) => `${style.name} and ${skill.name}`\n",
  rule,
)
expectAccepts(
  "words drawn on a slide in taste pass, being no answer",
  blockFile,
  "export const wire = (product: { name: string }) => ({ name: `${product.name} registers` })\n",
  rule,
)
expectAccepts(
  "a file at its kept count passes",
  blockFile,
  'declare const refuse: (field: string, note: string) => never\nexport const f = (part: { name: string }) => refuse("a", `${part.name}`)\n',
  kept(blockFile, 1),
)
expectAccepts(
  "a test passes",
  "packages/agent/src/find-answer.test.ts",
  "export const told = (node: { name: string }) => `${node.name} holds`\n",
  rule,
)
expectAccepts(
  "the editor passes, being no agent answer",
  "apps/web/src/editor/panel.ts",
  "export const told = (node: { name: string }) => ({ message: `${node.name} holds` })\n",
  rule,
)
expectAccepts(
  "quoted words joined with + pass",
  agentFile,
  'declare const quote: (words: string) => string\nexport const told = (node: { name: string }) => "give " + quote(node.name) + " a fill"\n',
  rule,
)
expectAccepts(
  "a name used as a map key passes",
  agentFile,
  "export const f = (seen: Map<string, number>, slide: { name: string }, id: string) => { seen.set(`${slide.name}/${id}`, seen.get(slide.name) ?? 0) }\n",
  rule,
)
expectAccepts(
  "a name compared passes",
  agentFile,
  'export const told = (node: { name: string }) => `a ${node.name === "Title" ? "title" : "body"} layer`\n',
  rule,
)
expectAccepts(
  "a name measured for length passes",
  agentFile,
  "export const told = (node: { name: string }) => `the name holds ${String(node.name.length)} characters`\n",
  rule,
)
expectAccepts(
  "an operator log passes, being sent to no agent",
  agentFile,
  "declare const log: { info: (line: string) => void }\nexport const f = (deck: { name: string }) => { console.warn(`slow read of ${deck.name}`); log.info(`read ${deck.name}`) }\n",
  rule,
)
expectAccepts(
  "a helper that quotes its words passes",
  agentFile,
  "declare const quote: (words: string) => string\nconst told = (n: string) => `${quote(n)} holds no words`\nexport const f = (node: { name: string }) => told(node.name)\n",
  rule,
)
expectAccepts(
  "a name joined into words drawn on a slide passes",
  blockFile,
  'export const wire = (product: { name: string }) => ({ name: product.name + " registers", text: [product.name, "API"].join(" ") })\n',
  rule,
)
expectAccepts(
  "a limit's character count passes, being a number",
  agentFile,
  "declare const counted: (n: number) => string\nexport const told = (limits: { chars: number }, layoutChecked: { chars: number }) => `cut at ${counted(limits.chars)} of ${counted(layoutChecked.chars)}`\n",
  rule,
)

expectRejects(
  "say called as a plain function fails, since a hand-built list passes any words",
  agentFile,
  "declare const say: (parts: TemplateStringsArray) => string\nexport const told = (name: string) => say(Object.assign([name], { raw: [name] }))\n",
  rule,
  "Use say only as a tag",
)
expectAccepts(
  "say as a tag passes",
  agentFile,
  "declare const say: (parts: TemplateStringsArray, ...values: unknown[]) => string\nexport const told = (count: number) => say`${count} layers`\n",
  rule,
)
