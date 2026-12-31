import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/AppShell";
import { ToastProvider } from "@/components/ToastProvider";
import { LocaleProvider } from "@/components/LocaleProvider";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import DorNewYearGreeting from "@/components/DorNewYearGreeting";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AutoPulse — Контроль обслуживания автомобиля",
  description: "Цифровой бортовой журнал вашего автомобиля",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "AutoPulse",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ru"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#0a0a0c] text-neutral-100 flex flex-col">
        <LocaleProvider>
        <ToastProvider>
          <ServiceWorkerRegister />
          <DorNewYearGreeting />
          <AppShell>{children}</AppShell>
        </ToastProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
