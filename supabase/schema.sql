-- Run once in the Supabase SQL editor (Dashboard → SQL → New query).

create table if not exists cards (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique,             -- nanoid(12), URL-safe alphabet
  title          text,
  envelope_style text not null,
  card_size      text not null,
  status         text not null default 'uploading' check (status in ('uploading','ready')),
  assets         jsonb not null default '{}',
  audio_path     text,
  audio_volume   real not null default 0.7,
  created_at     timestamptz not null default now()
);
alter table cards enable row level security;      -- no public policies; the server uses the service role

create table if not exists app_heartbeat (id int primary key, pinged_at timestamptz);
alter table app_heartbeat enable row level security;

-- Storage bucket: public read (object paths contain a random UUID).
-- Public buckets serve objects by exact path only; listing requires a key with
-- storage.objects SELECT permission, and there are no anon policies here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cards', 'cards', true, 52428800, array['image/webp','image/jpeg','audio/mpeg','audio/mp4'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
