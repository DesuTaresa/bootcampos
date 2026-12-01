import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BootcampOS",
  description: "Full-Stack Coding Bootcamp Management & Learning Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
