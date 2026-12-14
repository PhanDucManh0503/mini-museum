import { ProcessViewer } from "@/components/process/process-viewer";

/**
 * A waiting work's drawing-process photos on the review queue (QV.5): what the student sent as evidence that they drew
 * it, each step next to the others and then played over the finished picture, as visitors will see it once approved.
 * The links are the queue's 10-minute ones (src/lib/admin/review/read.ts).
 */
export function QueueProcess({
  steps,
  picture,
  width,
  height,
  title,
}: {
  steps: string[];
  picture: string | null;
  width: number | null;
  height: number | null;
  title: string;
}) {
  if (steps.length === 0) return null;
  return (
    <section aria-label={`Quá trình vẽ của ${title}`} className="mt-4">
      <h4 className="text-sm font-semibold">Quá trình vẽ: {steps.length} ảnh học sinh chụp lúc đang vẽ</h4>
      <p className="mt-1 text-xs text-ink-soft">
        Ảnh đã được căn khớp với tranh hoàn chỉnh trên máy học sinh. Dùng để xem em có tự vẽ không; duyệt thì người xem
        cũng thấy tranh hiện dần từng bước.
      </p>
      <ol className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {steps.map((url, i) => (
          <li key={url}>
            <a href={url} target="_blank" rel="noreferrer" title="Mở ảnh (link dùng được 10 phút)">
              {/* eslint-disable-next-line @next/next/no-img-element -- a private photo behind a 10-minute link, not for next/image */}
              <img
                src={url}
                alt={`${title}: bước ${i + 1}`}
                // The whole step, in the picture's shape: a cropped corner could hide what the student drew.
                style={{ aspectRatio: width && height ? `${width} / ${height}` : "1" }}
                className="w-full rounded-md border border-ink/10 bg-wall-deep object-contain"
              />
            </a>
            <span className="mt-0.5 block text-center text-xs text-ink-soft">Bước {i + 1}</span>
          </li>
        ))}
      </ol>
      {picture && width && height && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm font-semibold underline underline-offset-2">
            Xem tranh hiện dần như người xem sẽ thấy
          </summary>
          <div className="mx-auto mt-2 max-w-sm">
            <ProcessViewer frames={[...steps, picture]} width={width} height={height} title={title} />
          </div>
        </details>
      )}
    </section>
  );
}
