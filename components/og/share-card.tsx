import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { SITE_HOST, SITE_NAME, SITE_TAGLINE } from "@/lib/site/site";

/** 공유 이미지(오픈 그래프·트위터) 한 장. 종이 + 손글씨 로고 + 빈티지 키캡. 그라데이션 없음 */

export const SHARE_SIZE = { width: 1200, height: 630 };

const ink = "#3f3428";
const muted = "#84725d";
const paper = "#f7f1e6";
const key = { face: "#efe4cf", side: "#cdb68e", edge: "#8f7656" };
const primary = { face: "#e8b86d", side: "#c9944a", edge: "#9a6a2c" };

// Noto Sans KR 낱자모 ㅐ 는 이 렌더러에서 H 처럼 깨져 보여서, 제대로 그려지는 소리마디 글자를 쓴다
const SMALL_KEYS = ["키", "배", "온"];

/** 손글씨 제목 '키배온' 그림 크기(assets/og/title-kibaeon.png, 원본 565×189) */
const TITLE_IMG = { width: 540, height: 181 };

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
        fontFamily: "Noto Sans KR",
        fontSize: size * 0.5,
        lineHeight: 1,
      }}
    >
      {label}
    </div>
  );
}

/** 큰 'ㅋ' 키캡. ㅋ 는 막대 세 개로 그려 글꼴에 기대지 않는다(파비콘과 같은 모양) */
function BigKeycap({ size }: { size: number }) {
  const bar = { position: "absolute", background: ink, borderRadius: size * 0.025 } as const;
  return (
    <div
      style={{
        position: "relative",
        display: "flex",
        width: size,
        height: size * 0.92,
        marginBottom: size * 0.12,
        borderRadius: size * 0.18,
        border: `${size * 0.035}px solid ${primary.edge}`,
        background: primary.face,
        boxShadow: `0 ${size * 0.1}px 0 ${primary.side}, 0 ${size * 0.1}px 0 ${size * 0.035}px ${primary.edge}`,
      }}
    >
      <div style={{ ...bar, left: size * 0.22, top: size * 0.17, width: size * 0.5, height: size * 0.1 }} />
      <div style={{ ...bar, left: size * 0.62, top: size * 0.17, width: size * 0.1, height: size * 0.52 }} />
      <div style={{ ...bar, left: size * 0.25, top: size * 0.39, width: size * 0.44, height: size * 0.1 }} />
    </div>
  );
}

async function loadAsset(...segments: string[]): Promise<Buffer | null> {
  try {
    return await readFile(path.join(process.cwd(), "assets", ...segments));
  } catch {
    return null;
  }
}

export async function renderShareCard(): Promise<ImageResponse> {
  const [sans, title, grain] = await Promise.all([
    loadAsset("fonts", "NotoSansKR-Bold-og.ttf"),
    loadAsset("og", "title-kibaeon.png"),
    loadAsset("og", "paper-grain.png"),
  ]);
  const fonts = sans ? [{ name: "Noto Sans KR", data: sans, weight: 700 as const, style: "normal" as const }] : [];

  return new ImageResponse(
    (
      <div style={{ position: "relative", display: "flex", width: "100%", height: "100%", background: paper, color: ink, fontFamily: "Noto Sans KR" }}>
        {/* 사이트 배경과 같은 따뜻한 종이(#f7f1e6) + 아주 옅은 종이 결. 공책 줄·여백선은 쓰지 않는다 */}
        {grain ? (
          // eslint-disable-next-line @next/next/no-img-element -- next/og 는 <img> 만 그린다
          <img
            src={`data:image/png;base64,${grain.toString("base64")}`}
            alt=""
            width={SHARE_SIZE.width}
            height={SHARE_SIZE.height}
            style={{ position: "absolute", top: 0, left: 0 }}
          />
        ) : null}

        <div style={{ position: "relative", display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, padding: "0 0 0 120px" }}>
          {/*
            손글씨 제목은 Gaegu 로 미리 그린 PNG.
            satori 는 Gaegu 의 '온' 처럼 획이 겹친 글자를 깨뜨려 그려서 글꼴 대신 그림을 쓴다.
          */}
          {title ? (
            // eslint-disable-next-line @next/next/no-img-element -- next/og 는 <img> 만 그린다
            <img
              src={`data:image/png;base64,${title.toString("base64")}`}
              alt={SITE_NAME}
              width={TITLE_IMG.width}
              height={TITLE_IMG.height}
              style={{ marginLeft: -10 }}
            />
          ) : (
            <div style={{ display: "flex", fontSize: 170, fontWeight: 700, lineHeight: 1 }}>{SITE_NAME}</div>
          )}
          <div style={{ display: "flex", marginTop: 28, fontSize: 48, fontWeight: 700 }}>{SITE_TAGLINE}</div>
          <div style={{ display: "flex", gap: 14, marginTop: 44 }}>
            {SMALL_KEYS.map((label) => (
              <Key key={label} label={label} size={74} tone={key} />
            ))}
          </div>
        </div>

        <div style={{ position: "relative", display: "flex", alignItems: "center", paddingRight: 120 }}>
          <div style={{ display: "flex", transform: "rotate(-6deg)" }}>
            <BigKeycap size={260} />
          </div>
        </div>

        <div style={{ position: "absolute", left: 120, bottom: 34, display: "flex", fontSize: 30, fontWeight: 700, color: muted }}>{SITE_HOST}</div>
      </div>
    ),
    { ...SHARE_SIZE, fonts },
  );
}
