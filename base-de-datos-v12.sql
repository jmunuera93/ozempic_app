-- Versión 12: enlace a la elaboración de cada receta. Se puede ejecutar más de una vez sin perder datos.
alter table public.meals add column if not exists enlace text;

notify pgrst, 'reload schema';
