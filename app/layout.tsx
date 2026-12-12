import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EZceipt — Multilingual Receipt & Expense Agent',
  description:
    'AI-powered multilingual, multi-currency receipt extraction with deterministic historical FX conversion, policy validation, and grounded spending Q&A.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
