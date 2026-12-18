import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Pajakia — Coretax Co-Pilot untuk Konsultan Pajak",
  description:
    "Generator XML, validator pra-upload, dan error decoder Coretax untuk konsultan pajak Indonesia.",
  icons: {
    icon: "/favicon.svg",
  },
  openGraph: {
    title: "Pajakia — Coretax Co-Pilot untuk Konsultan Pajak",
    description: "Generator XML, validator pra-upload, dan error decoder Coretax untuk konsultan pajak Indonesia.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className={`${jakarta.className} antialiased`}>{children}</body>
    </html>
  );
}
