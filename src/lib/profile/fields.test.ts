import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AVATAR_ANIMALS,
  AVATAR_COLORS,
  avatarOf,
  bioSchema,
  defaultAvatar,
  displayNameSchema,
  findContactInfo,
  formatAvatar,
  parseAvatar,
} from "./fields";

describe("findContactInfo", () => {
  it("lets ordinary names and bios through, numbers included", () => {
    for (const text of ["Mèo Vẽ", "Em thích vẽ mèo bằng chì màu", "Lớp vẽ 2026", "Bé Na 12 tuổi", "Thích Genshin Impact 3.5"]) {
      expect(findContactInfo(text)).toBeNull();
    }
  });

  it("refuses phone numbers, however they are split", () => {
    for (const text of ["0912345678", "gọi 0912 345 678", "0912.345.678", "+84 912-345-678"]) {
      expect(findContactInfo(text)).toBe("Không ghi số điện thoại.");
    }
  });

  it("refuses emails and links", () => {
    expect(findContactInfo("be.na@gmail.com")).toBe("Không ghi địa chỉ email.");
    for (const text of ["https://x.y/z", "www.example", "fb.com/bena", "xem tiktok.com nha", "kenh.vn"]) {
      expect(findContactInfo(text)).toBe("Không ghi đường link.");
    }
  });
});

describe("displayNameSchema and bioSchema", () => {
  it("tidy spaces and accents, then check length", () => {
    expect(displayNameSchema.parse("  Mèo   Vẽ ")).toBe("Mèo Vẽ");
    expect(displayNameSchema.parse("Mèo")).toBe("Mèo");
    expect(displayNameSchema.safeParse("A").success).toBe(false);
    // One character to the database, though two to JavaScript.
    const emoji = displayNameSchema.safeParse("😀");
    expect(emoji.success || emoji.error.issues[0].message).toBe("Tên hiển thị cần ít nhất 2 ký tự.");
    expect(displayNameSchema.parse("😀😀")).toBe("😀😀");
    expect(displayNameSchema.safeParse("x".repeat(41)).success).toBe(false);
    expect(bioSchema.parse("   ")).toBe("");
    expect(bioSchema.safeParse("x".repeat(161)).success).toBe(false);
  });

  it("say which field holds the contact details", () => {
    const name = displayNameSchema.safeParse("Na 0912345678");
    expect(name.success || name.error.issues[0].message).toBe("Tên hiển thị: Không ghi số điện thoại.");
    const bio = bioSchema.safeParse("nhắn mình qua fb.com/na");
    expect(bio.success || bio.error.issues[0].message).toBe("Giới thiệu: Không ghi đường link.");
  });
});

describe("avatars", () => {
  it("parse only animal:colour pairs from the set", () => {
    expect(parseAvatar("cat:blue")).toEqual({ animal: "cat", color: "blue" });
    for (const bad of ["cat", "cat:red", "lion:blue", "cat:blue:x", "", null, 3]) expect(parseAvatar(bad)).toBeNull();
    expect(formatAvatar({ animal: "panda", color: "pink" })).toBe("panda:pink");
  });

  it("give every profile code the same valid default, and use the one picked when there is one", () => {
    for (const code of ["abc123", "zzzzzz", "000000"]) {
      const a = defaultAvatar(code);
      expect(parseAvatar(formatAvatar(a))).toEqual(a);
      expect(defaultAvatar(code)).toEqual(a);
    }
    expect(avatarOf({ avatar: "fish:green", publicCode: "abc123" })).toEqual({ animal: "fish", color: "green" });
    expect(avatarOf({ avatar: null, publicCode: "abc123" })).toEqual(defaultAvatar("abc123"));
  });

  // The database refuses avatars outside the set with its own copy of the two lists.
  it("match the lists in supabase/schema.sql", () => {
    const sql = readFileSync("supabase/schema.sql", "utf8");
    const list = (part: number) =>
      new RegExp(`split_part\\(avatar, ':', ${part}\\) in \\(([^)]*)\\)`).exec(sql)![1].match(/'([a-z]+)'/g)!.map((s) => s.slice(1, -1));
    expect(list(1)).toEqual(AVATAR_ANIMALS.map((a) => a.id));
    expect(list(2)).toEqual(AVATAR_COLORS.map((c) => c.id));
  });
});
