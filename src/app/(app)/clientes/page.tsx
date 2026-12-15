import { PartyPage } from "@/shared/ui/party-page";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <PartyPage kind="customer" searchParams={await searchParams} />;
}
