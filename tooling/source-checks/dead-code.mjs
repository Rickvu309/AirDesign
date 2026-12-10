import { copyCompilerHost, copyReaders, unusedCopy } from "./dead/copy.mjs"
import { ceiling, keptFile, report } from "./dead/report.mjs"
import { git, pageScriptsOf, roles, ruleTestsOf, scannedFiles } from "./dead/roles.mjs"
import { importsOf } from "../gate/related-tests.mjs"
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ts = createRequire(import.meta.url)("typescript-api")

const namedFile =
  /(?<!(?:import\s*\(|from|require\s*\()\s*)["'`](?:[^"'`\s]*\/)?([a-z0-9]+(?:-[a-z0-9]+)+)\.(?:js|ts|tsx|mjs)["'`]/g

const namedStems = (root, files) =>
  new Set(
    files.flatMap((file) =>
      [...fs.readFileSync(path.join(root, file), "utf8").matchAll(namedFile)].map(([, stem]) => stem),
    ),
  )

const packagePaths = (root) => {
  const paths = {}
  for (const [, folder] of workspaceFolders(root)) {
    const parsed = JSON.parse(fs.readFileSync(path.join(root, folder, "package.json"), "utf8"))
    if (typeof parsed.name !== "string") continue
    for (const [key, value] of Object.entries(parsed.exports ?? {})) {
      if (!key.startsWith("./") || key.includes("*")) continue
      const target = typeof value === "string" ? value : value?.import
      if (typeof target !== "string" || !target.startsWith("./dist/") || !target.endsWith(".js")) continue
      const stem = target.slice("./dist/".length, -".js".length).replace(/^src\//, "")
      const relative = [".ts", ".tsx"]
        .map((extension) => `${folder}/src/${stem}${extension}`)
        .find((file) => fs.existsSync(path.join(root, file)))
      if (relative) paths[`${parsed.name}/${key.slice(2)}`] = [relative]
    }
  }
  return paths
}

const compilerOptions = (root) => ({
  allowJs: true,
  checkJs: false,
  jsx: ts.JsxEmit.ReactJSX,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  target: ts.ScriptTarget.ES2023,
  lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  baseUrl: root,
  paths: {
    ...packagePaths(root),
    "@airdesign/*": ["packages/*/src/index.ts"],
    "@/*": ["apps/web/src/*"],
  },
  allowImportingTsExtensions: true,
  resolveJsonModule: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
})

const isDeclaration = (statement) =>
  ts.isFunctionDeclaration(statement) ||
  ts.isClassDeclaration(statement) ||
  ts.isTypeAliasDeclaration(statement) ||
  ts.isInterfaceDeclaration(statement) ||
  ts.isEnumDeclaration(statement) ||
  ts.isVariableStatement(statement) ||
  ts.isModuleDeclaration(statement) ||
  (ts.isExportAssignment(statement) && !statement.isExportEquals)

const namesOf = (statement) => {
  if (ts.isExportAssignment(statement)) return ["default"]
  if (ts.isVariableStatement(statement))
    return statement.declarationList.declarations.flatMap((each) =>
      ts.isIdentifier(each.name) ? [each.name.text] : [],
    )
  return statement.name && ts.isIdentifier(statement.name) ? [statement.name.text] : []
}

const statementsOf = (program, root, files) => {
  const units = new Map()
  const unitOfNode = new Map()
  const byFile = new Map()
  for (const file of files) {
    const source = program.getSourceFile(path.join(root, file))
    if (!source) continue
    const list = source.statements.map((node, index) => {
      const unit = {
        id: `${file}#${index}`,
        file,
        node,
        source,
        names: namesOf(node),
        declaration: isDeclaration(node),
        exported:
          ts.isExportAssignment(node) ||
          (ts.getModifiers?.(node) ?? []).some((each) => each.kind === ts.SyntaxKind.ExportKeyword),
        edges: new Set(),
      }
      units.set(unit.id, unit)
      if (ts.isVariableStatement(node)) for (const each of node.declarationList.declarations) unitOfNode.set(each, unit)
      else unitOfNode.set(node, unit)
      return unit
    })
    byFile.set(file, list)
  }
  const unitOf = (declaration) => {
    for (let node = declaration; node && !ts.isSourceFile(node); node = node.parent) {
      const unit = unitOfNode.get(node)
      if (unit) return unit
    }
    return undefined
  }
  return { units, byFile, unitOf }
}

const followAlias = (checker, symbol) => {
  let followed = symbol
  for (let step = 0; step < 10 && followed && followed.flags & ts.SymbolFlags.Alias; step++) {
    try {
      followed = checker.getAliasedSymbol(followed)
    } catch {
      break
    }
  }
  return followed
}

const loadedPathsOf = (root, file, written, folderLoads, templated) => {
  const folder = path.dirname(path.join(root, file))
  const candidates = templated
    ? [".ts", ".tsx", ".mjs", ".js"].map((extension) => `${written}${extension}`)
    : [written, written.replace(/\.js$/, ".ts"), written.replace(/\.js$/, ".tsx"), `${written}.ts`, `${written}.tsx`]
  for (const candidate of candidates) {
    const full = candidate.startsWith("@/")
      ? path.join(root, "apps/web/src", candidate.slice(2))
      : path.resolve(folder, candidate)
    if (!fs.existsSync(full)) continue
    if (fs.statSync(full).isFile()) return [path.relative(root, full)]
    if (folderLoads) return fs.readdirSync(full).map((name) => path.relative(root, path.join(full, name)))
  }
  return []
}

const loaded = new Map()
const loadedPaths = (root, file, written, folderLoads, templated) => {
  const key = [root, path.dirname(file), written, folderLoads, templated].join("\0")
  if (!loaded.has(key)) loaded.set(key, loadedPathsOf(root, file, written, folderLoads, templated))
  return loaded.get(key)
}

const localKinds = [
  ts.SyntaxKind.VariableDeclaration,
  ts.SyntaxKind.BindingElement,
  ts.SyntaxKind.Parameter,
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.ClassDeclaration,
  ts.SyntaxKind.InterfaceDeclaration,
  ts.SyntaxKind.TypeAliasDeclaration,
  ts.SyntaxKind.EnumDeclaration,
  ts.SyntaxKind.TypeParameter,
]

const namesLocal = (node) => {
  const declaration = node.parent
  if (!declaration || declaration.name !== node || !localKinds.includes(declaration.kind)) return false
  if (ts.isParameter(declaration) && (ts.getModifiers?.(declaration) ?? []).length > 0) return false
  for (let scope = declaration.parent; scope && !ts.isSourceFile(scope); scope = scope.parent)
    if (ts.isFunctionLike(scope) || ts.isClassStaticBlockDeclaration(scope)) return true
  return false
}

const isBody = (node) => !ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)

const link = ({ checker, root, units, byFile, unitOf }) => {
  const linkTo = (unit, symbol) => {
    for (const declaration of symbol?.declarations ?? []) {
      const target = unitOf(declaration)
      if (target && target !== unit && !ts.isImportDeclaration(target.node)) unit.edges.add(target.id)
    }
  }
  const linkFile = (unit, file, names) => {
    const list = byFile.get(file) ?? []
    const wanted = (target) => names === undefined || target.names.some((name) => names.includes(name))
    for (const target of list)
      if (isBody(target.node) && target !== unit && (target.declaration ? target.exported && wanted(target) : true))
        unit.edges.add(target.id)
    const symbol = list[0] && checker.getSymbolAtLocation(list[0].source)
    for (const exported of symbol ? checker.getExportsOfModule(symbol) : [])
      if (names === undefined || names.includes(exported.name)) linkTo(unit, followAlias(checker, exported))
  }
  const linkWhole = (unit, symbol, names) => {
    for (const declaration of symbol?.declarations ?? [])
      if (ts.isSourceFile(declaration)) linkFile(unit, path.relative(root, declaration.fileName), names)
  }
  const importedNames = (call) => {
    let up = call.parent
    if (up && ts.isAwaitExpression(up)) up = up.parent
    if (!up || !ts.isVariableDeclaration(up) || !ts.isObjectBindingPattern(up.name)) return undefined
    if (up.name.elements.some((element) => element.dotDotDotToken)) return undefined
    return up.name.elements.map((element) => (element.propertyName ?? element.name).text)
  }
  const readsWhole = (node, followed) =>
    followed?.flags & ts.SymbolFlags.ValueModule &&
    !(ts.isPropertyAccessExpression(node.parent) && node.parent.expression === node) &&
    !(ts.isQualifiedName(node.parent) && node.parent.left === node) &&
    !(ts.isTypeQueryNode(node.parent) && node.parent.exprName === node)
  for (const unit of units) {
    if (ts.isImportDeclaration(unit.node)) continue
    const visit = (node) => {
      if ((ts.isIdentifier(node) || ts.isPrivateIdentifier?.(node)) && !namesLocal(node)) {
        let symbol = checker.getSymbolAtLocation(node)
        if (ts.isShorthandPropertyAssignment(node.parent) && node.parent.name === node)
          symbol = checker.getShorthandAssignmentValueSymbol(node.parent) ?? symbol
        const followed = followAlias(checker, symbol)
        linkTo(unit, followed)
        if (symbol !== followed) linkTo(unit, symbol)
        if (readsWhole(node, followed)) linkWhole(unit, followed)
      }
      const importsModule =
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === "require")) &&
        node.arguments[0] &&
        ts.isStringLiteralLike(node.arguments[0])
      const dynamicNames =
        importsModule && node.expression.kind === ts.SyntaxKind.ImportKeyword ? importedNames(node) : undefined
      if (importsModule) linkWhole(unit, checker.getSymbolAtLocation(node.arguments[0]), dynamicNames)
      const urlOf = ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "URL"
      const written = (ts.isCallExpression(node) || urlOf) && node.arguments?.[0]
      const templated = urlOf && written && ts.isTemplateExpression(written)
      const text = templated ? written.head.text : written && ts.isStringLiteralLike(written) ? written.text : undefined
      if (text !== undefined && /^(\.{1,2}\/|@\/)/.test(text))
        for (const file of loadedPaths(root, unit.file, text, urlOf, templated)) linkFile(unit, file, dynamicNames)
      ts.forEachChild(node, visit)
    }
    visit(unit.node)
  }
}

const workspaceFolders = (root) =>
  new Map(
    ["apps", "packages"].flatMap((top) =>
      fs
        .readdirSync(path.join(root, top), { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, top, entry.name, "package.json")))
        .map((entry) => [
          JSON.parse(fs.readFileSync(path.join(root, top, entry.name, "package.json"), "utf8")).name,
          `${top}/${entry.name}`,
        ]),
    ),
  )

const readNames = (text) => {
  const words = new Set()
  for (const match of text.matchAll(/(?<!\.)\.([A-Za-z_$][A-Za-z0-9_$]*)/g)) words.add(match[1])
  for (const match of text.matchAll(/\{([^}]+)\}\s*=\s*await\s+packageBuild\(/g))
    for (const word of match[1].match(/[A-Za-z_$][A-Za-z0-9_$]*/g) ?? []) words.add(word)
  return words
}

const modulesIn = (text, folders) => [
  ...[...text.matchAll(/(packages|apps)\/([a-z-]+)\/dist\/([A-Za-z0-9_./-]+)\.js/g)].map(
    ([, top, name, rest]) => `${top}/${name}/src/${rest}`,
  ),
  ...[...text.matchAll(/packageBuild\([^,()]+,\s*"(@airdesign\/[a-z-]+)"(?:,\s*"([A-Za-z0-9_./-]+)\.js")?/g)]
    .filter(([, name]) => folders.has(name))
    .map(([, name, file]) => `${folders.get(name)}/src/${file ?? "index"}`),
]

const distRootsOf = ({ checker, program, root, files, byFile, unitOf, isScript }) => {
  const folders = workspaceFolders(root)
  const scriptText = files.filter(isScript).map((file) => fs.readFileSync(path.join(root, file), "utf8"))
  const words = new Set(scriptText.flatMap((text) => [...readNames(text)]))
  const modules = new Set(scriptText.flatMap((text) => modulesIn(text, folders)))
  const roots = []
  for (const module of modules) {
    const file = [`${module}.ts`, `${module}.tsx`].find((each) => byFile.has(each))
    if (!file) continue
    const moduleSymbol = checker.getSymbolAtLocation(program.getSourceFile(path.join(root, file)))
    for (const exported of moduleSymbol ? checker.getExportsOfModule(moduleSymbol) : []) {
      if (!words.has(exported.name)) continue
      for (const declaration of followAlias(checker, exported)?.declarations ?? []) {
        const unit = unitOf(declaration)
        if (unit) roots.push(unit)
      }
    }
  }
  return roots
}

const lineOf = (unit, position) => unit.source.getLineAndCharacterOfPosition(position).line + 1

const loadSources = (root, files, makeHost) => {
  const options = compilerOptions(root)
  const program = ts.createProgram(
    files.map((file) => path.join(root, file)),
    options,
    makeHost?.(root, options),
  )
  return { program, checker: program.getTypeChecker(), ...statementsOf(program, root, files) }
}

export const deadCopy = (root, files = scannedFiles(root)) => {
  const { checker, units } = loadSources(root, copyReaders(files, importsOf(root, files)), copyCompilerHost)
  return unusedCopy(root, checker, units)
}

export const deadCode = (root, files = scannedFiles(root)) => {
  const { isTest, isProduct, isRoot } = roles(ruleTestsOf(root), pageScriptsOf(root))
  const { program, checker, units, byFile, unitOf } = loadSources(root, files)
  const linked = { checker, root, byFile, unitOf }
  link({ ...linked, units: [...units.values()].filter((unit) => !isTest(unit.file)) })
  const isScript = (file) => !isTest(file) && !isProduct(file)

  const reached = new Map()
  const opened = new Set()
  const queue = []
  const reach = (unit, from) => {
    if (isTest(unit.file) || reached.has(unit.id)) return
    reached.set(unit.id, from)
    queue.push(unit)
  }
  for (const [file, list] of byFile)
    for (const unit of list) {
      if (isRoot(file) && isBody(unit.node)) reach(unit, undefined)
    }
  const rootRead = new Set()
  for (const unit of distRootsOf({ checker, program, root, files, byFile, unitOf, isScript })) {
    rootRead.add(unit.id)
    reach(unit, undefined)
  }
  const named = namedStems(
    root,
    files.filter((file) => isScript(file) || file === "apps/web/vite.config.ts"),
  )
  for (const [file, list] of byFile)
    if (isProduct(file) && named.has(path.basename(file).replace(/\.[a-z]+$/, "")))
      for (const unit of list)
        if (isBody(unit.node)) {
          rootRead.add(unit.id)
          reach(unit, undefined)
        }
  while (queue.length > 0) {
    const unit = queue.pop()
    if (!opened.has(unit.file)) {
      opened.add(unit.file)
      for (const each of byFile.get(unit.file)) if (!each.declaration && isBody(each.node)) reach(each, unit.id)
    }
    for (const edge of unit.edges) reach(units.get(edge), unit.id)
  }

  const coveredNames = new Set(
    git(root, ["ls-files", "--cached", "--others", "--exclude-standard", "specs/*/covers.json"]).flatMap((file) =>
      (JSON.parse(fs.readFileSync(path.join(root, file), "utf8")).covers ?? []).flatMap((each) =>
        (each.names ?? []).map((name) => `${each.file}#${name}`),
      ),
    ),
  )
  const doorNames = new Set(
    git(root, ["ls-files", "--cached", "--others", "--exclude-standard", "*pack.yml"]).flatMap(
      (file) => fs.readFileSync(path.join(root, file), "utf8").match(/[A-Za-z_$][A-Za-z0-9_$]*/g) ?? [],
    ),
  )
  const deadFiles = []
  const deadUnits = []
  const testsFor = []
  for (const [file, list] of byFile) {
    if (!isProduct(file) || file.endsWith(".d.ts")) continue
    const declarations = list.filter((unit) => unit.declaration)
    const dead = declarations.filter((unit) => !reached.has(unit.id))
    if (dead.length === 0) continue
    if (dead.length === declarations.length && !opened.has(file)) {
      const source = list[0].source
      const entry = { file, lines: lineOf(list[0], source.getEnd()), tests: [] }
      deadFiles.push(entry)
      testsFor.push([entry, dead])
      continue
    }
    for (const unit of dead) {
      if (unit.names.some((name) => coveredNames.has(`${file}#${name}`))) continue
      const line = lineOf(unit, unit.node.getStart(unit.source))
      const entry = { file, names: unit.names, line, lines: lineOf(unit, unit.node.getEnd()) - line + 1, tests: [] }
      deadUnits.push(entry)
      testsFor.push([entry, [unit]])
    }
  }

  const testUnits = [...units.values()].filter((unit) => isTest(unit.file))
  link({ ...linked, units: testUnits })

  const readers = new Map()
  for (const unit of units.values()) {
    if (!isBody(unit.node) && !(ts.isExportDeclaration(unit.node) && isRoot(unit.file) && isProduct(unit.file)))
      continue
    for (const edge of unit.edges)
      if (units.get(edge).file !== unit.file) readers.set(edge, (readers.get(edge) ?? 0) + 1)
  }
  const unusedExports = []
  for (const [file, list] of byFile) {
    if (!isProduct(file) || isRoot(file) || file.endsWith(".d.ts")) continue
    for (const unit of list) {
      if (!unit.exported || !unit.declaration || !reached.has(unit.id) || readers.has(unit.id) || rootRead.has(unit.id))
        continue
      if (unit.names.length === 0 || unit.names.includes("default")) continue
      if (unit.names.some((name) => doorNames.has(name) || coveredNames.has(`${file}#${name}`))) continue
      const line = lineOf(unit, unit.node.getStart(unit.source))
      unusedExports.push({ file, names: unit.names, line, lines: lineOf(unit, unit.node.getEnd()) - line + 1 })
    }
  }

  const testUsers = new Map()
  for (const unit of testUnits)
    for (const edge of unit.edges) testUsers.set(edge, new Set([...(testUsers.get(edge) ?? []), unit.file]))
  const testsOf = (list) => [...new Set(list.flatMap((unit) => [...(testUsers.get(unit.id) ?? [])]))].sort()
  for (const [entry, dead] of testsFor) entry.tests = testsOf(dead)

  const chainTo = (file, name) => {
    const unit = (byFile.get(file) ?? []).find((each) => each.names.includes(name))
    if (!unit) return undefined
    if (!reached.has(unit.id)) return []
    const chain = []
    for (let id = unit.id; id; id = reached.get(id)) {
      const step = units.get(id)
      chain.unshift(`${step.file}:${step.names.join(",") || `line ${lineOf(step, step.node.getStart(step.source))}`}`)
    }
    return chain
  }
  return { deadFiles, deadUnits, unusedExports, chainTo }
}

const flagValue = (argv, flag) => {
  const given = argv.find((word) => word.startsWith(`${flag}=`))
  return given?.slice(flag.length + 1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
  const argv = process.argv.slice(2)
  if (argv.includes("--copy")) {
    const unread = deadCopy(root)
    for (const { file, line, key, missing } of unread)
      console.log(`${file}:${line} ${missing ? "missing copy key" : "unread copy key"} ${key}`)
    process.exit(unread.length === 0 ? 0 : 1)
  }
  const dead = deadCode(root)
  if (argv.includes("--check")) {
    const { fresh, stale, unexplained } = ceiling(dead, JSON.parse(fs.readFileSync(path.join(root, keptFile), "utf8")))
    const faults = [...fresh, ...stale, ...unexplained]
    for (const fault of faults) console.error(fault)
    if (faults.length > 0) process.exit(1)
    console.log(
      `${dead.deadFiles.length} dead files, ${dead.deadUnits.length} dead declarations and ${dead.unusedExports.length} unused exports, each kept for a reason in ${keptFile}`,
    )
    process.exit(0)
  }
  const json = flagValue(argv, "--json")
  if (json)
    fs.writeFileSync(
      json,
      `${JSON.stringify({ deadFiles: dead.deadFiles, deadUnits: dead.deadUnits, unusedExports: dead.unusedExports }, null, 1)}\n`,
    )
  const why = flagValue(argv, "--why")
  if (why) {
    const [file, name] = why.split("#")
    const chain = dead.chainTo(file, name)
    if (chain === undefined) console.log(`${why} names no declaration`)
    else if (chain.length === 0) console.log(`${why} is dead: no root reaches it`)
    else console.log(`${why} is reached by:\n  ${chain.join("\n  -> ")}`)
  } else console.log(report(dead))
}
