import prisma from "@/lib/prisma";

export function determineCategoryIcon(name = "") {
  const lower = name.toLowerCase();
  if (lower.includes("masjid") || lower.includes("musholla") || lower.includes("sadjadah") || lower.includes("sajadah")) return "mosque";
  if (lower.includes("hotel") || lower.includes("ballroom")) return "hotel";
  if (lower.includes("kantor") || lower.includes("office") || lower.includes("meeting")) return "office";
  if (lower.includes("rumah") || lower.includes("home") || lower.includes("kamar") || lower.includes("busa") || lower.includes("hambal")) return "home";
  if (lower.includes("custom") || lower.includes("motif")) return "custom";
  if (lower.includes("aksesoris") || lower.includes("underlayer") || lower.includes("alat") || lower.includes("keset")) return "tools";
  return "custom";
}

export function normalizeCategoryName(name = "") {
  return String(name || "")
    .toLowerCase()
    .replace(/^karpet\s+/i, "")
    .trim();
}

/**
 * Menghitung jumlah produk milik sebuah kategori secara konsisten.
 * - Jika produk sudah memiliki categoryId, cocokkan berdasarkan categoryId agar tidak tumpang tindih
 *   (misal "Sadjadah Masjid" tidak terhitung ganda ke "Karpet Masjid").
 * - Jika produk belum memiliki categoryId (null), cocokkan berdasarkan nama kategori (case-insensitive)
 *   atau nama ternormalisasi.
 */
export function computeCategoryProductCount(cat, products = [], validCategoryIds = null) {
  const catNameLower = (cat.name || "").trim().toLowerCase();
  const catNorm = normalizeCategoryName(cat.name);

  return products.filter((p) => {
    const hasValidCategoryId =
      p.categoryId !== null &&
      p.categoryId !== undefined &&
      (!validCategoryIds || validCategoryIds.has(p.categoryId));

    if (hasValidCategoryId) {
      return p.categoryId === cat.id;
    }

    const pCatLower = (p.category || "").trim().toLowerCase();
    if (!pCatLower) return false;
    if (pCatLower === catNameLower) return true;

    const pCatNorm = normalizeCategoryName(p.category);
    return Boolean(catNorm) && pCatNorm === catNorm;
  }).length;
}

/**
 * Mencari kategori berdasarkan nama, atau otomatis membuatnya di database jika belum ada
 */
export async function findOrCreateCategory(categoryName) {
  if (!categoryName || typeof categoryName !== "string" || !categoryName.trim()) {
    return null;
  }

  const cleanName = categoryName.trim();
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  try {
    // 1. Coba cari kategori yang cocok (exact / case-insensitive / slug)
    let category = await prisma.category.findFirst({
      where: {
        OR: [
          { name: cleanName },
          { name: { equals: cleanName, mode: "insensitive" } },
          { slug: slug },
        ],
      },
    });

    // 2. Jika belum ada, otomatis buat kategori baru di tabel categories
    if (!category) {
      const iconType = determineCategoryIcon(cleanName);
      try {
        category = await prisma.category.create({
          data: {
            name: cleanName,
            slug: slug || `kategori-${Date.now()}`,
            description: `Koleksi karpet berkualitas untuk kategori ${cleanName}.`,
            productsCount: 0,
            status: "Aktif",
            iconType: iconType,
          },
        });
      } catch (err) {
        if (err.code === "P2002") {
          await prisma.$executeRawUnsafe(
            "SELECT setval(pg_get_serial_sequence('categories', 'id'), COALESCE((SELECT MAX(id) FROM categories), 1))"
          );
          // Re-check if another concurrent request already created the same category name
          category = await prisma.category.findFirst({
            where: { name: { equals: cleanName, mode: "insensitive" } },
          });
          if (!category) {
            category = await prisma.category.create({
              data: {
                name: cleanName,
                slug: `${slug || "kategori"}-${Date.now()}`,
                description: `Koleksi karpet berkualitas untuk kategori ${cleanName}.`,
                productsCount: 0,
                status: "Aktif",
                iconType: iconType,
              },
            });
          }
        } else {
          throw err;
        }
      }
    }

    return category;
  } catch (error) {
    console.error("Error in findOrCreateCategory:", error);
    return null;
  }
}

/**
 * Sinkronisasi relasi categoryId pada produk & jumlah produk (productsCount) per kategori di database.
 * Selalu gunakan `await updateAllCategoryCounts()` agar selesai sebelum fungsi serverless berakhir.
 */
export async function updateAllCategoryCounts() {
  try {
    const [categories, products] = await Promise.all([
      prisma.category.findMany({ orderBy: { id: "asc" } }),
      prisma.product.findMany({
        select: { id: true, category: true, categoryId: true },
      }),
    ]);

    const validCategoryIds = new Set(categories.map((c) => c.id));
    const catByLowerName = new Map(
      categories.map((c) => [(c.name || "").trim().toLowerCase(), c])
    );
    const catByNormName = new Map();
    for (const c of categories) {
      const norm = normalizeCategoryName(c.name);
      if (norm && !catByNormName.has(norm)) {
        catByNormName.set(norm, c);
      }
    }

    // 1. Backfill categoryId pada produk yang belum terhubung atau mengacu ke kategori yang sudah terhapus
    const productFixes = [];
    for (const p of products) {
      const hasValidId = p.categoryId !== null && validCategoryIds.has(p.categoryId);
      if (!hasValidId && p.category) {
        const lower = p.category.trim().toLowerCase();
        const matched =
          catByLowerName.get(lower) || catByNormName.get(normalizeCategoryName(p.category));
        if (matched) {
          p.categoryId = matched.id;
          productFixes.push(
            prisma.product.update({
              where: { id: p.id },
              data: { categoryId: matched.id, category: matched.name },
            })
          );
        }
      }
    }

    if (productFixes.length > 0) {
      await Promise.all(productFixes);
    }

    // 2. Hitung & perbarui productsCount di setiap kategori
    const categoryUpdates = [];
    const countsById = new Map();

    for (const cat of categories) {
      const count = computeCategoryProductCount(cat, products, validCategoryIds);
      countsById.set(cat.id, count);
      if (cat.productsCount !== count) {
        categoryUpdates.push(
          prisma.category.update({
            where: { id: cat.id },
            data: { productsCount: count },
          })
        );
      }
    }

    if (categoryUpdates.length > 0) {
      await Promise.all(categoryUpdates);
    }

    return countsById;
  } catch (err) {
    console.warn("Gagal update total produk per kategori:", err);
    return new Map();
  }
}
