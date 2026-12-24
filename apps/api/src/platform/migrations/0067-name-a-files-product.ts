export const sql = `
alter table deck.doom add column product text not null default 'deck';
alter table deck.template add column product text not null default 'deck';
`
