import { IBM_Plex_Mono } from "next/font/google";
import localFont from "next/font/local";
import SmoothScroll from "@/components/SmoothScroll";
import ThemeInit from "@/components/ThemeInit";
import "./globals.css";
import "./theme.css";

const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});
const bagke = localFont({
  src: "../../public/fonts/BagkeMere-Regular.otf",
  variable: "--font-bagke",
  display: "swap",
});

export const metadata = {
  title: "HZ — UI/UX Enthusiast",
  description: "Hizkia Dustin. UI/UX enthusiast. Learn from everywhere.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" data-theme="dark" suppressHydrationWarning className={`${mono.variable} ${bagke.variable}`}>
      <head>
        <ThemeInit />
      </head>
      <body>
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
