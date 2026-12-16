// src/lib/imageUpload.js
// Utilitas kompresi foto otomatis di sisi browser agar aman dari batas payload 4,5 MB Vercel
// sekaligus menjaga tampilan tajam dan mempercepat loading website.

export const VERCEL_SAFE_PAYLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (batas keras Vercel 4.5 MB)

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target?.result || "");
    reader.onerror = () => reject(new Error("Gagal membaca file dari perangkat."));
    reader.readAsDataURL(file);
  });
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Gagal memuat gambar untuk kompresi."));
    };
    img.src = objectUrl;
  });
}

function encodeCanvas(img, width, height, preferWebp, quality) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (preferWebp) {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp && webp.startsWith("data:image/webp")) {
      return webp;
    }
  }

  // Fallback JPEG dengan background putih agar PNG transparan tidak menghitam
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Mengompresi file foto secara otomatis di browser sebelum dikirim ke API.
 * - Foto beresolusi besar (mis. 4–15 MB dari kamera/HP) diperkecil ke ukuran web optimal (~100–350 KB).
 * - File non-gambar (video), GIF animasi, dan SVG tidak diubah.
 */
export async function compressImageToDataUrl(
  file,
  {
    maxWidth = 1280,
    maxHeight = 1280,
    quality = 0.82,
    maxBytes = 320 * 1024,
  } = {}
) {
  if (!file) return "";

  const type = (file.type || "").toLowerCase();
  if (
    !type.startsWith("image/") ||
    type === "image/gif" ||
    type === "image/svg+xml"
  ) {
    return readFileAsDataUrl(file);
  }

  // Jika file asli sudah sangat kecil (< 120 KB), langsung baca tanpa kehilangan kualitas
  if (file.size <= 120 * 1024) {
    return readFileAsDataUrl(file);
  }

  try {
    const img = await loadImageFromFile(file);
    let targetW = img.naturalWidth || img.width || maxWidth;
    let targetH = img.naturalHeight || img.height || maxHeight;

    const ratio = Math.min(maxWidth / targetW, maxHeight / targetH, 1);
    targetW = Math.round(targetW * ratio);
    targetH = Math.round(targetH * ratio);

    const preferWebp = true;
    const qualitySteps = [quality, 0.72, 0.62, 0.52];
    let bestDataUrl = "";

    for (const q of qualitySteps) {
      bestDataUrl = encodeCanvas(img, targetW, targetH, preferWebp, q);
      if (bestDataUrl && bestDataUrl.length <= maxBytes) {
        return bestDataUrl;
      }
    }

    // Jika masih di atas maxBytes (mis. gambar sangat detail/besar), perkecil dimensi 75% sekali lagi
    if (bestDataUrl && bestDataUrl.length > maxBytes) {
      const smaller = encodeCanvas(img, targetW * 0.75, targetH * 0.75, preferWebp, 0.6);
      if (smaller && smaller.length < bestDataUrl.length) {
        bestDataUrl = smaller;
      }
    }

    return bestDataUrl || (await readFileAsDataUrl(file));
  } catch (err) {
    console.warn("Kompresi foto dilewati, memakai file asli:", err);
    return readFileAsDataUrl(file);
  }
}

/**
 * Menghitung perkiraan ukuran payload JSON sebelum dikirim ke API Vercel.
 */
export function validateVercelPayloadSize(payload, maxBytes = VERCEL_SAFE_PAYLOAD_BYTES) {
  try {
    const jsonStr = JSON.stringify(payload);
    const bytes = new Blob([jsonStr]).size;
    if (bytes > maxBytes) {
      const mb = (bytes / (1024 * 1024)).toFixed(2);
      const limitMb = (maxBytes / (1024 * 1024)).toFixed(1);
      return {
        ok: false,
        bytes,
        message: `Ukuran total data (${mb} MB) melebihi batas aman upload Vercel (${limitMb} MB). Kurangi jumlah foto dalam sekali simpan atau unggah foto berukuran lebih kecil.`,
      };
    }
    return { ok: true, bytes, message: "" };
  } catch {
    return { ok: true, bytes: 0, message: "" };
  }
}

/**
 * Mengurai respons error dari API secara aman (termasuk HTTP 413 plain-text dari Vercel).
 */
export async function parseApiResponse(res, fallbackError = "Terjadi kesalahan pada server.") {
  if (res.status === 413) {
    return {
      ok: false,
      status: 413,
      data: null,
      error:
        "Ukuran foto/data melebihi batas upload Vercel (4,5 MB). Kurangi jumlah foto atau unggah foto yang lebih kecil.",
    };
  }

  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (res.ok && json?.success) {
    return { ok: true, status: res.status, data: json, error: "" };
  }

  return {
    ok: false,
    status: res.status,
    data: json,
    error: json?.error || `${fallbackError} (HTTP ${res.status})`,
  };
}
