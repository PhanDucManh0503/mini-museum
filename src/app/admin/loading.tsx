/**
 * Shown inside the admin frame the moment an admin page is opened, while the page reads the database: the side bar
 * stays, the content area shows its outline. Without it a click on a menu item looked like nothing happened.
 */
export default function AdminLoading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
      <span className="sr-only">Đang tải…</span>
      <div aria-hidden className="animate-pulse">
        <div className="h-8 w-48 rounded-lg bg-ink/10" />
        <div className="mt-6 h-9 w-full max-w-md rounded-full bg-ink/5" />
        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-ink/5" />
          ))}
        </div>
        <div className="mt-8 h-64 rounded-xl bg-ink/5" />
      </div>
    </div>
  );
}
