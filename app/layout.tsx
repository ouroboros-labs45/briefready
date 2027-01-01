import localFont from "next/font/local";
import { TopBar } from "./shell";
import "./globals.css";

const figtree = localFont({
  src: "./fonts/figtree.woff2",
  weight: "300 900",
  variable: "--text",
});

const serif = localFont({
  src: "./fonts/young-serif.woff2",
  variable: "--serif",
});

export const metadata = {
  title: "BriefReady: Quote-Locked Client Briefs & Scope Verification",
  description:
    "Paste a messy client request and get an editable, quote-verified brief, deliverables checklist, clash warnings, and ranked client questions.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${figtree.variable} ${serif.variable}`}>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <TopBar />
        {children}
      </body>
    </html>
  );
}
