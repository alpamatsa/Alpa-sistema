# Migración desde Contagram: fechas de corte

Contagram sigue recibiendo cargas mientras se arma el sistema nuevo. Cada archivo importado refleja Contagram **hasta su fecha de descarga**. Antes de empezar a usar el sistema (go-live) hay que traer lo cargado después.

| Archivo | Fecha de descarga (hora Buenos Aires) | Cargado en el sistema |
|---|---|---|
| Listado de proveedores | 05-11-2026 | 14-12-2026 |
| Productos.xlsx y Sistema_logistica.xlsx | 15-12-2026 09:44 | 15-12-2026 |
| Listado de clientes | 12-12-2026 18:17 | 15-12-2026 |
| Listado de compras | 14-12-2026 13:42 | 15-12-2026 |
| Planilla Kocmat | 15-12-2026 (carga 22:18) | 15-12-2026 |
| Listado de presupuestos | 16-12-2026 09:38 | 16-12-2026 |
| Informe de Ventas Resumen (por línea, 2021–2026) | 17-12-2026 17:40 | 17-12-2026 |

## Plan para el día del corte
1. Fijar el día de corte y no cargar más en Contagram desde ese momento.
2. Por cada módulo, descargar de Contagram con filtro de fecha **desde la fecha de descarga de la tabla hasta el día de corte**. Para clientes y proveedores (sin fecha de movimiento), descargar el listado completo y dejar que la importación detecte los nuevos.
3. Importar con el mismo mecanismo (`import_batches` / `import_rows` / `external_refs`). Es idempotente: conserva los Id de Contagram, no duplica lo ya cargado y reporta errores.
4. Revisar las advertencias (duplicados, totales inconsistentes, sin vincular) antes de dar por cerrado el corte.

Nota: los presupuestos creados en el sistema nuevo numeran desde 8023 (el último importado es el 8022), para no pisar los de Contagram.

Notas sobre la carga histórica de ventas (17-12-2026): cliente vinculado por nombre único (1 venta con nombre repetido quedó sin vincular); producto vinculado por nombre exacto porque el informe no trae código (unas 1.046 líneas de nombres viejos quedan sin producto y conservan la descripción). Las ventas 1063 y 1064 ya existían con importes distintos al informe nuevo y no se modificaron (pendiente de validación).
