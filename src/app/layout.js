import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { SITE_URL } from "@/lib/site";

// Inter for all UI text, JetBrains Mono for code, hashes, and test
// names only (DESIGN.md 2.2). Metric numbers use Inter with
// tabular-nums, never the mono face.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetBrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const DESCRIPTION =
  "Run an agent, grade it, rewrite its playbook from the failures, and prove the next run is better. Every pass rate ships with its Wilson interval.";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Loop Lab, the honest eval loop",
    template: "%s · Loop Lab",
  },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "Loop Lab",
    title: "Loop Lab, the honest eval loop",
    description: DESCRIPTION,
    url: "/",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Loop Lab. The honest eval loop. Beat noise, or say so.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Loop Lab, the honest eval loop",
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }) {
  return (
    // Dark-only in v1 (DESIGN.md decision 1).
    <html
      lang="en"
      className={`dark ${inter.variable} ${jetBrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TooltipProvider>
          {children}
          {/* Dark-only: no ThemeProvider, so force the dark toast theme. */}
          <Toaster theme="dark" />
        </TooltipProvider>
      </body>
    </html>
  );
}
