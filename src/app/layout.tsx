import type { Metadata } from "next";
import { Be_Vietnam_Pro, Lexend } from "next/font/google";
import { TitleSync } from "@/components/i18n/title-sync";
import { LANG_SCRIPT } from "@/lib/i18n/lang";
import { SITE_NAME, SITE_TAGLINE, siteUrl } from "@/lib/site";
import "./globals.css";

const body = Be_Vietnam_Pro({
  variable: "--font-body-face",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

const display = Lexend({
  variable: "--font-display-face",
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${SITE_NAME} · ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: "Triển lãm tranh vẽ của học sinh: tham quan theo tour, xem từng tác phẩm và quét mã QR.",
  // The preview picture itself is src/app/opengraph-image.jpg; a work's page sets its own.
  openGraph: { type: "website", siteName: SITE_NAME, locale: "vi_VN" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // LANG_SCRIPT may switch lang to "en" before React hydrates: that difference is expected.
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${body.variable} ${display.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANG_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <TitleSync />
        {/* The public site's header and footer are in src/app/(site)/layout.tsx; the admin area has its own frame. */}
        {children}
      </body>
    </html>
  );
}
