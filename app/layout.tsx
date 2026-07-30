import type { Metadata } from "next";
import { Geist, Manrope } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://aloca3d.web.app",
  ),
  title: {
    default: "Aloca3D",
    template: "%s · Aloca3D",
  },
  description:
    "Controle financeiro em camadas para quem transforma ideias em impressão 3D.",
  openGraph: {
    title: "Aloca3D — Cada real no lugar certo",
    description:
      "Organize entradas, reservas e retiradas da sua produção 3D em caixas claros.",
    type: "website",
    locale: "pt_BR",
    images: [
      {
        url: "/og.png",
        width: 1536,
        height: 1024,
        alt: "Aloca3D — cada real da sua produção, no lugar certo.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Aloca3D — Cada real no lugar certo",
    description:
      "Controle financeiro em camadas para negócios de impressão 3D.",
    images: ["/og.png"],
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${manrope.variable}`}>
        {children}
      </body>
    </html>
  );
}
