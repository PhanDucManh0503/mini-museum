import type { Metadata } from "next";
import { ProcessLab, type ProcessStep } from "@/components/process/process-lab";
import { rectQuad, type Quad } from "@/lib/process/homography";

export const metadata: Metadata = {
  title: "Thử nghiệm: quá trình vẽ",
  robots: { index: false },
};

const q = (pts: [number, number][]) => pts.map(([x, y]) => ({ x, y })) as Quad;

/**
 * Demo photos of one drawing at four stages. srcQuad: the finished part of each photo (clicked roughly,
 * then refined with "Tự căn khớp"); dstQuad: the same part in the finished picture (1488x1100 scan).
 */
const STEPS: ProcessStep[] = [
  {
    src: "/demo/process/step-1.jpg",
    label: "Bước 1",
    srcQuad: q([[326, 201.5], [673.5, 198.5], [701, 1306.5], [321, 1313.5]]),
    dstQuad: rectQuad(0, 0, 363, 1100),
  },
  {
    src: "/demo/process/step-2.jpg",
    label: "Bước 2",
    srcQuad: q([[164.5, 276], [867, 269], [891, 1354.5], [144.5, 1359]]),
    dstQuad: rectQuad(0, 0, 740, 1100),
  },
  {
    src: "/demo/process/step-3.jpg",
    label: "Bước 3",
    srcQuad: q([[179, 182], [965, 168], [982, 961], [170, 972]]),
    dstQuad: rectQuad(0, 0, 1112, 1100),
  },
  {
    src: "/demo/process/step-4.jpg",
    label: "Hoàn thành",
    srcQuad: rectQuad(0, 0, 1488, 1100),
    dstQuad: rectQuad(0, 0, 1488, 1100),
  },
];

export default function ProcessLabPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-accent sm:text-sm">Bản thử nghiệm</p>
      <h1 className="mt-2 font-display text-2xl font-bold sm:text-4xl">Quá trình vẽ một bức tranh</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft sm:text-base">
        Ghép các ảnh chụp trong lúc vẽ thành một đoạn hiện dần từ nét chì tới lúc hoàn thành. Trang này chỉ để thử, chưa
        gắn vào trang tác phẩm.
      </p>
      <div className="mt-8">
        <ProcessLab steps={STEPS} title="…BEYOND. GO…" />
      </div>
    </div>
  );
}
