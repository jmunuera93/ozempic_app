-- Versión 10: notas del menú y productos habituales. Se puede ejecutar más de una vez sin perder datos.
create table if not exists public.menu_notas (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  tipo text not null,
  plato text not null default '',   -- receta a la que se refiere la nota, o 'fuera'
  texto text not null,
  primary key (user_id, fecha, tipo)
);
create table if not exists public.productos_fijos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  categoria text,
  cantidad text,
  activo boolean not null default true,
  detalle text,                     -- reservado: producto concreto que se compra
  enlace text,                      -- reservado: página del producto
  foto text                         -- reservado: foto del producto
);

alter table public.menu_notas enable row level security;
alter table public.productos_fijos enable row level security;
revoke all on public.menu_notas, public.productos_fijos from anon;
grant select, insert, update, delete on public.menu_notas, public.productos_fijos to authenticated;

-- Solo las cuentas con perfil. Las notas las leen los dos y cada uno escribe las suyas; los habituales son comunes.
drop policy if exists notas_leer on public.menu_notas;
drop policy if exists notas_escribir on public.menu_notas;
drop policy if exists fijos_todo on public.productos_fijos;
create policy notas_leer on public.menu_notas for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid()));
create policy notas_escribir on public.menu_notas for all to authenticated
  using (user_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid()))
  with check (user_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid()));
create policy fijos_todo on public.productos_fijos for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid()))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid()));

notify pgrst, 'reload schema';
