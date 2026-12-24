export const sql = `
create function session.forget_admin() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  update session.credit_history set admin = '', once = 'forgotten_' || id where admin = old.email;
  update session.feedback_change set admin = '', once = 'forgotten_' || id where admin = old.email;
  return null;
end
$$;
create trigger account_forgotten after delete on session.account
  for each row execute function session.forget_admin();
alter table session.credit_history
  add column by_agent boolean check (by_agent is null or admin is not null);
alter table session.feedback_change add column by_agent boolean;
`
