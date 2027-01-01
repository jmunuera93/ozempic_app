-- Versión 14: medidas corporales, cantidades compradas y enlace de las recetas (incluye la 12).
-- Se puede ejecutar más de una vez sin perder datos.
alter table public.meals add column if not exists enlace text;
alter table public.shopping_checks add column if not exists cantidades jsonb;   -- lo que cubría la compra, por unidad

create table if not exists public.medidas (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  cintura numeric(5,1) check (cintura > 0),   -- cm
  cadera numeric(5,1) check (cadera > 0),
  brazo numeric(5,1) check (brazo > 0),
  primary key (user_id, fecha)
);
alter table public.medidas enable row level security;
revoke all on public.medidas from anon;
grant select, insert, update, delete on public.medidas to authenticated;

-- Solo las cuentas con perfil: las leen los dos (para el informe) y cada uno escribe las suyas
drop policy if exists medidas_leer on public.medidas;
drop policy if exists medidas_escribir on public.medidas;
create policy medidas_leer on public.medidas for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid()));
create policy medidas_escribir on public.medidas for all to authenticated
  using (user_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid()))
  with check (user_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid()));

notify pgrst, 'reload schema';
