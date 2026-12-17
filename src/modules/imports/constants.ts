// Constantes de importaciones (fuera del archivo de acciones: un archivo "use server" solo puede exportar funciones async).
export const STATUSES = ["PEDIDO", "EN_PRODUCCION", "EN_TRANSITO", "EN_ADUANA", "EN_DEPOSITO", "CERRADO"] as const;
export const STATUS_LABEL: Record<string, string> = { PEDIDO: "Pedido", EN_PRODUCCION: "En producción", EN_TRANSITO: "En tránsito", EN_ADUANA: "En aduana", EN_DEPOSITO: "En depósito", CERRADO: "Cerrado", CANCELADO: "Cancelado" };
export const CONCEPTS: Record<string, string> = { FLETE_INTERNACIONAL: "Flete internacional", ADUANA: "Aranceles e impuestos de aduana", DESPACHANTE_PUERTO: "Despachante y gastos de puerto", FLETE_LOCAL: "Flete local hasta el depósito", OTRO: "Otros costos" };
