-- ===== PAÍS Y CIUDAD PRIVADOS: la tabla solo la lee la función del servidor =====
revoke select on public.videos from anon, authenticated;
