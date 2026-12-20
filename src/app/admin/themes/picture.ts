import { SECTION_PICTURE } from "@/lib/admin/themes/form";

/**
 * A picture picked for a section (DB.12), made into a WebP the `sections` bucket takes: at most PICTURE_SIDE px long
 * and SECTION_PICTURE.maxBytes, lower quality first, then smaller, until it fits. In the browser only.
 */

/** Longest side: the widest the site shows a section's picture (next.config.ts deviceSizes). */
const PICTURE_SIDE = 1600;
const QUALITIES = [0.86, 0.78, 0.68, 0.56];

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, SECTION_PICTURE.type, quality));
}

async function open(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("load"));
      img.src = url;
    });
  } finally {
    // The loaded picture stays drawable without its link.
    URL.revokeObjectURL(url);
  }
}

/** The WebP to upload, or the problem in words for the admin. */
export async function sectionPicture(file: File): Promise<{ blob: Blob } | { error: string }> {
  if (!file.type.startsWith("image/")) return { error: "Chọn một file ảnh (JPG, PNG, WebP…)." };
  let img: HTMLImageElement;
  try {
    img = await open(file);
  } catch {
    return { error: "Không mở được ảnh này, chọn ảnh khác." };
  }
  // Browsers apply the photo's EXIF orientation when drawing it.
  for (let side = PICTURE_SIDE; side >= 600; side = Math.round(side * 0.75)) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return { error: "Trình duyệt này không xử lý được ảnh." };
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of QUALITIES) {
      const blob = await encode(canvas, quality);
      // Some older browsers answer PNG when asked for WebP.
      if (!blob || blob.type !== SECTION_PICTURE.type) {
        return { error: "Trình duyệt này không tạo được ảnh WebP. Dùng Chrome, Edge, Firefox hoặc Safari mới." };
      }
      if (blob.size <= SECTION_PICTURE.maxBytes) return { blob };
    }
  }
  return { error: "Ảnh quá chi tiết nên vẫn lớn hơn 2 MB sau khi thu nhỏ, chọn ảnh khác." };
}
