import { ImageResponse } from "next/og";
import { loadGoogleFont } from "@/lib/site/og-font";
import { SITE_HOST, SITE_NAME, SITE_TAGLINE } from "@/lib/site/site";

/** 공유 이미지(오픈 그래프·트위터) 한 장. 종이 + 손글씨 로고 + 빈티지 키캡. 그라데이션 없음 */

export const SHARE_SIZE = { width: 1200, height: 630 };

const ink = "#3f3428";
const muted = "#84725d";
const paper = "#f7f1e6";
const rule = "#ece2cf";
const margin = "#e9c9a8";
const key = { face: "#efe4cf", side: "#cdb68e", edge: "#8f7656" };
const primary = { face: "#e8b86d", side: "#c9944a", edge: "#9a6a2c" };

const SMALL_KEYS = ["ㅂ", "ㅐ", "ㅇ", "ㅗ", "ㄴ"];

function Key({ label, size, tone }: { label: string; size: number; tone: typeof key }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        marginBottom: size * 0.12,
        borderRadius: size * 0.18,
        border: `${Math.max(3, size * 0.035)}px solid ${tone.edge}`,
        background: tone.face,
        boxShadow: `0 ${size * 0.1}px 0 ${tone.side}, 0 ${size * 0.1}px 0 ${Math.max(3, size * 0.035)}px ${tone.edge}`,
        color: ink,
        fontFamily: "Gaegu",
        fontSize: size * 1.15, // Gaegu 의 낱자모는 작게 그려져 크게 준다
        lineHeight: 1,
      }}
    >
      {label}
    </div>
  );
}

export async function renderShareCard(): Promise<ImageResponse> {
  const handText = `${SITE_NAME}ㅋ${SMALL_KEYS.join("")}`;
  const sansText = `${SITE_TAGLINE}${SITE_HOST}`;
  const [hand, sans] = await Promise.all([loadGoogleFont("Gaegu", 700, handText), loadGoogleFont("Noto Sans KR", 700, sansText)]);
  const fonts = [
    ...(hand ? [{ name: "Gaegu", data: hand, weight: 700 as const, style: "normal" as const }] : []),
    ...(sans ? [{ name: "Noto Sans KR", data: sans, weight: 700 as const, style: "normal" as const }] : []),
  ];

  const lines = Array.from({ length: Math.floor(SHARE_SIZE.height / 42) }, (_, i) => 40 + i * 42);

  return new ImageResponse(
    (
      <div style={{ position: "relative", display: "flex", width: "100%", height: "100%", background: paper, color: ink, fontFamily: "Noto Sans KR" }}>
        {/* 종이 결: 옅은 줄 + 여백선 (단색 도형만) */}
        {lines.map((top) => (
          <div key={top} style={{ position: "absolute", left: 0, right: 0, top, height: 2, background: rule }} />
        ))}
        <div style={{ position: "absolute", top: 0, bottom: 0, left: 96, width: 3, background: margin }} />

        <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: "0 0 0 150px" }}>
          <div style={{ display: "flex", fontFamily: "Gaegu", fontSize: 220, lineHeight: 1, letterSpacing: -6 }}>{SITE_NAME}</div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 48, fontWeight: 700 }}>{SITE_TAGLINE}</div>
          <div style={{ display: "flex", gap: 14, marginTop: 44 }}>
            {SMALL_KEYS.map((label) => (
              <Key key={label} label={label} size={74} tone={key} />
            ))}
          </div>
        </div>

        <div style={{ position: "relative", display: "flex", alignItems: "center", paddingRight: 120 }}>
          <div style={{ display: "flex", transform: "rotate(-6deg)" }}>
            <Key label="ㅋ" size={260} tone={primary} />
          </div>
        </div>

        <div style={{ position: "absolute", left: 150, bottom: 34, display: "flex", fontSize: 30, fontWeight: 700, color: muted }}>{SITE_HOST}</div>
      </div>
    ),
    { ...SHARE_SIZE, fonts },
  );
}
