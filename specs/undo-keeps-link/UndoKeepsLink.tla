---- MODULE UndoKeepsLink ----
\* A chart linked to its data A, a person's data change to B in one tab, another tab that unlinks the chart and
\* undoes that, or makes a change of its own inside the chart, and the person's Undo of the data change (`undo` in
\* packages/doom/src/history/undo.ts, `keepsLink` in packages/doom/src/history/undo-keeps-link.ts). A data change
\* writes the link and redraws the layers. Undo puts the layers back. It writes the link back when the data change is
\* still the link's last writer, and also when the other tab's last write left the link the data change made and
\* nothing changed inside the chart since: the chart was linked before the change, so the undo leaves it linked to A.
\* A change of the other tab's own inside the chart unlinks it where it lands (`completedEdit`), and the undo then
\* leaves it unlinked.
\* The other tab may also delete the chart and undo that, at any time. The server takes no write to a deleted chart, so
\* its link cannot go back; an undo of its data change pressed while the chart is deleted leaves the layers inside it too
\* (`onStandingLayers` in packages/doom/src/history/standing-layers.ts) and is spent with nothing to undo. An undo of an
\* agent run goes through the same step.
\* link is what the server holds: "A", "B" or "none". layers is the data the layers show. owner is the link's last
\* writer: "step" for the data change, "other" for the other tab. out is TRUE while the other tab's unlink stands,
\* saved the link it replaced, and real TRUE once the other tab changed something inside the chart. gone is TRUE while
\* the chart is deleted, and spent TRUE once the person's undo found nothing it could put back.
\* Out of scope: the other tab undoing its unlink after the person's undo (it links the chart again to the data it
\* saw, whatever the layers show), redo, and a tab that has not caught up (specs/undo-link).
EXTENDS Naturals

VARIABLES link, layers, owner, changed, undone, out, saved, real, gone, spent

vars == <<link, layers, owner, changed, undone, out, saved, real, gone, spent>>

TypeOK ==
  /\ link \in {"A", "B", "none"} /\ layers \in {"A", "B"} /\ owner \in {"file", "step", "other"}
  /\ saved \in {"A", "B", "none"} /\ {changed, undone, out, real, gone, spent} \subseteq BOOLEAN

Init ==
  /\ link = "A" /\ layers = "A" /\ owner = "file" /\ changed = FALSE /\ undone = FALSE /\ out = FALSE
  /\ saved = "none" /\ real = FALSE /\ gone = FALSE /\ spent = FALSE

Change ==
  /\ ~changed /\ ~gone /\ link = "A"
  /\ link' = "B" /\ layers' = "B" /\ owner' = "step" /\ changed' = TRUE
  /\ UNCHANGED <<undone, out, saved, real, gone, spent>>

OtherUnlinks ==
  /\ ~gone /\ ~out /\ ~real /\ ~undone /\ link # "none"
  /\ saved' = link /\ link' = "none" /\ owner' = "other" /\ out' = TRUE
  /\ UNCHANGED <<layers, changed, undone, real, gone, spent>>

OtherUndoes ==
  /\ ~gone /\ out /\ ~undone
  /\ link' = saved /\ owner' = "other" /\ out' = FALSE
  /\ UNCHANGED <<layers, changed, undone, saved, real, gone, spent>>

OtherChangesInside ==
  /\ ~gone /\ ~real /\ ~out /\ ~undone
  /\ real' = TRUE /\ link' = "none" /\ owner' = "other"
  /\ UNCHANGED <<layers, changed, undone, out, saved, gone, spent>>

OtherDeletes ==
  /\ ~gone
  /\ gone' = TRUE
  /\ UNCHANGED <<link, layers, owner, changed, undone, out, saved, real, spent>>

OtherRestores ==
  /\ gone
  /\ gone' = FALSE
  /\ UNCHANGED <<link, layers, owner, changed, undone, out, saved, real, spent>>

Relinks == owner = "step" \/ (link = "B" /\ ~real)

UndoWhileDeleted ==
  /\ changed /\ ~undone /\ ~spent /\ gone /\ link # "none"
  /\ spent' = TRUE
  /\ UNCHANGED <<link, layers, owner, changed, undone, out, saved, real, gone>>

Undo ==
  /\ changed /\ ~undone /\ ~spent /\ (gone => link = "none")
  /\ undone' = TRUE /\ layers' = "A"
  /\ IF link # "none" /\ Relinks THEN link' = "A" /\ owner' = "step" ELSE UNCHANGED <<link, owner>>
  /\ UNCHANGED <<changed, out, saved, real, gone, spent>>

Next == Change \/ OtherUnlinks \/ OtherUndoes \/ OtherChangesInside \/ OtherDeletes \/ OtherRestores
  \/ UndoWhileDeleted \/ Undo

Spec == Init /\ [][Next]_vars

\* A linked chart shows its own data.
Drawn == link # "none" => layers = link

\* An undo of the data change, with nothing left changed inside the chart by anyone else, leaves it linked to A.
KeepsLink == undone /\ ~real /\ ~out => link = "A"

====
