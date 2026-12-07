import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ReachForge — Cold strategy. Burning ambition.",
  description:
    "Discover Indian startup founders, find meaningful connections and turn thoughtful outreach into real opportunities.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
