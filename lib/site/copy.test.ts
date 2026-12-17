import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
// 이 파일 자체에 옛 이름이 그대로 남지 않게 나눠 쓴다
const OLD_NAME = ["마이", "룸"].join("");

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

describe("'내 정보' 이름", () => {
  it("app/ · components/ 소스에 옛 이름이 없다", () => {
    const files = [...sourceFiles(join(ROOT, "app")), ...sourceFiles(join(ROOT, "components"))];
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((f) => readFileSync(f, "utf8").includes(OLD_NAME));
    expect(offenders).toEqual([]);
  });
});
