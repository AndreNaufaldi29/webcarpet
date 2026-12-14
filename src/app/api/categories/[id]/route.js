import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import {
  computeCategoryProductCount,
  updateAllCategoryCounts,
} from "@/lib/categorySync";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const numId = Number(id);
    const [category, allProducts, allCategories] = await Promise.all([
      prisma.category.findUnique({ where: { id: numId } }),
      prisma.product.findMany({ select: { id: true, category: true, categoryId: true } }),
      prisma.category.findMany({ select: { id: true } }),
    ]);

    if (!category) {
      return NextResponse.json(
        { success: false, error: "Kategori tidak ditemukan" },
        { status: 404 }
      );
    }

    const validCategoryIds = new Set(allCategories.map((c) => c.id));
    const count = computeCategoryProductCount(category, allProducts, validCategoryIds);

    return NextResponse.json(
      {
        success: true,
        data: { ...category, products: count, productsCount: count },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Error fetching category:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data kategori" },
      { status: 500 }
    );
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const numId = Number(id);
    const body = await request.json();

    const existing = await prisma.category.findUnique({ where: { id: numId } });
    if (!existing) {
      return NextResponse.json(
        { success: false, error: "Kategori tidak ditemukan" },
        { status: 404 }
      );
    }

    const { products: _ignoredProducts, productsCount: _ignoredCount, ...safeBody } = body;
    const updated = await prisma.category.update({
      where: { id: numId },
      data: safeBody,
    });

    if (safeBody.name && safeBody.name.trim() !== existing.name) {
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

    return NextResponse.json({
      success: true,
      data: { ...updated, products: syncedCount, productsCount: syncedCount },
    });
  } catch (error) {
    console.error("Error updating category by ID:", error);
    return NextResponse.json(
      { success: false, error: "Gagal memperbarui kategori" },
      { status: 500 }
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await prisma.category.delete({
      where: { id: Number(id) },
    });

    await updateAllCategoryCounts();

    try {
      revalidatePath("/");
      revalidatePath("/catalog");
    } catch (e) {
      console.warn("Revalidate warning:", e);
    }

    return NextResponse.json({ success: true, message: "Kategori berhasil dihapus" });
  } catch (error) {
    console.error("Error deleting category by ID:", error);
    return NextResponse.json(
      { success: false, error: "Gagal menghapus kategori" },
      { status: 500 }
    );
  }
}
