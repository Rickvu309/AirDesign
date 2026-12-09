---- MODULE RunGuardReopen ----
EXTENDS Naturals
\* One layer L, one agent run, the server and one tab. A person deletes L or brings it back, from another tab that
\* the server and this tab both fold. A person's edit protects L from the run while the run is running (protect in
\* packages/doom/src/history/apply-edit.ts), and the protection stays when the edit deletes L: it is what keeps the
\* run from bringing back a layer the person deleted. The agent writes L once, deleting it or bringing it back, and
\* the server refuses that write when the run is not running or L is protected; the tab folds only what landed.
\* The tab may reopen with no saved copy. Its open leaves out every deleted layer the tab does not hold (shipped in
\* packages/live/src/doom-remote.ts, heldNodes in apps/api/src/doom/doom-deck.ts), and the tab reads the run's
\* protected layers from that open (readRuns in packages/doom/src/model/fold-json.ts) whether it holds them or not.
\* A person may also place a block B while the run runs, which protects it, and undo the placing, which discards
\* B's layers for good and drops them from the run's protection, and nothing else (discardInsertedBlocks in
\* apply-edit.ts), in the server and in the tab alike, whether or not the tab holds L.
VARIABLES r, live, sg, tg, held, w, d, reopens, b, bg, tbg

vars == <<r, live, sg, tg, held, w, d, reopens, b, bg, tbg>>

Init ==
  /\ r = "idle" /\ live = TRUE /\ sg = FALSE /\ tg = FALSE /\ held = TRUE
  /\ w = "none" /\ d = 0 /\ reopens = 0
  /\ b = "none" /\ bg = FALSE /\ tbg = FALSE

Start ==
  /\ r = "idle" /\ r' = "running"
  /\ UNCHANGED <<live, sg, tg, held, w, d, reopens, b, bg, tbg>>

Stop ==
  /\ r = "running" /\ r' = "stopped"
  /\ UNCHANGED <<live, sg, tg, held, w, d, reopens, b, bg, tbg>>

\* Both copies fold the person's edit the same way, and a layer that comes back reaches the tab with its row.
Person ==
  /\ d < 2 /\ d' = d + 1
  /\ live' = ~live
  /\ sg' = (sg \/ r = "running")
  /\ tg' = (tg \/ r = "running")
  /\ held' = (held \/ live')
  /\ UNCHANGED <<r, w, reopens, b, bg, tbg>>

Agent ==
  /\ r # "idle" /\ w = "none"
  /\ IF r = "running" /\ ~sg
       THEN /\ w' = "landed" /\ live' = ~live /\ held' = (held \/ live')
       ELSE /\ w' = "refused" /\ UNCHANGED <<live, held>>
  /\ UNCHANGED <<r, sg, tg, d, reopens, b, bg, tbg>>

Reopen ==
  /\ reopens < 2 /\ reopens' = reopens + 1
  /\ held' = live
  /\ tg' = sg
  /\ tbg' = bg
  /\ UNCHANGED <<r, live, sg, w, d, b, bg>>

Place ==
  /\ b = "none" /\ b' = "placed"
  /\ bg' = (r = "running") /\ tbg' = (r = "running")
  /\ UNCHANGED <<r, live, sg, tg, held, w, d, reopens>>

Discard ==
  /\ b = "placed" /\ b' = "discarded"
  /\ bg' = FALSE /\ tbg' = FALSE
  /\ UNCHANGED <<r, live, sg, tg, held, w, d, reopens>>

Next == Start \/ Stop \/ Person \/ Agent \/ Reopen \/ Place \/ Discard

Spec == Init /\ [][Next]_vars

TypeOK ==
  /\ r \in {"idle", "running", "stopped"}
  /\ live \in BOOLEAN /\ sg \in BOOLEAN /\ tg \in BOOLEAN /\ held \in BOOLEAN
  /\ w \in {"none", "landed", "refused"} /\ d \in 0..2 /\ reopens \in 0..2
  /\ b \in {"none", "placed", "discarded"} /\ bg \in BOOLEAN /\ tbg \in BOOLEAN

\* The tab and the server fold the same deck: the same protected layers in the run, whether the tab holds L or not.
TabAgrees == tg = sg /\ tbg = bg

\* A tab holds every layer on the deck.
TabHoldsLive == live => held

\* The agent's write lands only while its run is running and on a layer no person changed during the run.
RunRespectsPerson == [][(w = "none" /\ w' = "landed") => (r = "running" /\ ~sg)]_vars
====
