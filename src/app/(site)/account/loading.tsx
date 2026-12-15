/** Shown the moment a page of the student's corner is opened, while it reads the session and the database. */
export default function AccountLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <span className="sr-only">Đang tải…</span>
      <div aria-hidden className="animate-pulse">
        <div className="h-8 w-56 rounded-lg bg-ink/10" />
        <div className="mt-6 h-4 w-full max-w-lg rounded bg-ink/5" />
        <div className="mt-2 h-4 w-full max-w-sm rounded bg-ink/5" />
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="aspect-[4/5] rounded-xl bg-ink/5" />
          ))}
        </div>
      </div>
    </div>
  );
}
