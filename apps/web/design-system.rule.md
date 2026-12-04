# New web code stays on the design system

`apps/web/.oxlintrc.json` runs the `outtrue` design-system rules over `apps/web/src`, and each message names the fix. Code that broke a rule when it arrived is a per-file count in that rule's `baseline`, which only shrinks. Never raise a count: the `bar` check lists a raised or added count as lowering the bar.
