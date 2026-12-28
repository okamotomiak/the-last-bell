import type { Metadata } from 'next';
import { Alegreya_Sans, Grenze } from 'next/font/google';
import './globals.css';
import './long.css';
import './heraldry.css';
import './condition.css';
import './polish.css';
import './camera.css';
import './campaign.css';
import './hud.css';
import './touch.css';
import './debrief.css';

const ui = Alegreya_Sans({ variable: '--font-ui', subsets: ['latin'], weight: ['400', '500', '700'] });
const display = Grenze({ variable: '--font-display', subsets: ['latin'], weight: ['500', '600'] });

export const metadata: Metadata = {
  title: 'The Last Bell',
  description: 'Build a castle one log and stone at a time, then find out what breaks first.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${display.variable}`}>
      {/* Browser extensions can add body attributes before React starts. Keep checks on descendants. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
