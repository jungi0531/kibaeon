import Link from "next/link";

const entries = [
  { href: "/practice", title: "혼자 연습", description: "문장을 따라 치며 타수와 정확도를 확인해요." },
  { href: "/duel", title: "친구와 대결", description: "초대 링크로 친구를 불러 1:1로 겨뤄요." },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-10 px-5 py-12 lg:max-w-3xl lg:px-8">
      <header className="flex flex-col gap-2 text-center lg:gap-3">
        <h1 className="text-4xl font-bold tracking-tight lg:text-6xl">키배온</h1>
        <p className="text-base text-muted lg:text-lg">친구와 1:1 실시간 한글 타자 대결</p>
      </header>

      <nav className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
        {entries.map((entry) => (
          <Link
            key={entry.href}
            href={entry.href}
            className="flex flex-col gap-1 rounded-xl border border-border bg-surface px-5 py-4 transition-colors hover:border-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg lg:px-6 lg:py-6"
          >
            <span className="text-lg font-semibold lg:text-xl">{entry.title}</span>
            <span className="text-sm text-muted">{entry.description}</span>
          </Link>
        ))}
      </nav>
    </main>
  );
}
