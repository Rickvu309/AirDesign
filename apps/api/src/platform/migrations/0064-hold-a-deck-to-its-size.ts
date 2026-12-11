export const sql = `
alter table deck.doom add column size bigint;

create function deck.row_bytes(node jsonb, revs jsonb) returns bigint
language sql immutable set search_path = pg_catalog as $$
  select octet_length(node::text)::bigint + coalesce(octet_length(revs::text), 0)
$$;

create function deck.sized(moved text, change bigint) returns void
language plpgsql set search_path = pg_catalog as $$
declare
  was bigint;
  now bigint;
  most bigint := coalesce(nullif(current_setting('deck.size_limit', true), '')::bigint, 70000000);
begin
  select size into was from deck.doom where id = moved for update;
  if not found then return; end if;
  if was is null then
    select coalesce(sum(deck.row_bytes(node, revs)), 0) into now from deck.doom_node where deck = moved;
  else
    now := was + change;
  end if;
  if change > 0 and now > most then
    raise exception 'deck % would hold % bytes', moved, now using errcode = 'AD413';
  end if;
  update deck.doom set size = now where id = moved;
end
$$;

create function deck.size_added() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare each record;
begin
  for each in select deck, sum(deck.row_bytes(node, revs)) as change from added group by deck loop
    perform deck.sized(each.deck, each.change::bigint);
  end loop;
  return null;
end
$$;

create function deck.size_changed() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare each record;
begin
  for each in
    select deck, sum(change) as change from (
      select deck, deck.row_bytes(node, revs) as change from added
      union all
      select deck, -deck.row_bytes(node, revs) from removed
    ) moved group by deck
  loop
    perform deck.sized(each.deck, each.change::bigint);
  end loop;
  return null;
end
$$;

create function deck.size_removed() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare each record;
begin
  for each in select deck, -sum(deck.row_bytes(node, revs)) as change from removed group by deck loop
    perform deck.sized(each.deck, each.change::bigint);
  end loop;
  return null;
end
$$;

create trigger doom_node_size_added after insert on deck.doom_node
  referencing new table as added for each statement execute function deck.size_added();
create trigger doom_node_size_changed after update on deck.doom_node
  referencing old table as removed new table as added for each statement execute function deck.size_changed();
create trigger doom_node_size_removed after delete on deck.doom_node
  referencing old table as removed for each statement execute function deck.size_removed();
`
