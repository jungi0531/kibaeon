import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Gaegu, Nanum_Gothic_Coding, Noto_Sans_KR } from "next/font/google";
import { NicknameGuard } from "@/components/nickname-guard";
import { KeycapSound } from "@/components/paper/keycap-sound";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { ThemeSync } from "@/components/settings/theme-sync";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site/site";
import { DARK_SCHEME_QUERY, THEME_BOOT_SCRIPT, THEME_COLORS } from "@/lib/theme";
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
  // 시스템 테마용. 설정 창에서 직접 고르면 ThemeSync 가 조건 없는 theme-color 메타를 앞에 끼워 덮는다(lib/theme.ts)
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: DARK_SCHEME_QUERY, color: THEME_COLORS.dark },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // data-theme 은 부트 스크립트가 하이드레이션 전에 다는 값이라 서버 HTML 과 다를 수 있다(<html> 속성만 경고 끔)
    <html lang="ko" className={`${hand.variable} ${body.variable} ${code.variable}`} suppressHydrationWarning>
      <head>
        {/* 첫 페인트 전에 저장된 화면 테마를 단다(깜빡임 방지). next/script 의 beforeInteractive 는 App Router 에서 늦게 돌아 쓰지 않는다 */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col font-hand text-base font-bold break-keep antialiased">
        <ThemeSync />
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
