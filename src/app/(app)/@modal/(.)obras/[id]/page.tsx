import { Modal } from "@/shared/ui/modal";
import { ObraDetail } from "../../../obras/obra-detail";

export default async function ObraModal({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  return <Modal><ObraDetail id={id} err={err} /></Modal>;
}
