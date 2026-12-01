import { describe, it, expect } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("menggabungkan class Tailwind dan resolving konflik", () => {
    expect(cn("px-2", "px-4")).toBe("px-4");
    expect(cn("text-sm", "font-bold")).toBe("text-sm font-bold");
  });

  it("menerima nilai falsy tanpa menambah class kosong", () => {
    expect(cn("p-2", false, undefined, null)).toBe("p-2");
  });
});
