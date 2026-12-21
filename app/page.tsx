import { metadataFor } from "../seo/tdk";
import { connection } from "next/server";
import { Site } from "./Site";
export const instant = false;
export const metadata = metadataFor("/");
export default async function Home() {
  await connection();
  return <Site />;
}
