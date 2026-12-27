-- ===== DURACIÓN: menos de 1 minuto es Short; máximo 3 horas =====
alter table public.videos add constraint videos_max_3_horas check (duracion <= 10800);
create function public.marcar_short() returns trigger language plpgsql set search_path = public as $$
begin
  new.es_short := new.duracion > 0 and new.duracion < 60;
  return new;
end $$;
create trigger videos_marcar_short before insert or update on public.videos
  for each row execute function public.marcar_short();
update public.videos set es_short = es_short;
