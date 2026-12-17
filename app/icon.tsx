import { ImageResponse } from "next/og";

/** 파비콘: 노란 키캡에 'ㅋ'. 글꼴 없이 막대로 그려 어디서나 같게 보인다 */
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

const ink = "#3f3428";
const bar = { position: "absolute", background: ink, borderRadius: 3 } as const;

export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", padding: 3 }}>
        <div
          style={{
            position: "relative",
            display: "flex",
            width: 58,
            height: 52,
            borderRadius: 12,
            border: "3px solid #9a6a2c",
            background: "#e8b86d",
            boxShadow: "0 5px 0 #c9944a, 0 5px 0 3px #9a6a2c",
          }}
        >
          {/* ㅋ: 위 가로획 · 오른쪽 세로획 · 가운데 짧은 가로획 */}
          <div style={{ ...bar, left: 12, top: 9, width: 30, height: 6 }} />
          <div style={{ ...bar, left: 36, top: 9, width: 6, height: 31 }} />
          <div style={{ ...bar, left: 14, top: 22, width: 26, height: 6 }} />
        </div>
      </div>
    ),
    size,
  );
}
