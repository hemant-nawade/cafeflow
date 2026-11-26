-- =====================================================================
-- CafeFlow · part 4: photo storage + kitchen edit guard. Safe to re-run.
-- =====================================================================

-- Kitchen staff may only switch items on/off (sold out), never change prices or details
create or replace function public.kitchen_item_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated') and staff_role(old.cafe_id) = 'kitchen' then
    if (to_jsonb(new) - 'is_available') is distinct from (to_jsonb(old) - 'is_available') then
      raise exception 'NOT_ALLOWED: kitchen staff can only mark items available or sold out';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_kitchen_item_guard on public.items;
create trigger trg_kitchen_item_guard before update on public.items for each row execute function public.kitchen_item_guard();

-- Public buckets: menu photos and cafe logos (read by anyone, written only by that cafe's owner/manager)
do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('menu-images', 'menu-images', true, 2097152, array['image/jpeg','image/png','image/webp']),
           ('cafe-logos', 'cafe-logos', true, 1048576, array['image/jpeg','image/png','image/webp','image/svg+xml'])
    on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

    drop policy if exists cf_img_read on storage.objects;
    drop policy if exists cf_img_write on storage.objects;
    drop policy if exists cf_img_update on storage.objects;
    drop policy if exists cf_img_delete on storage.objects;
    create policy cf_img_read on storage.objects for select using (bucket_id in ('menu-images','cafe-logos'));
    -- first folder of the path must be the cafe id: <cafe_id>/<file>
    create policy cf_img_write on storage.objects for insert to authenticated with check (
      bucket_id in ('menu-images','cafe-logos') and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager']));
    create policy cf_img_update on storage.objects for update to authenticated using (
      bucket_id in ('menu-images','cafe-logos') and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager']));
    create policy cf_img_delete on storage.objects for delete to authenticated using (
      bucket_id in ('menu-images','cafe-logos') and public.has_role(((storage.foldername(name))[1])::uuid, array['owner','manager']));
  end if;
end $$;
