-- Reversão segura da migration 000008 (remove apenas objetos do schema presentation, preservando public.* e roles de cluster).
DROP SCHEMA IF EXISTS presentation CASCADE;
