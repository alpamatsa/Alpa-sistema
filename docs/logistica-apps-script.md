# Conexión del Apps Script con el sistema

El Apps Script sigue siendo el planificador de viajes. Se conecta al sistema por dos funciones seguras de la base:

- `logi_api_plans`: devuelve las planificaciones y sus pedidos ya calculados (cliente, dirección, kg, largo máximo y renglones).
- `logi_api_push_trip`: recibe un viaje (planificado, enviado o completado) con sus paradas y el envío cobrado.

## Configuración (una sola vez)

1. En el sistema: Logística → Conexión con el Apps Script → Generar código. Copiá el código (se muestra una sola vez).
2. En el Apps Script: Configuración del proyecto → Propiedades del script, agregá:
   - `ALPA_URL` = `https://xqsuanftgcldvrticyrt.supabase.co`
   - `ALPA_KEY` = la clave pública (publishable) de Supabase: Project Settings → API Keys.
   - `ALPA_TOKEN` = el código generado en el paso 1.
3. Pegá el código de abajo en un archivo nuevo (por ejemplo `AlpaSistema.gs`).

## Código

```javascript
function alpaLlamar_(funcion, cuerpo) {
  const p = PropertiesService.getScriptProperties();
  const r = UrlFetchApp.fetch(p.getProperty('ALPA_URL') + '/rest/v1/rpc/' + funcion, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: p.getProperty('ALPA_KEY'), Authorization: 'Bearer ' + p.getProperty('ALPA_KEY') },
    payload: JSON.stringify(Object.assign({ p_token: p.getProperty('ALPA_TOKEN') }, cuerpo || {}))
  });
  const txt = r.getContentText();
  if (r.getResponseCode() >= 300) throw new Error('Sistema ALPA: ' + txt);
  return JSON.parse(txt);
}

/** Planificaciones abiertas (en carga, confirmadas o planificadas). */
function alpaPlanificaciones() { return alpaLlamar_('logi_api_plans', {}); }

/** Una planificación con sus pedidos y renglones. */
function alpaPlanificacion(numero) { return alpaLlamar_('logi_api_plans', { p_plan_number: Number(numero) }); }

/**
 * Manda un viaje al sistema (crea o actualiza por id).
 * viaje: { id, fecha 'yyyy-MM-dd', estado: APROBADO|ENVIADO|COMPLETADO|CANCELADO, id_fletero, fletero, id_origen,
 *          peso_total_kg, costo_estimado, costo_final, km_estimados, horas_estimadas, horas_reales, observaciones,
 *          planificacion_numero, paradas: [{ orden, pedido_numero, cliente, direccion, remito, envio_cobrado, observaciones }] }
 */
function alpaEnviarViaje(viaje) { return alpaLlamar_('logi_api_push_trip', { p_trip: viaje }); }
```

`pedido_numero` es el número de pedido que devuelve `alpaPlanificacion` (campo `numero`). Si el viaje no viene de una planificación del sistema, se puede omitir.

## Seguridad

- El código no da acceso a ninguna otra tabla: solo permite leer planificaciones y cargar viajes.
- Si se filtra, se da de baja desde la misma pantalla y se genera otro.
- No compartas el código por chat ni por mail.
