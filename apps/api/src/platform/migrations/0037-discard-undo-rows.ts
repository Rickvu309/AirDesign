export const sql = `
create function deck.discard_undo_rows(target text, address text, undo_rev integer, expected integer) returns void
language plpgsql security definer set search_path = pg_catalog as $$
declare
  removed integer;
begin
  perform 1 from deck.doom
    where id = target and owner = address and rev = undo_rev and trashed is null for update;
  if not found then
    raise insufficient_privilege using message = 'Discard requires the active deck owner and revision';
  end if;

  with recursive roots(id, inserted) as (
    select w ->> 'node', w -> 'base'
    from deck.doom_edit e cross join lateral jsonb_array_elements(e.edit -> 'writes') w
    where e.deck = target and e.rev = undo_rev
      and w ->> 'blockUndo' = 'discard' and w ->> 'prop' = 'parent' and w -> 'value' = 'null'::jsonb
  ), tree(id, inserted, untouched) as (
    select n.id, r.inserted, coalesce(n.node -> 'rev' = r.inserted and n.revs -> 'type' = r.inserted, false)
    from roots r join deck.doom_node n on n.deck = target and n.id = r.id
    where n.parent is not null and jsonb_typeof(n.node -> 'origin') = 'object'
    union
    select n.id, t.inserted, coalesce(n.node -> 'rev' = t.inserted and n.revs -> 'type' = t.inserted, false)
    from tree t join deck.doom_node n on n.deck = target and n.parent = t.id
  )
  delete from deck.doom_node n
    where n.deck = target and n.id in (select id from tree)
      and not exists (select 1 from tree where not untouched);
  get diagnostics removed = row_count;
  if removed is distinct from expected or removed = 0 then
    raise check_violation using message = 'Discard requires the whole untouched inserted tree';
  end if;
end
$$;
revoke all on function deck.discard_undo_rows(text, text, integer, integer) from public;
grant execute on function deck.discard_undo_rows(text, text, integer, integer) to deck;
`
