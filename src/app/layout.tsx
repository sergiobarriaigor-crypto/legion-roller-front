import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SessionProvider } from "@/context/SessionContext";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Misma clave que lib/tema.ts.
const SCRIPT_TEMA =
  'try{if(localStorage.getItem("legion-roller:tema")==="claro")document.documentElement.dataset.tema="claro"}catch(e){}';

export const metadata: Metadata = {
  title: "Legión Roller",
  description: "App de comunidad para el grupo de patinaje Legión Roller",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      // El script de abajo agrega data-tema antes de que React tome la página.
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-full flex flex-col bg-page-bg text-text-primary">
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
