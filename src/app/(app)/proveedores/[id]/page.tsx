import { PartyEditor } from "@/shared/ui/party-editor";

export default async function ProveedorFicha({ params }: { params: Promise<{ id: string }> }) {
  return <PartyEditor kind="supplier" id={(await params).id} />;
}
