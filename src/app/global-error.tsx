"use client";

/**
 * The last resort (P1.15): the root layout or a frame itself failed, so this replaces the whole document. Both
 * languages at once and its own styles: nothing here depends on what may have broken.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="vi">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          padding: "1rem",
          boxSizing: "border-box",
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#fff",
          color: "#1f2430",
        }}
      >
        <title>Mini Museum</title>
        <main role="alert">
          <h1 style={{ fontSize: "1.5rem" }}>Mini Museum đang gặp trục trặc</h1>
          <p>Bạn chờ một chút rồi thử lại nhé.</p>
          <p lang="en">Something went wrong. Please wait a moment and try again.</p>
          <button type="button" onClick={() => retry()} style={{ font: "inherit", padding: "0.75rem 1.5rem" }}>
            Thử lại · <span lang="en">Try again</span>
          </button>
        </main>
      </body>
    </html>
  );
}
