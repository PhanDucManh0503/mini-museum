import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-16 text-center sm:py-24">
      <p className="font-display text-5xl font-bold text-accent sm:text-6xl">404</p>
      <h1 className="mt-3 font-display text-2xl font-bold sm:mt-4 sm:text-3xl">Không tìm thấy trang này</h1>
      <p className="mt-3 text-ink-soft">
        Đường dẫn hoặc mã QR có thể bị sai. Mời bạn quay lại khu triển lãm để xem các tác phẩm.
      </p>
      <Link
        href="/gallery"
        className="mt-8 rounded-full bg-accent px-6 py-3 font-semibold text-white transition hover:bg-accent/90"
      >
        Về khu triển lãm
      </Link>
    </div>
  );
}
