# Measure Aira

Set `AIRA_EVAL_KEY` in your environment to use the real model. Without a key, the runner uses scripted replies to exercise the pipeline. Use `--model-key-env NAME` to read a different variable. Use `--model` and `--effort` to vary the model settings.

```sh
pnpm aira-eval run --arm base-a
pnpm aira-eval run --arm base-b
pnpm aira-eval score test-results/aira-eval/base-a
pnpm aira-eval score test-results/aira-eval/base-b
pnpm aira-eval pairs test-results/aira-eval/base-a test-results/aira-eval/base-b --out test-results/aira-eval/blind
```

Each arm defaults to three exchanges for each of eight fixed briefs. Use `--brief results-grid,service-restyle --runs 1` for a smoke run. Use `--out DIR` to choose a fresh arm folder. The runner starts and stops its own verify-airdesign stack and signs in with a new account per exchange. Allow roughly $15 to $40 in model spend per live arm until you have measured charges.

Give each judge one packet of PNGs and the matching prompts. Keep `key.json` private to the person tallying. Collect each preference verdict into one JSON array. Combine the action-title verdicts into a second array.

```sh
pnpm aira-eval tally test-results/aira-eval/blind/key.json preference.json --titles action-titles.json
```

The scorer reads the saved deck, measured problems, chat, model turn charges and timestamps, and the first visible result. It reports arm totals, per-brief spread, each run's end state, and which claims it could check. L5 divides the full model-turn charge and time span by the number of clean, nonblank, screenshot-reviewed slides per run. C2 checks explicit counts and slide-level completion claims. It reports how many claims it could check so zero mismatches can be read with their coverage.
