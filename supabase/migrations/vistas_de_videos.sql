-- ===== REPRODUCCIONES: una por persona, por video y por día =====
alter table public.videos add column vistas bigint not null default 0;
create table public.video_vistas (
  video uuid not null references public.videos(id) on delete cascade,
  persona text not null,
  dia date not null default current_date,
  primary key (video, persona, dia)
);
alter table public.video_vistas enable row level security;
create function public.contar_video(v uuid, p text) returns void language plpgsql set search_path = public as $$
begin
  insert into video_vistas (video, persona) select id, p from videos where id = v and estado = 'publicado' on conflict do nothing;
  if found then update videos set vistas = vistas + 1 where id = v; end if;
end $$;
revoke all on function public.contar_video(uuid, text) from public, anon, authenticated;
grant execute on function public.contar_video(uuid, text) to service_role;
