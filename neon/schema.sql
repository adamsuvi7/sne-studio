-- Cravto Studio: simpan proyek, foto, template, preset, dan Brand Kit di akun pengguna (Neon).
-- Jalankan sekali di Neon Console > SQL Editor, SESUDAH Neon Auth dan Data API diaktifkan
-- (keduanya membuat peran "authenticated" dan fungsi auth.user_id() yang dipakai di bawah).
-- Aman dijalankan ulang.

-- ---------- Data: satu tabel untuk semua jenis ----------
create table if not exists public.cravto_items (
  user_id text not null default (auth.user_id()),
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

-- ---------- Isi foto, logo, font: dipotong-potong (base64, maks. ~1 MB per potong) ----------
create table if not exists public.cravto_chunks (
  user_id text not null default (auth.user_id()),
  asset_id text not null check (length(asset_id) between 1 and 64),
  idx integer not null check (idx >= 0),
  -- Sama dengan updated_at baris foto di cravto_items; potongan versi lain diabaikan
  at bigint not null,
  body text not null check (length(body) <= 1100000),
  primary key (user_id, asset_id, idx)
);

-- ---------- Hanya pemilik yang bisa membaca dan menulis ----------
alter table public.cravto_items enable row level security;
alter table public.cravto_chunks enable row level security;

drop policy if exists "cravto items: milik sendiri" on public.cravto_items;
create policy "cravto items: milik sendiri" on public.cravto_items
  for all to authenticated
  using ((select auth.user_id()) = user_id)
  with check ((select auth.user_id()) = user_id);

drop policy if exists "cravto chunks: milik sendiri" on public.cravto_chunks;
create policy "cravto chunks: milik sendiri" on public.cravto_chunks
  for all to authenticated
  using ((select auth.user_id()) = user_id)
  with check ((select auth.user_id()) = user_id);

-- ---------- Tulis lewat fungsi (berjalan sebagai pengguna, jadi aturan di atas tetap berlaku) ----------
-- items: [{kind, id, data, updated_at, deleted}, ...]
create or replace function public.cravto_push(items jsonb)
returns void
language sql
set search_path = ''
as $$
  insert into public.cravto_items (user_id, kind, id, data, updated_at, deleted)
  select (select auth.user_id()), i.kind, i.id, i.data, i.updated_at, coalesce(i.deleted, false)
  from jsonb_to_recordset(items) as i(kind text, id text, data jsonb, updated_at bigint, deleted boolean)
  on conflict (user_id, kind, id) do update
    set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted;

  -- Foto yang dihapus: isinya ikut dibuang
  delete from public.cravto_chunks c
  using jsonb_to_recordset(items) as i(kind text, id text, deleted boolean)
  where i.kind = 'asset' and coalesce(i.deleted, false)
    and c.user_id = (select auth.user_id()) and c.asset_id = i.id;
$$;

create or replace function public.cravto_put_chunk(p_asset text, p_at bigint, p_idx integer, p_total integer, p_body text)
returns void
language sql
set search_path = ''
as $$
  delete from public.cravto_chunks
  where user_id = (select auth.user_id()) and asset_id = p_asset and idx >= p_total;

  insert into public.cravto_chunks (user_id, asset_id, idx, at, body)
  values ((select auth.user_id()), p_asset, p_idx, p_at, p_body)
  on conflict (user_id, asset_id, idx) do update set at = excluded.at, body = excluded.body;
$$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.cravto_items, public.cravto_chunks to authenticated;
revoke execute on function public.cravto_push(jsonb) from public;
revoke execute on function public.cravto_put_chunk(text, bigint, integer, integer, text) from public;
grant execute on function public.cravto_push(jsonb) to authenticated;
grant execute on function public.cravto_put_chunk(text, bigint, integer, integer, text) to authenticated;
