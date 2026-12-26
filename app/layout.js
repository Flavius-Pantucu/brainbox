import { Barlow_Semi_Condensed, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import { Analytics, AnalyticsSwitch } from "../components/board/analytics";
import { Rail } from "../components/board/rail";
import { Sidebar } from "../components/board/sidebar";

// IBM Plex Sans carries the reading: engineered, flat-cut terminals, crisp at
// small sizes and precise for figures.
const text = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-text",
  display: "swap",
});

// Barlow Semi Condensed is the voice: squared shoulders, straight strokes,
// compact enough for headings without shouting.
const display = Barlow_Semi_Condensed({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-display",
  display: "swap",
});

export const metadata = {
  title: "BrainBox — the club board",
  description:
    "Chess, sudoku and tic-tac-toe on one board that keeps your run and your bests.",
};

export const viewport = {
  themeColor: "#0c1725",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${text.variable} ${display.variable}`}>
      <body>
        <div className="board">
          <Rail />
          <div className="board__body">
            <Sidebar />
            <main className="board__main">{children}</main>
          </div>
          <footer className="foot">
            <div className="foot__inner">
              <span>BrainBox — logic games, one board</span>
              <span className="foot__links">
                <AnalyticsSwitch />
                <Link href="/privacy" className="foot__link">
                  Privacy
                </Link>
              </span>
            </div>
          </footer>
        </div>
        <Analytics />
      </body>
    </html>
  );
}
