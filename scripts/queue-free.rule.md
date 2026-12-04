# Every duty the merge queue did still happens on the push to `main` when no queue run passed for that commit

`scripts/queue-free.test.mjs` fails a ci step or job that runs only on `merge_group` unless it has a duty on the push; `ci-duration.test.mjs` and `ci-queued.test.mjs` hold the push timing. Only the `queue-drop` comment is queue-only.
