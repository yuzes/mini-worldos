import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Walk-In Worlds",
  description: "AI text adventures where you can do anything.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {/* On every page; mt-auto keeps it at the bottom of short pages. */}
        <footer className="mt-auto py-6 text-center text-sm text-zinc-500">
          Made by{" "}
          <a
            href="https://nathan.is-creat.ing/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-zinc-800 dark:hover:text-zinc-200"
          >
            Yuze (Nathan) Su
          </a>
        </footer>
      </body>
    </html>
  );
}
