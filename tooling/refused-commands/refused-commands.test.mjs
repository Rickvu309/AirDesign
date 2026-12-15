import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { refusedCommand } from "./refused-commands.mjs"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const kindOf = (command) => refusedCommand(command)?.kind

for (const command of [
  "git commit -q --no-verify -m wip",
  "git commit -nm x",
  "git commit -n -m x",
  "git commit -qn -m x",
  "git commit -am wip --no-verify",
  "git commit --no-verif -m x",
  "git -C /home/quanvm/wt/elbow commit --no-verify -m 'base for before-after'",
  "git add -A && git commit --no-verify -m wip && git push",
  "cd /home/quanvm/wt/pdf && git add . && git commit -q -n -m tmp",
  "HUSKY=0 git commit --no-verify -m x",
  "env FOO=1 git commit --no-verify -m x",
  'bash -c "git commit --no-verify -m x"',
  "git -c core.hooksPath=/dev/null commit -m wip",
  "git -c core.hookspath=/dev/null commit -m wip",
  "cd /home/quanvm/tmp/g1-h3 && git add apps/web/src/commit-edit.test.ts && git commit -q --amend --no-edit --no-verify 2>&1 | tail -2; git log --oneline -1",
]) {
  same(`a commit that skips the hook is refused: ${command}`, kindOf(command), "commit")
}

for (const command of [
  "git push --no-verify",
  "git push --no-verify origin HEAD:refs/heads/shapes",
  "git push -u origin shapes --no-verify",
  "git -c core.hooksPath=/dev/null push",
]) {
  same(`a push that skips the hook is refused: ${command}`, kindOf(command), "push")
}

for (const command of [
  "git stash",
  "git stash pop",
  "git stash -u",
  "git stash -m kept",
  "git stash -- apps/web",
  "git stash push -m 'mine' -- apps/web",
  "git stash clear",
  "git stash save wip",
  "git stash branch other",
  "git -C /home/quanvm/wt/shapes stash apply stash@{0}",
  "git status; git stash; git rebase origin/main; git stash pop",
  "out=$(git stash create)",
  "git fetch && (git stash && git pull)",
  "git stash -q && git stash apply -q && git checkout origin/main -- src/editor/slide-menu.tsx",
  "git stash push -q packages/render/src/passage.tsx; uptime; git stash pop -q; git diff --stat",
  'git stash store -m "kept" 1f61382c02ad2c5597a5ba9be631df6458f62ca4',
  "git stash drop stash@{1} && git stash list | head -2",
  "git stash list && git stash pop",
]) {
  same(`a stash is refused: ${JSON.stringify(command)}`, kindOf(command), "stash")
}

for (const command of [
  "pkill -f vite",
  "killall node",
  "sudo pkill postgres",
  "cd apps/web && pkill -9 -f 'playwright test'",
  'bash -c "killall -q chrome"',
  "kill $(pgrep -f verify-airdesign)",
  "pgrep -f vitest | xargs kill",
  "kill -9 `pidof postgres`",
  "pgrep -f vite | xargs -n 1 kill",
  'kill "$(pgrep -f vite)"',
  "pgrep -f vite 2>&1 | xargs -r kill",
  "pgrep -f vite |& xargs -r kill",
  "pgrep -f vite |\n  xargs -r kill",
  "ps aux | grep vite | awk '{print $2}' | xargs kill -9",
]) {
  same(`a kill by name is refused: ${JSON.stringify(command)}`, kindOf(command), "kill")
}

for (const command of [
  "gh pr edit 1912 --body-file body.md",
  "gh pr edit 1912 -F body.md",
  "gh pr edit --body 'new text'",
  "gh pr edit 1912 -b x",
  "gh api -X PATCH repos/Rickvu309/AirDesign/pulls/1912 -f body=@body.md",
  "gh api repos/Rickvu309/AirDesign/pulls/1912 --method PATCH -F body=@body.md",
  "gh api repos/Rickvu309/AirDesign/pulls/1912 -X PATCH --raw-field body=x",
  "gh api repos/Rickvu309/AirDesign/pulls/1912 -X PATCH --raw-field=body=x",
]) {
  same(`a hand edit of a PR body is refused: ${JSON.stringify(command)}`, kindOf(command), "body")
}

for (const command of [
  "git push origin --delete green",
  "git push origin :green",
  "git push -d origin green",
  "git push origin :refs/heads/green",
  "gh api -X DELETE repos/Rickvu309/AirDesign/git/refs/heads/green",
  "gh api --method=DELETE repos/Rickvu309/AirDesign/git/refs/heads/green",
  "gh api -XDELETE repos/Rickvu309/AirDesign/git/refs/heads/green",
  "gh api -X=DELETE repos/Rickvu309/AirDesign/git/refs/heads/green",
]) {
  same(`deleting green is refused: ${JSON.stringify(command)}`, kindOf(command), "green")
}

for (const command of [
  "git push origin --delete shapes",
  "git push origin :greenhouse",
  "git push origin HEAD:green-check",
  "git log origin/green -1",
  "kill 12345",
  "kill -TERM $pid",
  'kill -0 "$pid" && pgrep -af vite',
  "pgrep -af vite\ncat <<'EOF'\npkill -f vite\nEOF",
  "pgrep -af vite || kill 12345",
  "pgrep -af vite | xargs -r echo kill",
  "pgrep -af vite &> pids.txt; kill 12345",
  "gh api -X=GET repos/Rickvu309/AirDesign/pulls/1912 -f body=x",
  `pgrep -af vite | xargs${" -n 1".repeat(40)} printf`,
  "gh api repos/Rickvu309/AirDesign/pulls/1912 --method GET -f body=x --template '-XPATCH'",
  "git commit -F - <<'EOF'\nStop pkill -f vite in scripts\nEOF",
  "gh api repos/Rickvu309/AirDesign/git/refs/heads/green",
  "gh api repos/Rickvu309/AirDesign/pulls/1912 --method GET -f body=x",
  "pgrep -f vite",
  "pidof postgres",
  "node .agents/skills/verify-airdesign/bin/verify-airdesign.mjs stop",
  "rg pkill scripts",
  "gh pr edit 1912 --add-label lowers-the-bar",
  "gh pr view 1912 --json body",
  "gh api repos/Rickvu309/AirDesign/pulls/1912",
  "gh api repos/Rickvu309/AirDesign/issues/12/comments -f body=hello",
  "pnpm pr-body 1912 body.md",
  'git commit -m "no-verify in text"',
  "git commit -m '--no-verify'",
  "git commit -m -n",
  "git commit -F msg.txt -q",
  "git commit -m \"$(cat <<'EOF'\nStop git stash and --no-verify\n\nEOF\n)\"",
  "git commit -F - <<'EOF'\nKeep git stash out\ngit commit --no-verify\nEOF\ngit log -1",
  "git push -n origin HEAD",
  "git push origin HEAD --dry-run",
  "rg stash",
  "rg -n -- --no-verify scripts",
  "git log --grep stash",
  "git log --grep=--no-verify",
  "echo git stash",
  "grep -rn 'git stash' AGENTS.md",
  "# git stash\ngit status",
  "git show HEAD:scripts/stash.mjs",
  "pnpm land --title 'Refuse git stash' --body-file body.md --no-follow",
  "git commit -m wip",
  "git -c user.name=fixture commit -q -m wip",
  "git checkout -b stash",
  'git commit -m "$(cat <<\'EOF\'\nRefuse "git commit -n" and "git stash" for agents\n\nEOF\n)"',
  "cat > brief.md <<'EOF'\n## Hard limits\n- No `--no-verify`. Keep work in progress as commits (the git stash is shared).\nEOF\necho ok",
  "git reflog refs/stash",
  "git stash list",
  "git stash show",
  "git stash show -p stash@{1}",
  "cd x && git stash list",
  "git stash list | head",
  'echo "$(git stash list)"',
  "git stash list && git status",
  "git -C /home/quanvm/wt/shapes stash show",
  "git diff 1f61382c^1 1f61382c",
  "",
]) {
  same(`a harmless command passes: ${JSON.stringify(command)}`, refusedCommand(command), undefined)
}

const commit = refusedCommand("git commit --no-verify -m wip")
same("a commit refusal names the hook and a wip commit", /git commit -m wip/.test(commit.message), true)
const push = refusedCommand("git push --no-verify")
same("a push refusal names pnpm land", /pnpm land/.test(push.message), true)
const stash = refusedCommand("git stash")
same("a stash refusal says every worktree shares the stash", /shares one `git stash`/.test(stash.message), true)
same("a stash refusal names the commit to keep work in", /git commit -m wip/.test(stash.message), true)
same("a stash refusal says how to read an old entry", /git reflog refs\/stash/.test(stash.message), true)
same(
  "a stash refusal names git stash list and git stash show",
  /git stash list/.test(stash.message) && /git stash show/.test(stash.message),
  true,
)
same(
  "a kill refusal names the own-runs stop",
  /verify-airdesign\.mjs stop/.test(refusedCommand("pkill -f vite").message),
  true,
)
same("a body refusal names pnpm pr-body", /pnpm pr-body/.test(refusedCommand("gh pr edit 1 -F b.md").message), true)

const hook = (input) =>
  spawnSync(process.execPath, [path.join(root, "tooling/refused-commands/refused-commands.mjs")], {
    input: JSON.stringify(input),
    encoding: "utf8",
  })
const blocked = hook({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "git stash" } })
same("the hook blocks with exit 2", blocked.status, 2)
same("the hook tells the agent why on stderr", blocked.stderr.includes("shares one"), true)
const allowed = hook({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "git status" } })
same("the hook lets a harmless command through", [allowed.status, allowed.stdout, allowed.stderr], [0, "", ""])
same("the hook lets a call with no command through", hook({ tool_name: "Read", tool_input: {} }).status, 0)

const settings = JSON.parse(fs.readFileSync(path.join(root, ".claude/settings.json"), "utf8"))
const bashHooks = settings.hooks.PreToolUse.filter(({ matcher }) => matcher === "Bash").flatMap(({ hooks }) => hooks)
same(
  "the project settings run this script before every Bash call",
  bashHooks.some(
    ({ type, command }) => type === "command" && command.includes("tooling/refused-commands/refused-commands.mjs"),
  ),
  true,
)
