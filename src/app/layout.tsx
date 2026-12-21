import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import { OfflineBanner } from "@/components/layout/offline-banner";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });

export const metadata: Metadata = {
  title: {
    default: "RasoiGo — Your home. Your kitchen. Your cook.",
    template: "%s | RasoiGo",
  },
  description:
    "Find a cook for your home in Pune. RasoiGo connects households with professional home cooks for everyday meals and special occasions.",
  applicationName: "RasoiGo",
  keywords: [
    "home cook Pune",
    "cook booking",
    "home cooking service",
    "RasoiGo",
  ],
  openGraph: {
    title: "RasoiGo — Your home. Your kitchen. Your cook.",
    description: "A professional cook, right in your own kitchen.",
    type: "website",
    locale: "en_IN",
  },
};

export const viewport: Viewport = {
  themeColor: "#fbf7f0",
  width: "device-width",
  initialScale: 1,
  userScalable: true,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className="bg-background">
      <body
        className={`${manrope.variable} ${fraunces.variable} font-sans antialiased`}
      >
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
