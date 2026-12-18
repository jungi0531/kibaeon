import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Gaegu, Nanum_Gothic_Coding, Noto_Sans_KR } from "next/font/google";
import { NicknameGuard } from "@/components/nickname-guard";
import { KeycapSound } from "@/components/paper/keycap-sound";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site/site";
import "./globals.css";

/*
 * 한글 웹폰트는 unicode-range 로 잘게 나뉘어 있어 미리 불러오기(preload)를 끈다.
 * next/font 가 대체 글꼴 크기를 맞춰 주므로 레이아웃이 밀리지 않는다.
 */
const hand = Gaegu({ weight: ["400", "700"], subsets: ["latin"], preload: false, display: "swap", variable: "--font-hand-kr" });
const body = Noto_Sans_KR({ subsets: ["latin"], preload: false, display: "swap", variable: "--font-body" });
const code = Nanum_Gothic_Coding({ weight: ["400", "700"], subsets: ["latin"], preload: false, display: "swap", variable: "--font-code" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: SITE_NAME,
    url: SITE_URL,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f1e6" },
    { media: "(prefers-color-scheme: dark)", color: "#2a251f" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className={`${hand.variable} ${body.variable} ${code.variable}`}>
      <body className="flex min-h-dvh flex-col font-hand text-base font-bold break-keep antialiased">
        <NicknameGuard />
        <KeycapSound />
        <SiteHeader />
        {children}
        <SiteFooter />
        <Analytics />
      </body>
    </html>
  );
}
