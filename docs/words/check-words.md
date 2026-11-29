# Check words

The words for how a change is checked, measured, proven and named. Use one word per idea: the bold term, never its Avoid terms.

## What runs

**check**:
A mechanical rule that passes or fails without a person or paid model.
_Avoid_: guard, validation

**gate**:
The local run that `pnpm gate` stamps on a commit before a push.
_Avoid_: pre-push check, quick check, fast check

**step**:
One thing `pnpm check` or ci runs, with a name, a command and one kind.
_Avoid_: task, job, stage

**rule**:
A check on what the files say. It needs nothing built and nothing running.

**tests**:
A suite of tests that runs code.

**build**:
Work whose output other steps need.

**report**:
Work that prints or lists something and judges nothing.

**part**:
The steps ci runs on one machine, such as `source` or `scripts`.
_Avoid_: shard, job, matrix

**ci**:
The result a pull request needs to merge. Every part must pass.
_Avoid_: pipeline

**owner**:
The repository owner, who reads what the checks list.
_Avoid_: the organization's name, admin, maintainer

**journey**:
A script that walks through the real app as a user does.
_Avoid_: end-to-end test, scenario, flow

## What a check says

**block**:
To fail the run when the step fails.
_Avoid_: hard fail, enforce

**warn**:
To print a step failure and let the run pass.
_Avoid_: soft fail, advisory, non-blocking

**race**:
A test that fails beside other work and passes on its own. It has found a fault in the test or in the code it covers.
_Avoid_: flake, flaky test, machine load

**fresh run**:
A new ci run on the same pull request head, with run attempt 1.

**green rerun**:
One failed test of a red push run on `main`, run again alone at the last green commit.
_Avoid_: parent replay, bisect, retry

**old fault**:
A fault that the last green commit has too, shown by a green rerun that fails the same way.
_Avoid_: old bug, pre-existing bug, known bug

**false stop**:
A failed run on a pull request that merged with the same content.
_Avoid_: flake, spurious failure

**red main**:
The state of `main` when ci fails on a commit already there.
_Avoid_: broken build, broken main

## What we measure

**metric**:
A number `pnpm check` prints to track progress.
_Avoid_: score

**goal**:
The value a counted metric should reach.
_Avoid_: target, threshold

**limit**:
The most seconds a timed step may take.
_Avoid_: budget, ceiling, threshold

**spec seconds**:
The seconds one browser spec file took, summed over its tests, as `tests/browser/spec-seconds.json` records them.
_Avoid_: weight, shard weight, timing

**frame time**:
The milliseconds from one painted frame to the next.
_Avoid_: fps, frame rate

**input to paint**:
The milliseconds from a pointer event to the end of the frame that shows it.
_Avoid_: input lag, latency

**known failure**:
A test that is skipped, marked to do, expected to fail, or asserts nothing.
_Avoid_: known bug, disabled test

**the bar**:
The checks, goals and limits that ci enforces.
_Avoid_: quality bar, standard, baseline

**lowers the bar**:
A pull request lowers the bar when it raises a limit, moves a goal, moves a metric away from its goal, removes a metric, check step, job or spec invariant, skips a test, makes a check step a warning or local, or turns down a lint or type rule.
_Avoid_: regresses, weakens, loosens

**changes ci**:
An edit to a file that decides which checks run or how they judge: a workflow, a check step or script, test selection, the gate, or lint and type config. Tests, fixtures, specs and docs alone do not change ci.
_Avoid_: touches infra, tooling change

**countersign**:
A comment `countersign <head> right: <reason>` on a pull request that lowers the bar, from an agent that did not write it. The `bar` check fails until one names the current head.
_Avoid_: approval, sign-off, review

## How a change is shown to work

**ready**:
The editor's mark, `data-editor-ready`, that the open slide has painted with its icons loaded. A browser test waits for it before it acts.
_Avoid_: loaded, a local settled helper

**kept wait**:
A fixed wait in a browser test that no event can replace, written with `keptWait`. The `no-blind-wait` lint counts them per file.
_Avoid_: sleep, allowed timeout

**proof**:
The commands a builder ran for a change and what they printed.
_Avoid_: evidence, verification, validation

**planted fault**:
A break put into code on purpose, to see whether a check catches it.
_Avoid_: mutant, planted break, injected bug

## How a pull request is named

**title**:
A pull request or commit's first line: an imperative verb and one outcome in at most 72 characters, with no full stop.
_Avoid_: subject, headline, summary line

**area**:
The part of AirDesign a pull request touches, a label the `bar` check adds from the changed paths in `scripts/areas.json`: `editor`, `aira`, `deck-home`, `sign-in`, `core`, `verify`, `specs` and `tooling`.
_Avoid_: component, scope, module
