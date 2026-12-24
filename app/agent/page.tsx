import { connection } from "next/server";
import { AppHeader } from "../Site";
import { Chat } from "../Chat";
import { config } from "../db";
import s from "../site.module.css";

export const instant = false;
export const metadata = {
  title: "Path of Exile 2 AI Assistant | Chat Workspace",
  robots: {index:false,follow:true},
  alternates: {canonical:"/agent"},
};

export default async function AgentPage() {
  await connection();
  return <div className={s.agentPage}>
    <AppHeader path="/agent" />
    <main>
      <Chat settings={config()} standalone />
    </main>
  </div>;
}
