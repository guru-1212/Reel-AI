import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "ReelStory AI", description: "Write a story and get a 3D animated reel, made on your phone." };
export const viewport: Viewport = {
  themeColor: "#0a0a0d", colorScheme: "dark", width: "device-width", initialScale: 1, viewportFit: "cover",
  // The on-screen keyboard shrinks the page instead of covering what is typed.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark h-dvh">
      <body className="h-dvh overflow-hidden bg-bg text-fg antialiased">{children}</body>
    </html>
  );
}
