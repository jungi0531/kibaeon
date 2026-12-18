import type { CharView } from "@/lib/practice";

const stateClass: Record<CharView["state"], string> = {
  correct: "text-fg",
  wrong: "text-danger bg-danger/10 underline decoration-danger decoration-2 underline-offset-4",
  composing: "text-fg underline decoration-muted decoration-dotted decoration-2 underline-offset-4",
  pending: "text-muted",
};

export function SentenceView({ text, chars, extra }: { text: string; chars: CharView[]; extra: string }) {
  return (
    <p
      aria-label={text}
      className="font-sans text-plain-xl leading-relaxed font-medium tracking-wide break-keep whitespace-pre-wrap lg:text-3xl lg:leading-relaxed"
    >
      {chars.map((c, i) => (
        <span
          key={i}
          aria-hidden
          className={`${stateClass[c.state]} ${c.current ? "rounded-sm border-b-2 border-fg" : ""}`}
        >
          {c.char}
        </span>
      ))}
      {extra && (
        <span aria-hidden className="text-danger bg-danger/10 line-through">
          {extra}
        </span>
      )}
    </p>
  );
}
