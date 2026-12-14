/**
 * Helper untuk mengubah data URI Base64 yang sangat besar pada product.images
 * menjadi URL endpoint biner ringan `/api/products/:id/image/:idx`
 * agar ISR page payload, response API, dan localStorage tetap ringan (< 50 KB).
 */
export function toProductImageUrls(product, { coverOnly = false } = {}) {
  if (!product) return product;
  const rawImages = Array.isArray(product.images) ? product.images : [];
  const sourceList = coverOnly ? rawImages.slice(0, 1) : rawImages;

  const images = sourceList.map((img, idx) => {
    if (typeof img === "string" && img.startsWith("data:")) {
      return `/api/products/${product.id}/image/${idx}`;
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
 * URL `/api/products/:id/image/:idx` dikembalikan ke nilai asli di database
 * (data URI Base64) sebelum disimpan agar tidak pernah terjadi referensi melingkar.
 */
export function resolveProductImagesForSave(incomingImages, existingImages = [], productId) {
  if (!Array.isArray(incomingImages)) return incomingImages;
  const pattern = new RegExp(`^/api/products/${Number(productId)}/image/(\\d+)$`);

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
