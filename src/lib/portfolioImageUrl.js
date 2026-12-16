import { computeImageVersion } from "./productImageUrl";

/**
 * Mengubah data URI Base64 gambar (`data:image/...`) pada portfolio.image & portfolio.images
 * menjadi URL endpoint biner ringan `/api/portfolios/:id/image/:idx?v=<hash>`
 * agar response `/api/portfolios` tidak pernah melewati batas 4,5 MB Vercel
 * maupun kuota 5 MB localStorage browser.
 * Media video (`data:video/...`) dan URL eksternal (`https://...`) tetap dipertahankan apa adanya.
 */
export function toPortfolioImageUrls(portfolio) {
  if (!portfolio || !portfolio.id) return portfolio;

  const rawImages = Array.isArray(portfolio.images) ? portfolio.images : [];
  const images = rawImages.map((img, idx) => {
    if (typeof img === "string" && img.startsWith("data:image/")) {
      const v = computeImageVersion(img);
      return `/api/portfolios/${portfolio.id}/image/${idx}?v=${v}`;
    }
    return img;
  });

  let image = portfolio.image;
  if (typeof image === "string" && image.startsWith("data:image/")) {
    const matchIdx = rawImages.indexOf(image);
    if (matchIdx >= 0) {
      image = images[matchIdx];
    } else {
      const v = computeImageVersion(image);
      image = `/api/portfolios/${portfolio.id}/image/cover?v=${v}`;
    }
  }

  return {
    ...portfolio,
    image,
    images,
  };
}

/**
 * Mengembalikan URL `/api/portfolios/:id/image/:idx?v=...` atau `/cover?v=...`
 * kembali ke data URI Base64 aslinya saat admin mengedit/mengurutkan/menghapus foto portofolio.
 */
export function resolvePortfolioImageValue(value, existing, portfolioId) {
  if (typeof value !== "string") return value;
  const numId = Number(portfolioId);
  const coverPattern = new RegExp(`^/api/portfolios/${numId}/image/cover(?:\\?.*)?$`);
  if (coverPattern.test(value)) {
    return existing?.image ?? null;
  }
  const idxPattern = new RegExp(`^/api/portfolios/${numId}/image/(\\d+)(?:\\?.*)?$`);
  const match = value.match(idxPattern);
  if (match) {
    const origIdx = Number(match[1]);
    return existing?.images?.[origIdx] ?? null;
  }
  return value;
}

export function resolvePortfolioImagesForSave(incomingImage, incomingImages, existing, portfolioId) {
  const resolvedImages = Array.isArray(incomingImages)
    ? incomingImages
        .map((img) => resolvePortfolioImageValue(img, existing, portfolioId))
        .filter(Boolean)
    : undefined;

  const resolvedImage =
    incomingImage !== undefined
      ? resolvePortfolioImageValue(incomingImage, existing, portfolioId)
      : undefined;

  return {
    image: resolvedImage,
    images: resolvedImages,
  };
}
