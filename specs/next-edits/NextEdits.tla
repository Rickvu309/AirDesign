---- MODULE NextEdits ----
\* A tab sends its waiting edits together (`drain` in packages/live/src/doom-deck.ts, `nextAfter` in
\* packages/live/src/doom-queue.ts, `landInTurn` in packages/catalog/src/next-edits.ts). Edit 1 changes a title's
\* words, edit 2 changes them again, on edit 1, and edit 3 names a layer nobody else touches. Another person changes
\* those words once: 4 in log. The first request after a loss holds one edit. An answer that says the server takes more
\* lets the tab put every waiting edit in the next request. The model starts right after such an answer, with the three
\* edits on their way. The server lands them one at a time, in order, and stops at the first it refuses, so another
\* person's edit can land between two of them. A refusal of a request that held more than one edit decides nothing:
\* the tab sends its first edit alone, and only the answer to an edit sent alone drops it and tells the person.
\* log is what the server holds, oldest first, and known how much of it the tab holds. told is the edits the person was
\* told were refused. sent is the edits of the request in flight, rest those the server has yet to land, and reply its
\* answer on the way: 0 for none, Refused, or the place in log it names. takes says that answer comes from a server
\* that takes more than one edit. One thing goes wrong at most: the connection is lost, and the server lands the rest
\* without the tab (GiveUp, ghost) or stops there (Restart), or the server is rolled back to code that refuses more
\* than one edit (old).
\* Out of scope: an undo, a redo and an edit guarded by what it read, which the tab sends alone (undo-behind,
\* read-base), and when the tab sends again (follow-retry).
EXTENDS Integers, Sequences

VARIABLES log, known, told, sent, rest, reply, takes, ghost, old, cuts

vars == <<log, known, told, sent, rest, reply, takes, ghost, old, cuts>>

Refused == -1
Mine == <<1, 2, 3>>
Range(s) == {s[i] : i \in 1..Len(s)}
At(e) == CHOOSE i \in 1..Len(log) : log[i] = e
Kept(gone) == SelectSeq(Mine, LAMBDA e : e \notin gone)
Waiting == Kept(told \cup Range(SubSeq(log, 1, known)))

\* An edit of the words lands only on the words it was made on.
Fits(e) ==
  CASE e = 1 -> 4 \notin Range(log)
    [] e = 2 -> 1 \in Range(log) /\ (4 \in Range(log) => At(4) < At(1))
    [] OTHER -> TRUE

TypeOK ==
  /\ Range(log) \subseteq 1..4 /\ known \in 0..Len(log) /\ told \subseteq 1..3
  /\ Range(sent) \subseteq 1..3 /\ Range(rest) \subseteq Range(sent) /\ Range(ghost) \subseteq 1..3
  /\ reply \in Refused..Len(log) /\ takes \in BOOLEAN /\ old \in BOOLEAN /\ cuts \in 0..1

Init ==
  /\ log = <<>> /\ known = 0 /\ told = {} /\ sent = Mine /\ rest = Mine /\ reply = 0
  /\ takes = TRUE /\ ghost = <<>> /\ old = FALSE /\ cuts = 0

\* The tab sends its waiting edits, all of them when it heard that the server takes more than one.
Ask(waiting, all) ==
  LET edits == IF waiting = <<>> \/ all THEN waiting ELSE <<Head(waiting)>>
      turned == old /\ Len(edits) > 1
  IN /\ sent' = edits
     /\ rest' = (IF turned THEN <<>> ELSE edits)
     /\ reply' = (IF turned THEN Refused ELSE 0)
     /\ takes' = (edits # <<>> /\ ~old)

Online ==
  /\ sent = <<>> /\ Waiting # <<>>
  /\ Ask(Waiting, FALSE)
  /\ UNCHANGED <<log, known, told, ghost, old, cuts>>

Land ==
  /\ rest # <<>>
  /\ LET e == Head(rest)
         held == e \in Range(log)
         first == Len(rest) = Len(sent)
         before == IF first THEN 0 ELSE sent[Len(sent) - Len(rest)]
     IN IF held \/ Fits(e)
        THEN /\ log' = (IF held THEN log ELSE Append(log, e))
             /\ rest' = Tail(rest)
             /\ reply' = (IF Len(rest) > 1 THEN 0 ELSE IF held THEN At(e) ELSE Len(log) + 1)
        ELSE /\ rest' = <<>>
             /\ reply' = (IF first THEN Refused ELSE At(before))
             /\ UNCHANGED log
  /\ UNCHANGED <<known, told, sent, takes, ghost, old, cuts>>

Hear ==
  /\ reply # 0
  /\ IF reply # Refused
     THEN /\ known' = (IF known >= reply THEN known ELSE Len(log)) /\ told' = told
          /\ Ask(Kept(told \cup Range(SubSeq(log, 1, known'))), takes)
     ELSE IF Len(sent) > 1
     THEN Ask(Waiting, FALSE) /\ UNCHANGED <<known, told>>
     ELSE LET gone == IF sent[1] = 1 THEN {1, 2} ELSE Range(sent)
          IN /\ known' = Len(log)
             /\ told' = told \cup (gone \ Range(log))
             /\ Ask(Kept(told' \cup Range(log)), FALSE)
  /\ UNCHANGED <<log, ghost, old, cuts>>

\* The tab catches up on its own, as its held read does, also while a request is in flight.
CatchUp ==
  /\ known < Len(log)
  /\ known' = Len(log)
  /\ UNCHANGED <<log, told, sent, rest, reply, takes, ghost, old, cuts>>

Other ==
  /\ 4 \notin Range(log) /\ Waiting # <<>>
  /\ log' = Append(log, 4)
  /\ UNCHANGED <<known, told, sent, rest, reply, takes, ghost, old, cuts>>

Lose ==
  /\ sent # <<>> /\ cuts = 0 /\ ~old /\ cuts' = 1
  /\ sent' = <<>> /\ rest' = <<>> /\ reply' = 0 /\ takes' = FALSE
  /\ UNCHANGED <<log, known, told, old>>

GiveUp == Lose /\ ghost' = rest

Restart == Lose /\ rest # <<>> /\ ghost' = <<>>

GhostLand ==
  /\ ghost # <<>>
  /\ LET e == Head(ghost)
         held == e \in Range(log)
     IN /\ log' = (IF ~held /\ Fits(e) THEN Append(log, e) ELSE log)
        /\ ghost' = (IF held \/ Fits(e) THEN Tail(ghost) ELSE <<>>)
  /\ UNCHANGED <<known, told, sent, rest, reply, takes, old, cuts>>

RollBack ==
  /\ ~old /\ cuts = 0 /\ reply # 0 /\ old' = TRUE
  /\ UNCHANGED <<log, known, told, sent, rest, reply, takes, ghost, cuts>>

Next ==
  Online \/ Land \/ Hear \/ CatchUp \/ Other \/ GiveUp \/ Restart \/ GhostLand \/ RollBack

Spec == Init /\ [][Next]_vars /\ WF_vars(Online) /\ WF_vars(Land) /\ WF_vars(Hear)

LandedMine == SelectSeq(log, LAMBDA e : e # 4)

\* Each edit lands once at most, and the edits land in the order the person made them.
InOrder == \A i, j \in 1..Len(LandedMine) : i < j => LandedMine[i] < LandedMine[j]

\* An edit the person was told of never lands, before or after.
ToldNeverLands == told \cap Range(log) = {}

\* Only the words another person changed first are refused, whatever the server or the connection did.
OnlyStaleIsTold == told \subseteq {1, 2} /\ (told # {} => 4 \in Range(log))

\* Once nothing waits, every edit has landed or the person was told of it.
NothingLost == Waiting = <<>> => Range(Mine) \subseteq told \cup Range(log)

Drains == <>(Waiting = <<>>)
====
