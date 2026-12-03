update public.agenda_editorial
set etiqueta = 'Entrada por confirmar', fuente = 'https://portal.mintur.gob.ve/participa'
where titulo = 'FITVEN 2026' and desde = date '2026-12-04' and etiqueta = 'Gratis';
