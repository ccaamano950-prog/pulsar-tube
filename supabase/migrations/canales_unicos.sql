-- ===== UN CANAL POR PERSONA Y SIN NOMBRES REPETIDOS =====
create unique index canales_un_dueno on public.canales (dueno);
create unique index canales_nombre_unico on public.canales (lower(nombre));
