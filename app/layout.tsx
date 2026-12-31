import localFont from "next/font/local";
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
  title: "BriefReady",
  description: "Turn a client message into a brief, checklist and questions.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={figtree.variable + " " + serif.variable}>
      <body>{children}</body>
    </html>
  );
}
