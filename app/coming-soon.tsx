import Link from "next/link";

export function ComingSoon({ title }: { title: string }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-4 px-5 text-center lg:max-w-3xl">
      <h1 className="text-2xl font-bold lg:text-4xl">{title}</h1>
      <p className="text-muted">준비 중이에요.</p>
      <Link href="/" className="text-sm underline underline-offset-4">
        처음으로
      </Link>
    </main>
  );
}
