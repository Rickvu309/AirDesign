export const sql = `
create index doom_edit_run_undo on deck.doom_edit (deck, (edit -> 'runUndo' ->> 'run'), rev)
  where edit -> 'runUndo' ->> 'run' is not null;
create statistics deck.doom_edit_run_undo on (edit -> 'runUndo' ->> 'run') from deck.doom_edit;
analyze deck.doom_edit;
`
