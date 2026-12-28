-- Client access is denied. Only the authenticated snapshot function accesses this table.
begin;
create table public.daftar_snapshots (
  owner_tag text not null check (owner_tag ~ '^[0-9a-f]{64}$'),
  project_id uuid not null,
  saved_at bigint not null,
  envelope text not null check (octet_length(envelope) between 40 and 8192),
  payload text not null check (octet_length(payload) between 40 and 8400000),
  primary key (owner_tag, project_id)
);
alter table public.daftar_snapshots enable row level security;
revoke all on public.daftar_snapshots from public,anon,authenticated;
grant select,insert,update,delete on public.daftar_snapshots to service_role;
create policy daftar_server_only on public.daftar_snapshots as restrictive for all to anon,authenticated using(false) with check(false);
commit;
