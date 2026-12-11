---- MODULE HistoryTrim ----
\* Trimming a deck's saved edit history older than 7 days (deck.trim_history in
\* apps/api/src/platform/migrations/0056-trim-old-history.ts, ridden by trimAfterSave in
\* apps/api/src/doom/history-trim.ts after each save) against every reader of the deck's edit rows.
\* Edits are numbered from 1 in the order they land. One agent's run wrote edit e when bit e - 1 of run is set; a
\* person wrote the rest.
\* The clock: every edit up to old landed more than 7 days ago. Time moves on (Tick), and the server's clock may
\* also go back (ClockBack).
\* A trim call takes the next rows after the floor tr, at most Bound of them, while each is old, and leaves each as
\* its marks: its once, its author, its run undo flag and its last box and parent writes. It moves tr up. One call
\* is one transaction, so a call stopped inside changes nothing, and a stop between calls is any interleaving. Every
\* save makes one call after it lands (Ride); the backlog command makes the same call (Trim). A save's call may
\* stop and change nothing: its time budget runs out, the pool is busy, or another call holds the deck. The next
\* save or the backlog command takes those rows later.
\* Readers. A tab catching up from any cursor k below n reads rows k+1..n (sinceDoom); below the floor it is told
\* to read the deck again (refusal cursor), as every refused catch-up is today. A run's undo or redo reads every
\* row of the run (readRunRecord) and is refused as expired when one is old or a mark; when it is not refused, the
\* run's start positions read whole rows after its first edit and the marks below it. Onces, authors and landing
\* times stay on every row, so an offline replay, the run times and the agent's undone runs read the same after a
\* trim.
\* told is what the last read answered, and marked whether it read a mark where it needed a whole row. Every other
\* step clears both.
\* Out of scope: which writes a run undo puts back (doom-runs and run-redo model that), and the deleted-layer
\* removal (layer-removal).
EXTENDS Integers

CONSTANTS Max, Bound

VARIABLES n, run, old, tr, told, marked

vars == <<n, run, old, tr, told, marked>>

TypeOK ==
  /\ n \in 0..Max /\ run \in 0..(2 ^ Max - 1) /\ old \in 0..Max /\ tr \in 0..Max
  /\ told \in {"none", "undone", "refused", "caught"}
  /\ marked \in BOOLEAN

Init == n = 0 /\ run = 0 /\ old = 0 /\ tr = 0 /\ told = "none" /\ marked = FALSE

Cleared == told' = "none" /\ marked' = FALSE

Top == IF old < tr + Bound THEN old ELSE tr + Bound
Ride == tr' \in {tr, IF Top > tr THEN Top ELSE tr}

LandPerson ==
  /\ n < Max /\ n' = n + 1 /\ Ride /\ Cleared
  /\ UNCHANGED <<run, old>>

LandRun ==
  /\ n < Max /\ n' = n + 1 /\ run' = run + 2 ^ n /\ Ride /\ Cleared
  /\ UNCHANGED <<old>>

Tick ==
  /\ old < n /\ old' = old + 1 /\ Cleared
  /\ UNCHANGED <<n, run, tr>>

ClockBack ==
  /\ old > 0 /\ old' = old - 1 /\ Cleared
  /\ UNCHANGED <<n, run, tr>>

Trim ==
  /\ Top > tr /\ tr' = Top /\ Cleared
  /\ UNCHANGED <<n, run, old>>

ReadsMark(rows) == \E i \in rows : i <= tr

Catch ==
  /\ n > 0 /\ told' = "caught"
  /\ marked' = \E k \in 0..(n - 1) : k >= tr /\ ReadsMark((k + 1)..n)
  /\ UNCHANGED <<n, run, old, tr>>

Run == {e \in 1..Max : (run \div 2 ^ (e - 1)) % 2 = 1}
Expired == \E e \in Run : e <= old \/ e <= tr
First == CHOOSE e \in Run : \A f \in Run : e <= f

RunRead ==
  /\ run > 0
  /\ IF Expired
       THEN told' = "refused" /\ marked' = FALSE
       ELSE told' = "undone" /\ marked' = (ReadsMark(Run) \/ ReadsMark(First..n))
  /\ UNCHANGED <<n, run, old, tr>>

Next == LandPerson \/ LandRun \/ Tick \/ ClockBack \/ Trim \/ Catch \/ RunRead

Spec == Init /\ [][Next]_vars

\* Nothing a reader reaches is ever trimmed: no catch-up, undo, redo or start position reads a mark.
NothingReachableTrimmed == ~marked

\* A trim takes only edits the clock calls older than 7 days.
TrimsOnlyOld == [][tr' > tr => tr' <= old]_vars

\* While the clock has not gone back below the floor, a run undo after a trim is refused exactly when today's rule
\* refuses it. Below the floor the run stays refused as too old.
SameRefusal == [][(RunRead /\ tr <= old) => ((told' = "refused") <=> (\E e \in Run : e <= old))]_vars

====
