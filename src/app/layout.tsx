import "./globals.css";
import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/toast";

export const metadata: Metadata = {
  title: { default: "Algeria Product Finder AI", template: "%s · Algeria Product Finder AI" },
  description: "Research, score and test products to import from China and sell in Algeria.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
