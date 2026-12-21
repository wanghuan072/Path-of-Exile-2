import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-500.css";
import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/latin-700.css";
import "./globals.css";
import s from "./loading.module.css";
import { Suspense } from "react";
import { site } from "./db";
import { FloatingChat } from "./Chat";
import { getAIConfig } from "./ai-config";
import active from "../data/active.json";
export const metadata = {
  metadataBase: new URL(site),
};
export default function Layout({ children }: { children: React.ReactNode }) {
  const { chatEnabled, visionEnabled } = getAIConfig();
  return (
    <html lang="en">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "WebSite",
                  "@id": site + "/#website",
                  name: "Path of Exile 2",
                  url: site + "/",
                  inLanguage: "en",
                  publisher: { "@id": site + "/#publisher" },
                },
                {
                  "@type": "Person",
                  "@id": site + "/#publisher",
                  url: site + "/",
                },
              ],
            }),
          }}
        />
        <Suspense
          fallback={
            <main className={s.screen}>
              <div role="status" className={s.status}>
                <div className={s.sigil} aria-hidden="true">
                  <span />
                </div>
                <strong>Path of Exile 2</strong>
                <div className={s.rule} aria-hidden="true">
                  ◆
                </div>
                <span>Loading Wraeclast…</span>
              </div>
            </main>
          }
        >
          {children}
        </Suspense>
        <Suspense fallback={null}>
          <FloatingChat
            settings={{
              snapshot: active.id,
              ai: chatEnabled,
              vision: visionEnabled,
            }}
          />
        </Suspense>
      </body>
    </html>
  );
}
