-- MercadoCampus: datos iniciales del entorno local.
--
-- Este archivo se ejecuta después de las migraciones.
-- Utilizar únicamente datos ficticios.
-- No incorporar datos personales ni credenciales reales.
--
insert into registration_private.legal_documents (kind, version, body, is_current) values
    ('terms', 'local-test-v1', 'Documento provisional. Solo para pruebas locales con datos ficticios. No autoriza participación real.', true),
    ('privacy', 'local-test-v1', 'Documento provisional. Usa datos ficticios y no compartas información personal en las pruebas.', true)
on conflict (kind, version) do nothing;
