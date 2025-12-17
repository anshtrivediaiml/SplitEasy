import type { Metadata } from "next";
import { Inter, Roboto_Mono } from "next/font/google";
import "./globals.css";
import { VisualEditsMessenger } from "orchids-visual-edits";
import { ThemeProvider } from "@/components/theme-provider";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

const robotoMono = Roboto_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SplitEasy - Payment Splitter",
  description: "Easily split expenses with friends and calculate who owes whom. Real-time sync, multi-currency support, and smart settlement calculations.",
  keywords: ["expense splitter", "bill splitter", "payment calculator", "split expenses", "group expenses", "money splitting", "settle debts"],
  authors: [{ name: "SplitEasy" }],
  creator: "SplitEasy",
  publisher: "SplitEasy",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/payment-splitter",
    title: "SplitEasy - Payment Splitter",
    description: "Split expenses effortlessly with friends. Real-time sync, multi-currency support, and smart settlement calculations.",
    siteName: "SplitEasy",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "SplitEasy - Payment Splitter",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SplitEasy - Payment Splitter",
    description: "Split expenses effortlessly with friends. Real-time sync, multi-currency support.",
    images: ["/og-image.png"],
    creator: "@spliteasy",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-icon.png",
  },
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${robotoMono.variable} antialiased`}
      >
        <ThemeProvider defaultTheme="system" storageKey="spliteasy-theme">
          {children}
        </ThemeProvider>
        <VisualEditsMessenger />
      </body>
    </html>
  );
}