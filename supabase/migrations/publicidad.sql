-- ===== PUBLICIDAD: solo la función del servidor lee y escribe =====
create table public.campanas (
  id uuid primary key,
  usuario uuid not null references auth.users(id) on delete cascade,
  empresa text not null,
  telefono text not null,
  enlace text not null,
  imagen text not null,
  alcance text not null check (alcance in ('mundo','pais','estado','ciudad')),
  pais text, estado_region text, ciudad text,
  dias int not null check (dias between 1 and 365),
  total bigint not null,
  servidas int not null default 0,
  estado text not null default 'pendiente' check (estado in ('pendiente','activa','rechazada')),
  inicio timestamptz, fin timestamptz,
  creado timestamptz not null default now()
);
create table public.anuncio_vistas (
  campana uuid not null references public.campanas(id) on delete cascade,
  persona text not null,
  dia date not null default current_date,
  primary key (campana, persona, dia)
);
alter table public.campanas enable row level security;
alter table public.anuncio_vistas enable row level security;
-- Cuenta una vista por persona y por día (solo informativo: la campaña dura sus días completos)
create function public.contar_vista(c uuid, p text) returns void language plpgsql set search_path = public as $$
begin
  perform 1 from campanas where id = c and estado = 'activa' and now() < fin for update;
  if not found then return; end if;
  insert into anuncio_vistas (campana, persona) values (c, p) on conflict do nothing;
  if found then update campanas set servidas = servidas + 1 where id = c; end if;
end $$;
revoke execute on function public.contar_vista(uuid, text) from public, anon, authenticated;
grant execute on function public.contar_vista(uuid, text) to service_role;
