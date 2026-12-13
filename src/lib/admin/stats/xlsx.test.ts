import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { column, escape, makeXlsx } from "./xlsx";

describe("makeXlsx", () => {
  it("writes a workbook with a sheet per table, text kept as text", () => {
    const file = makeXlsx([
      { name: "Tranh", rows: [["Mã", "Tên"], ["abc123", "=1+1 <Furina> & “bạn”"], ["x", 3]] },
      { name: "A/B?", rows: [] },
    ]);
    const parts = unzipSync(file);
    expect(Object.keys(parts).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
    ]);
    expect(strFromU8(parts["xl/workbook.xml"])).toContain('name="A B "');
    const sheet = strFromU8(parts["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Mã</t></is></c>');
    expect(sheet).toContain("=1+1 &lt;Furina&gt; &amp; “bạn”");
    expect(sheet).toContain('<c r="B3"><v>3</v></c>');
    expect(sheet).not.toContain("<f>");
  });

  it("names columns past Z and drops characters XML cannot hold", () => {
    expect([column(0), column(25), column(26), column(701), column(702)]).toEqual(["A", "Z", "AA", "ZZ", "AAA"]);
    expect(escape("a\u0001b\u000bc\td")).toBe("abc\td");
  });
});
