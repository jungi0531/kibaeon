/**
 * 방 안 이름 한 가지 모양: "철수 (나)" — 이름 뒤 한 칸 띄우고 작은 흐린 "(나)".
 * 띄어쓰기는 실제 글자(공백)라 복사·화면 읽기에서도 "철수 (나)" 로 같다.
 * 긴 이름은 말줄임, "(나)" 는 언제나 보인다.
 */
export function PlayerName({ name, isMe, className = "" }: { name: string; isMe: boolean; className?: string }) {
  return (
    <span className={`flex min-w-0 max-w-full items-baseline ${className}`}>
      <span className="truncate">{name}</span>
      {isMe && <span className="shrink-0 text-[0.8em] font-normal whitespace-pre text-muted">{" (나)"}</span>}
    </span>
  );
}
