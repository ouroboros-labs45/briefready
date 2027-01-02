import { Geist, Geist_Mono } from "next/font/google";
import { cn } from "@/lib/utils";
import { Providers } from "./providers";
import { TopBar } from "./shell";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export const metadata = {
  title: "BriefReady — Quote-Locked Client Briefs & Scope Verification",
  description:
    "Paste a messy client request and get an editable, quote-verified brief, deliverables checklist, clash warnings, and ranked client questions.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={cn(geist.variable, geistMono.variable, "font-sans")}
    >
      <body className="min-h-screen bg-background text-foreground selection:bg-blue-100 selection:text-blue-900">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <Providers>
          <TopBar />
          {children}
        </Providers>
      </body>
    </html>
  );
}
