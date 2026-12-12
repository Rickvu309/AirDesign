export const sql = `
create or replace function deck.sized(moved text, change bigint) returns void
language plpgsql set search_path = pg_catalog as $$
declare
  was bigint;
  now bigint;
  most bigint := coalesce(nullif(current_setting('deck.size_limit', true), '')::bigint, 10000000);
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
`
