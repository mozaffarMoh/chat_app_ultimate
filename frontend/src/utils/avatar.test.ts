import { describe, expect, it } from "vitest";
import { avatarColor, initials } from "./avatar";
import { dataUrlByteSize } from "./image";

describe("avatar helpers", () => {
  it("builds initials", () => {
    expect(initials("Feras")).toBe("F");
    expect(initials("  mozaffar  mohammad ")).toBe("MM");
    expect(initials("a b c")).toBe("AC");
    expect(initials("")).toBe("?");
  });

  it("picks a stable color", () => {
    expect(avatarColor("alice")).toBe(avatarColor("alice"));
    expect(avatarColor("alice")).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("computes data URL byte size", () => {
    expect(dataUrlByteSize("data:text/plain;base64," + btoa("hello"))).toBe(5);
    expect(dataUrlByteSize("data:text/plain;base64," + btoa("hell"))).toBe(4);
  });
});
