import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "IUDEX Academia — Oposiciones a la Administración de Justicia",
    template: "%s | IUDEX Academia",
  },
  description:
    "Aula virtual privada y método 100% online para preparar Auxilio Judicial y Tramitación Procesal con más de 30 años de experiencia jurídica.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
