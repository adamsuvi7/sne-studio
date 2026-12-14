-- Cravto Studio: simpan proyek, foto, template, preset, dan Brand Kit di akun pengguna.
-- Satu tabel untuk semua jenis data; isi foto disimpan di bucket "cravto-assets" (folder = id pengguna).

create table if not exists public.cravto_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('project', 'asset', 'template', 'preset', 'brand')),
  id text not null check (length(id) between 1 and 64),
  -- Isi proyek/template/preset/brand, atau info foto (nama, ukuran); null bila dihapus
  data jsonb,
  -- Waktu perubahan di perangkat (ms). Versi terbaru menang.
  updated_at bigint not null,
  deleted boolean not null default false,
  -- Waktu server; dipakai perangkat lain untuk mengambil yang berubah sejak terakhir sinkron
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, kind, id)
);

create index if not exists cravto_items_user_synced_idx on public.cravto_items (user_id, synced_at);

-- Versi lama tidak boleh menimpa versi yang lebih baru dari perangkat lain
create or replace function public.cravto_items_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null;
  end if;
  new.synced_at := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists cravto_items_guard on public.cravto_items;
create trigger cravto_items_guard
  before insert or update on public.cravto_items
  for each row execute function public.cravto_items_guard();

alter table public.cravto_items enable row level security;

drop policy if exists "cravto items: baca milik sendiri" on public.cravto_items;
create policy "cravto items: baca milik sendiri" on public.cravto_items
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "cravto items: tambah milik sendiri" on public.cravto_items;
create policy "cravto items: tambah milik sendiri" on public.cravto_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "cravto items: ubah milik sendiri" on public.cravto_items;
create policy "cravto items: ubah milik sendiri" on public.cravto_items
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "cravto items: hapus milik sendiri" on public.cravto_items;
create policy "cravto items: hapus milik sendiri" on public.cravto_items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Bucket privat untuk foto, logo, font, dan potongan subjek. 50 MB = batas paket gratis.
insert into storage.buckets (id, name, public, file_size_limit)
values ('cravto-assets', 'cravto-assets', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "cravto assets: baca milik sendiri" on storage.objects;
create policy "cravto assets: baca milik sendiri" on storage.objects
  for select to authenticated using (bucket_id = 'cravto-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "cravto assets: tambah milik sendiri" on storage.objects;
create policy "cravto assets: tambah milik sendiri" on storage.objects
  for insert to authenticated with check (bucket_id = 'cravto-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "cravto assets: ubah milik sendiri" on storage.objects;
create policy "cravto assets: ubah milik sendiri" on storage.objects
  for update to authenticated using (bucket_id = 'cravto-assets' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'cravto-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "cravto assets: hapus milik sendiri" on storage.objects;
create policy "cravto assets: hapus milik sendiri" on storage.objects
  for delete to authenticated using (bucket_id = 'cravto-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
