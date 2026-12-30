import "@fontsource/cinzel/latin-600.css";
import "./globals.css";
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
      <head>
        <script
          async
          src="https://www.googletagmanager.com/gtm.js?id=GTM-KZB97H95"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`,
          }}
        />
      </head>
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
        {children}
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
