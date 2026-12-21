import "@fontsource/cinzel/600.css";
import "./globals.css";
import s from "./loading.module.css";
import { Suspense } from "react";
import { site } from "./db";
export const metadata = {
  metadataBase: new URL(site),
};
export default function Layout({ children }: { children: React.ReactNode }) {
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
                  name: "Exile AI",
                  url: site + "/",
                  inLanguage: "en",
                  publisher: { "@id": site + "/#publisher" },
                },
                {
                  "@type": "Organization",
                  "@id": site + "/#publisher",
                  name: "Exile AI",
                  url: site + "/",
                  logo: site + "/images/logo.png",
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
      </body>
    </html>
  );
}
