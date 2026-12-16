import { ObraDetail } from "../obra-detail";

export default async function ObraFicha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  return <ObraDetail id={id} err={err} />;
}
