# Migraciones de la base de datos

Estos archivos son copia exacta (verificada con hash) de las 10 migraciones ya aplicadas en el proyecto
Supabase "Sistema Alpa". Se aplican en orden por el prefijo de fecha. No se editan: un cambio nuevo es una migracion nueva.

Los datos importados de Contagram (proveedores, productos, clientes) no estan aca: se cargaron por lotes
trazables y quedan registrados en las tablas `import_batches`, `import_files`, `import_rows` y `external_refs`.
