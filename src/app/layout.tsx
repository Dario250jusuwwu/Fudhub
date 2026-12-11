import type { Metadata, Viewport } from "next";
import { Archivo_Black, Inter } from "next/font/google";
import "./globals.css";
import { SwRegister } from "@/components/SwRegister";

const display = Archivo_Black({ weight: "400", subsets: ["latin"], variable: "--font-display", display: "swap" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: { default: "FUD HUB — Pedidos rápidos. Comida deliciosa. Entrega fácil.", template: "%s · FUD HUB" },
  description: "Hambúrgueres e batatas fritas em Moçambique. Encomende online ou pelo WhatsApp, para entrega ou levantamento.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/icon.svg", apple: "/brand/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "FUD HUB", statusBarStyle: "black-translucent" },
  openGraph: { images: ["/products/hero.webp"], locale: "pt_MZ", siteName: "FUD HUB" },
};
export const viewport: Viewport = { themeColor: "#e3121b", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt" className={`${display.variable} ${sans.variable}`}>
      <body>
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
