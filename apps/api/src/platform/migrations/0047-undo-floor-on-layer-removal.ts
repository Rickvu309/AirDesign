export const sql = `
alter function deck.remove_deleted_layers(integer, integer) rename to remove_deleted_layers_any_age;
revoke all on function deck.remove_deleted_layers_any_age(integer, integer) from public, deck;

create function deck.remove_deleted_layers(days integer, batch integer) returns integer
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if days is null or days < 7 then
    raise exception 'undo reaches back 7 days, so deleted layers stay at least 7 days';
  end if;
  return deck.remove_deleted_layers_any_age(days, batch);
end
$$;
revoke all on function deck.remove_deleted_layers(integer, integer) from public;
grant execute on function deck.remove_deleted_layers(integer, integer) to deck;
`
