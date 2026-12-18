import type { Metadata } from "next";
import { Fraunces, Manrope, Noto_Kufi_Arabic } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
});

const kufi = Noto_Kufi_Arabic({
  variable: "--font-kufi",
  subsets: ["arabic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mizan — Confidential payroll on T3",
  description:
    "Mizan is a confidential SME payroll and HR agent. The AI orchestrates payroll without ever seeing salaries, IBANs, Emirates IDs or visa dates.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${fraunces.variable} ${kufi.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
