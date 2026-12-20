import { describe, expect, it } from "vitest";
import { originalPath, submissionSchema } from "./submission";

const valid = {
  title: "  Hoa   sen ",
  theme: "anime",
  medium: "",
  fandom: "",
  description: "Dòng 1  \r\n\r\n\r\n\r\n  dòng   2",
  confirmOwnWork: "on",
  imageType: "image/jpeg",
  imageBytes: "123456",
};

function firstError(input: Record<string, string>): string | undefined {
  const r = submissionSchema.safeParse(input);
  return r.success ? undefined : r.error.issues[0].message;
}

describe("submissionSchema", () => {
  it("tidies the text and turns empty optional fields into nothing", () => {
    const r = submissionSchema.parse(valid);
    expect(r).toMatchObject({ title: "Hoa sen", theme: "anime", imageBytes: 123456 });
    expect(r.medium).toBeUndefined();
    expect(r.fandom).toBeUndefined();
    expect(r.description).toBe("Dòng 1\n\ndòng 2");
  });

  it("needs a title, a section, the student's confirmation and a picture", () => {
    expect(firstError({ ...valid, title: "   " })).toMatch(/đặt tên/);
    expect(firstError({ ...valid, theme: "" })).toMatch(/khu trưng bày/);
    expect(firstError({ ...valid, confirmOwnWork: "" })).toMatch(/người vẽ/);
    expect(firstError({ ...valid, imageBytes: "0" })).toMatch(/chưa chọn ảnh/);
  });

  it("accepts only JPG, PNG and WebP up to 10 MB", () => {
    expect(firstError({ ...valid, imageType: "image/gif" })).toMatch(/JPG, PNG/);
    expect(firstError({ ...valid, imageType: "image/svg+xml" })).toMatch(/JPG, PNG/);
    expect(firstError({ ...valid, imageBytes: String(10 * 1024 * 1024 + 1) })).toMatch(/lớn quá/);
  });

  it("refuses contact details in any text a visitor will read", () => {
    expect(firstError({ ...valid, title: "Gọi 0912 345 678" })).toMatch(/Tên tranh: .*điện thoại/);
    expect(firstError({ ...valid, fandom: "xem tiktok.com/abc" })).toMatch(/Nhân vật từ: .*link/);
    expect(firstError({ ...valid, description: "mail em: a@b.vn" })).toMatch(/Lời giới thiệu: .*email/);
  });

  it("keeps a medium and a fandom when given", () => {
    const r = submissionSchema.parse({ ...valid, medium: "chi-mau", fandom: " Genshin  Impact " });
    expect(r).toMatchObject({ medium: "chi-mau", fandom: "Genshin Impact" });
    // Only the id's form: whether the list has it, open for new works, is the server action's check (mayChooseMedium).
    expect(submissionSchema.parse({ ...valid, medium: "son-dau" })).toMatchObject({ medium: "son-dau" });
    expect(firstError({ ...valid, medium: "Sơn dầu" })).toBeDefined();
    expect(firstError({ ...valid, medium: "khac" })).toBeDefined();
  });
});

describe("originalPath", () => {
  it("puts the file in the owner's folder, named by the server", () => {
    expect(originalPath("u1", "a1", "image/webp")).toBe("u1/a1/original.webp");
  });
});
