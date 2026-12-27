-- ===== PAGOS CON TARJETA =====
alter table public.campanas add column pagado timestamptz, add column pago_id text;
