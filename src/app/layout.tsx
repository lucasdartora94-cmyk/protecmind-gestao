import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Protecmind Gestão", template: "%s · Protecmind Gestão" },
  description: "Gestão de consultorias, mentorias e financeiro da Protecmind Group",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
