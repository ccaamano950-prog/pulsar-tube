-- ===== REVISIÓN DE VIDEOS =====
alter table public.videos
  add column estado text not null default 'revision' check (estado in ('revision','publicado')),
  add column motivo text;

-- ===== PERMISOS: solo la función del servidor puede escribir videos =====
drop policy mio on public.videos;
drop policy ver on public.videos;
create policy ver_publicados on public.videos for select using (estado = 'publicado');
