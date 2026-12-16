/**
 * Menghasilkan fingerprint versi singkat & deterministik dari string gambar
 * agar setiap perubahan foto otomatis membentuk query `?v=<hash>` baru (cache-buster)
 * di Vercel CDN maupun browser.
 */
export function computeImageVersion(str = "") {
  if (typeof str !== "string" || !str) return "0";
  let hash = 2166136261;
  const len = str.length;
  const step = Math.max(1, Math.floor(len / 256));
  for (let i = 0; i < len; i += step) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= len;
  hash = Math.imul(hash, 16777619);
  return (hash >>> 0).toString(36);
}

/**
 * Helper untuk mengubah data URI Base64 yang sangat besar pada product.images
 * menjadi URL endpoint biner ringan `/api/products/:id/image/:idx?v=<hash>`
 * agar ISR page payload, response API, dan localStorage tetap ringan (< 50 KB)
 * sekaligus langsung menampilkan foto terbaru saat di-update di Vercel.
 */
export function toProductImageUrls(product, { coverOnly = false } = {}) {
  if (!product) return product;
  const rawImages = Array.isArray(product.images) ? product.images : [];
  const sourceList = coverOnly ? rawImages.slice(0, 1) : rawImages;

  const images = sourceList.map((img, idx) => {
    if (typeof img === "string" && img.startsWith("data:")) {
      const v = computeImageVersion(img);
      return `/api/products/${product.id}/image/${idx}?v=${v}`;
    }
    return img;
  });

  return {
    ...product,
    images,
  };
}

/**
 * Saat admin mengedit/mengurutkan ulang/menghapus foto produk,
 * URL `/api/products/:id/image/:idx` (dengan atau tanpa `?v=...`) dikembalikan ke nilai asli
 * di database (data URI Base64) sebelum disimpan agar tidak pernah terjadi referensi melingkar.
 */
export function resolveProductImagesForSave(incomingImages, existingImages = [], productId) {
  if (!Array.isArray(incomingImages)) return incomingImages;
  const pattern = new RegExp(`^/api/products/${Number(productId)}/image/(\\d+)(?:\\?.*)?$`);

  return incomingImages
    .map((img) => {
      if (typeof img !== "string") return null;
      const m = img.match(pattern);
      if (m) {
        const origIdx = Number(m[1]);
        return existingImages?.[origIdx] ?? null;
      }
      return img;
    })
    .filter(Boolean);
}
