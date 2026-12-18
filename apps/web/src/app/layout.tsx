import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MercadoCampus",
  description: "Mercado universitario de la UNMSM en preparación.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
