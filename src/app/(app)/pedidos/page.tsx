import { redirect } from "next/navigation";

// Sección oculta por ahora: los datos de pedidos siguen guardados en la base y se pueden volver a mostrar cuando haga falta.
export default function PedidosPage() {
  redirect("/compras");
}
