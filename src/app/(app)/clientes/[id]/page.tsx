import { PartyEditor } from "@/shared/ui/party-editor";

export default async function ClienteFicha({ params }: { params: Promise<{ id: string }> }) {
  return <PartyEditor kind="customer" id={(await params).id} />;
}
