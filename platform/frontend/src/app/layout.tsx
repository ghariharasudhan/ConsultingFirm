import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans, Poppins } from "next/font/google";
import { Providers } from "@/components/shared/providers";
import { THEME_BOOT_SCRIPT } from "@/lib/ui-theme";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Section headings on the public website only (components/site/blocks.tsx).
const poppins = Poppins({ subsets: ["latin"], weight: "400", variable: "--font-poppins", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Service Platform", template: "%s · Service Platform" },
  description: "Request and track professional services.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="crm" suppressHydrationWarning className={`${jakarta.variable} ${inter.variable} ${poppins.variable}`}>
      <head>
        {/* Applies the saved colour theme before first paint (see lib/ui-theme.ts) */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
