-- ===== DATOS PRIVADOS DE CADA CREADOR =====
create table public.datos_creador (
  usuario uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nombre text not null check (char_length(trim(nombre)) between 1 and 80),
  pais text not null check (char_length(trim(pais)) between 1 and 60),
  estado text not null check (char_length(trim(estado)) between 1 and 60),
  ciudad text not null check (char_length(trim(ciudad)) between 1 and 60),
  direccion text not null check (char_length(trim(direccion)) between 1 and 150),
  telefono text not null check (telefono ~ '^\+?[0-9 ()-]{7,20}$'),
  creado timestamptz not null default now()
);
alter table public.datos_creador enable row level security;
create policy mio on public.datos_creador for all to authenticated using (usuario = auth.uid()) with check (usuario = auth.uid());
-- Sin datos no se puede crear un canal
create policy pide_datos on public.canales as restrictive for insert to authenticated
  with check (exists (select 1 from public.datos_creador d where d.usuario = auth.uid()));
