import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import {
  computeCategoryProductCount,
  updateAllCategoryCounts,
} from "@/lib/categorySync";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [categories, allProducts] = await Promise.all([
      prisma.category.findMany({
        orderBy: { id: "asc" },
      }),
      prisma.product.findMany({
        select: { id: true, category: true, categoryId: true },
      }),
    ]);

    const validCategoryIds = new Set(categories.map((c) => c.id));
    const dbSyncUpdates = [];

    const formatted = categories.map((cat) => {
      const count = computeCategoryProductCount(cat, allProducts, validCategoryIds);

      if (cat.productsCount !== count) {
        dbSyncUpdates.push(
          prisma.category.update({
            where: { id: cat.id },
            data: { productsCount: count },
          })
        );
      }

      return {
        ...cat,
        products: count,
        productsCount: count,
      };
    });

    if (dbSyncUpdates.length > 0) {
      await Promise.all(dbSyncUpdates).catch((err) =>
        console.warn("Auto-sync category counts on GET warning:", err)
      );
    }

    return NextResponse.json(
      { success: true, data: formatted },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Error fetching categories:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data kategori dari database" },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { name, slug, description = "", status = "Aktif", iconType = "custom" } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { success: false, error: "Nama kategori wajib diisi" },
        { status: 400 }
      );
    }

    const finalSlug =
      slug ||
      name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

    let category;
    try {
      category = await prisma.category.create({
        data: {
          name: name.trim(),
          slug: finalSlug || `kategori-${Date.now()}`,
          description: description.trim(),
          productsCount: 0,
          status: status || "Aktif",
          iconType: iconType || "custom",
        },
      });
    } catch (createErr) {
      if (createErr.code === "P2002") {
        await prisma.$executeRawUnsafe(
          "SELECT setval(pg_get_serial_sequence('categories', 'id'), COALESCE((SELECT MAX(id) FROM categories), 1))"
        );
        category = await prisma.category.create({
          data: {
            name: name.trim(),
            slug: `${finalSlug || "kategori"}-${Date.now()}`,
            description: description.trim(),
            productsCount: 0,
            status: status || "Aktif",
            iconType: iconType || "custom",
          },
        });
      } else {
        throw createErr;
      }
    }

    // Sinkronkan relasi produk & hitung ulang jumlah produk aktual di kategori baru
    const countsById = await updateAllCategoryCounts();
    const syncedCount = countsById.get(category.id) ?? 0;

    try {
      revalidatePath("/");
      revalidatePath("/catalog");
    } catch (e) {
      console.warn("Revalidate warning:", e);
    }

    try {
      await prisma.adminLog.create({
        data: {
          action: "CREATE_CATEGORY",
          module: "Category",
          description: `Membuat kategori baru: ${category.name}`,
          ipAddress: "127.0.0.1",
        },
      });
    } catch (e) {
      console.warn("Log category create error:", e);
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          ...category,
          products: syncedCount,
          productsCount: syncedCount,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error creating category:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal membuat kategori baru" },
      { status: 500 }
    );
  }
}

export async function PUT(request) {
  try {
    const body = await request.json();
    const { id, name, slug, description, status, iconType } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID kategori wajib disertakan" },
        { status: 400 }
      );
    }

    const numId = Number(id);
    const existing = await prisma.category.findUnique({ where: { id: numId } });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Kategori tidak ditemukan" },
        { status: 404 }
      );
    }

    const updateData = {};
    if (name) updateData.name = name.trim();
    if (slug) updateData.slug = slug.trim();
    if (description !== undefined) updateData.description = description.trim();
    if (status) updateData.status = status;
    if (iconType) updateData.iconType = iconType;

    const updated = await prisma.category.update({
      where: { id: numId },
      data: updateData,
    });

    // Jika nama kategori berubah, perbarui nama kategori pada semua produk terkait
    if (name && name.trim() !== existing.name) {
      await prisma.product.updateMany({
        where: {
          OR: [
            { categoryId: numId },
            { category: { equals: existing.name, mode: "insensitive" } },
          ],
        },
        data: {
          category: updated.name,
          categoryId: numId,
        },
      });
    }

    const countsById = await updateAllCategoryCounts();
    const syncedCount = countsById.get(numId) ?? 0;

    try {
      revalidatePath("/");
      revalidatePath("/catalog");
    } catch (e) {
      console.warn("Revalidate warning:", e);
    }

    try {
      await prisma.adminLog.create({
        data: {
          action: "UPDATE_CATEGORY",
          module: "Category",
          description: `Memperbarui kategori: ${updated.name}`,
          ipAddress: "127.0.0.1",
        },
      });
    } catch (e) {
      console.warn("Log category update error:", e);
    }

    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        products: syncedCount,
        productsCount: syncedCount,
      },
    });
  } catch (error) {
    console.error("Error updating category:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal memperbarui kategori" },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID kategori wajib disertakan" },
        { status: 400 }
      );
    }

    const deleted = await prisma.category.delete({
      where: { id: Number(id) },
    });

    await updateAllCategoryCounts();

    try {
      revalidatePath("/");
      revalidatePath("/catalog");
    } catch (e) {
      console.warn("Revalidate warning:", e);
    }

    try {
      await prisma.adminLog.create({
        data: {
          action: "DELETE_CATEGORY",
          module: "Category",
          description: `Menghapus kategori: ${deleted.name}`,
          ipAddress: "127.0.0.1",
        },
      });
    } catch (e) {
      console.warn("Log category delete error:", e);
    }

    return NextResponse.json({
      success: true,
      message: `Kategori "${deleted.name}" berhasil dihapus`,
    });
  } catch (error) {
    console.error("Error deleting category:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Gagal menghapus kategori" },
      { status: 500 }
    );
  }
}
