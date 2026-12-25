import { notFound, redirect } from "next/navigation";
import { Site } from "../../../Site";
import { metadataFor } from "../../../../seo/tdk";
import { publicLists } from "../../../catalog-routing";
import { catalogPageSize } from "../../../catalog-links";
import { db } from "../../../db";

type Input = { params: Promise<{ kind: string; part: string }> };
const count = () =>
  Math.max(1, Math.ceil(db().list("modifiers").length / catalogPageSize));
export function generateStaticParams() {
  return [
    ...publicLists
      .filter((k) => k !== "modifiers")
      .map((kind) => ({ kind, part: "1" })),
    ...Array.from({ length: count() }, (_, i) => ({
      kind: "modifiers",
      part: String(i + 1),
    })),
    { kind: "modifiers", part: "filters" },
  ];
}
export async function generateMetadata({ params }: Input) {
  const { kind, part } = await params;
  return metadataFor(
    "/database/" + kind,
    Number(part) || 1,
    part !== "filters",
  );
}
export default async function Catalog({ params }: Input) {
  const { kind, part } = await params;
  if (!publicLists.includes(kind) || (kind !== "modifiers" && part !== "1"))
    notFound();
  if (part !== "filters" && Number(part) > count())
    redirect("/database/modifiers?page=" + count());
  const p: Record<string, string> = {};
  if (part === "filters") p.filtered = "1";
  else if (part !== "1") p.page = part;
  return <Site publicOnly path={["database", kind]} p={p} />;
}
