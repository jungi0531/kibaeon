"use client";

/**
 * 시리즈 결과 카드: 미리보기(만든 PNG 그대로) + "오타 빼고 공유" + 공유하기·이미지 저장·링크 복사.
 * 카드는 이 브라우저 캔버스에서만 만든다. 오타·닉네임은 서버·URL 로 보내지 않고, 사용자가 공유할 때만 나간다.
 */
import { useEffect, useRef, useState } from "react";
import { StaticKeycapCharacter } from "@/components/character/keycap-character/static-character";
import { DownloadIcon, LinkIcon, ShareIcon } from "@/components/paper/icons";
import { Keycap } from "@/components/paper/keycap";
import { SketchPanel } from "@/components/paper/sketch-panel";
import { titleClass } from "@/components/ui";
import { CARD_SIZE, cardAlt, cardFileName, cardModelFromState, cardShareText, isAbortError, shareMethod } from "@/lib/duel/card";
import type { DuelState } from "@/lib/duel/machine";
import { SLIP_WAIT_MS, slipCards } from "@/lib/duel/view";
import { SITE_URL } from "@/lib/site/site";
import { renderCardPng } from "./render-card";

type Png = { key: string; blob: Blob; url: string };
type Status = { text: string; tone: "muted" | "danger" };

const STATUS_MS = 2500;

/** 잠깐 보였다가 사라지는 상태 문구 */
function useFlash(): [Status | null, (s: Status) => void] {
  const [status, setStatus] = useState<Status | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flash = (s: Status) => {
    window.clearTimeout(timer.current);
    setStatus(s);
    timer.current = window.setTimeout(() => setStatus(null), STATUS_MS);
  };
  return [status, flash];
}

export function ResultCard({ state }: { state: DuelState }) {
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWaitedOut(true), SLIP_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const [hideSlips, setHideSlips] = useState(false);
  const model = cardModelFromState(state, waitedOut, !hideSlips);
  const key = JSON.stringify(model);
  // 그리기 effect 는 내용(key)이 바뀔 때만 돈다. 최신 모델은 ref 로 읽는다
  const modelRef = useRef(model);
  useEffect(() => {
    modelRef.current = model;
  });
  const pending = slipCards(state, waitedOut).some((c) => c.status === "pending");

  const charactersRef = useRef<HTMLDivElement>(null);
  const [png, setPng] = useState<Png | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  // 카드 내용이 바뀌면(오타 빼기 등) 다시 그린다. 오래된 그리기 결과는 버린다
  useEffect(() => {
    if (pending) return;
    let alive = true;
    let made: string | null = null;
    const svgs = Array.from(charactersRef.current?.querySelectorAll("svg") ?? [], (el) => new XMLSerializer().serializeToString(el));
    renderCardPng(modelRef.current, svgs).then(
      (blob) => {
        if (!alive) return;
        made = URL.createObjectURL(blob);
        setPng({ key, blob, url: made });
      },
      () => {
        if (alive) setFailedKey(key);
      },
    );
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [key, pending]);

  const ready = png !== null && png.key === key;
  const failed = !ready && failedKey === key;
  const [status, flash] = useFlash();
  const fileName = cardFileName(model);
  const shareText = cardShareText(model);

  const download = (current: Png) => {
    const a = document.createElement("a");
    a.href = current.url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const onShare = async () => {
    if (!ready) return;
    const file = new File([png.blob], fileName, { type: "image/png" });
    const canShare = typeof navigator.share === "function";
    const canShareFiles = canShare && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
    const method = shareMethod({ canShare, canShareFiles });
    try {
      if (method === "files") await navigator.share({ files: [file], text: shareText, url: SITE_URL });
      else if (method === "text") await navigator.share({ text: shareText, url: SITE_URL });
      else {
        download(png);
        flash({ text: "공유 대신 이미지를 저장했어요", tone: "muted" });
      }
    } catch (e) {
      if (isAbortError(e)) return;
      download(png);
      flash({ text: "공유가 안 돼서 이미지를 저장했어요", tone: "muted" });
    }
  };

  const onSave = () => {
    if (!ready) return;
    download(png);
    flash({ text: "이미지를 저장했어요", tone: "muted" });
  };

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(SITE_URL);
      flash({ text: "복사했어요", tone: "muted" });
    } catch {
      flash({ text: "복사하지 못했어요", tone: "danger" });
    }
  };

  return (
    <section aria-labelledby="card-title" className="flex flex-col gap-3 lg:gap-4">
      <div className="flex flex-col gap-0.5">
        <h3 id="card-title" className={`${titleClass} text-2xl lg:text-4xl`}>
          결과 카드
        </h3>
        <p className="text-sm text-muted lg:text-base">이번 대결을 한 장으로 남겨요.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <div className="mx-auto w-full max-w-[400px] lg:mx-0">
          {ready ? (
            // 미리보기는 공유될 PNG 그 자체(blob: 주소라 next/image 최적화가 필요 없다)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={png.url}
              alt={cardAlt(model, true)}
              width={CARD_SIZE.width}
              height={CARD_SIZE.height}
              className="block h-auto w-full rounded-xl border-2 border-border"
            />
          ) : (
            <SketchPanel as="div" tone="dashed" className="flex aspect-[4/5] w-full items-center justify-center p-4" aria-busy={!failed}>
              <p className="text-center text-sm text-muted">{failed ? "카드를 그리지 못했어요. 링크 복사는 할 수 있어요." : "카드를 그리는 중…"}</p>
            </SketchPanel>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <label className="group flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border-2 border-dashed border-border bg-surface px-4 py-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg">
            {/* 진짜 체크박스(접근성)는 숨기고, 홈에 꽂힌 작은 키캡 스위치를 그린다. 켜면 키캡이 오른쪽으로 가고 홈이 칠해진다 */}
            <input
              type="checkbox"
              role="switch"
              checked={hideSlips}
              onChange={(e) => setHideSlips(e.target.checked)}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className="relative h-7 w-12 shrink-0 rounded-md border-2 border-fg bg-bg transition-colors group-has-[:checked]:bg-accent motion-reduce:transition-none"
            >
              <span className="absolute top-px left-px h-[18px] w-[18px] rounded-[4px] border-2 border-key-edge bg-key shadow-[0_2px_0_var(--color-key-side)] transition-transform group-has-[:checked]:translate-x-6 motion-reduce:transition-none" />
            </span>
            <span className="flex flex-col">
              <span className="font-semibold">오타 빼고 공유</span>
              <span className="text-xs text-muted">켜면 카드에서 오타 명장면을 지워요.</span>
            </span>
          </label>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            <Keycap onClick={onShare} disabled={!ready} className="gap-2">
              <ShareIcon />
              공유하기
            </Keycap>
            <Keycap onClick={onSave} disabled={!ready} className="gap-2">
              <DownloadIcon />
              이미지 저장
            </Keycap>
            <Keycap onClick={onCopy} className="gap-2">
              <LinkIcon />
              링크 복사
            </Keycap>
          </div>
          <p role="status" className={`min-h-5 text-sm ${status?.tone === "danger" ? "text-danger" : "text-muted"}`}>
            {status?.text ?? ""}
          </p>
        </div>
      </div>

      {/* 카드에 그릴 정지 캐릭터(나 먼저). 화면에는 안 보이고, SVG 를 이미지로 옮겨 그린다 */}
      <div ref={charactersRef} hidden aria-hidden>
        {model.players.slice(0, 2).map((p, i) => (
          <StaticKeycapCharacter key={i} state={p.pose} character={p.character} />
        ))}
      </div>
    </section>
  );
}
