import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Executive Boardroom",
  description:
    "Founder-mode AI C-Suite command center with human-in-the-loop governance and Composio integrations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#07090e] text-zinc-100 font-sans selection:bg-indigo-500/30 selection:text-indigo-200">
        {children}
      </body>
    </html>
  );
}
