import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Projectra — Personal Developer Operating System",
  description: "Your work, connected. Your progress, remembered. Your achievements, evidenced.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-navy-900 text-slate-200 antialiased">{children}</body>
    </html>
  );
}
