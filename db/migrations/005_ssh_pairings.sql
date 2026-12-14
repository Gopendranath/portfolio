create table if not exists ssh_pairings (
  code text primary key,
  secret_hash text not null,
  auth_user_id text,
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists ssh_pairings_expires_at_idx
  on ssh_pairings (expires_at);

insert into schema_migrations (name) values ('005_ssh_pairings.sql')
on conflict (name) do nothing;
