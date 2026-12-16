import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { findOrCreateCategory, updateAllCategoryCounts } from "@/lib/categorySync";
import { toProductImageUrls, resolveProductImagesForSave } from "@/lib/productImageUrl";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const [product, testimonials] = await Promise.all([
      prisma.product.findUnique({
        where: { id: Number(id) },
      }),
      prisma.testimonial.findMany({
        where: {
          status: "Aktif",
        },
      }),
    ]);

    if (!product) {
      return NextResponse.json(
        { success: false, error: "Produk tidak ditemukan" },
        { status: 404 }
      );
    }

    const pName = (product.name || "").toLowerCase().trim();
    const pCat = (product.category || "").toLowerCase().trim();

    const matchedTestimonials = testimonials.filter((t) => {
      const tProd = (t.productName || "").toLowerCase().trim();
      const tCat = (t.category || "").toLowerCase().trim();
      if (tProd) return tProd === pName;
      if (tCat && tCat === pCat) return true;
      return false;
    });

    const count = matchedTestimonials.length;
    const avg =
      count > 0
        ? parseFloat(
            (
              matchedTestimonials.reduce((acc, t) => acc + (Number(t.rating) || 5), 0) /
              count
            ).toFixed(1)
          )
        : 0;

    const enrichedProduct = toProductImageUrls({
      ...product,
      reviews: count,
      rating: avg,
    });

    return NextResponse.json(
      { success: true, data: enrichedProduct },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Error fetching product:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data produk" },
      { status: 500 }
    );
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();

    const updateData = {
      ...body,
      stock: body.stock !== undefined ? Number(body.stock) : undefined,
      rating: body.rating !== undefined ? Number(body.rating) : undefined,
      reviews: body.reviews !== undefined ? Number(body.reviews) : undefined,
      isFeatured: body.isFeatured !== undefined ? Boolean(body.isFeatured) : undefined,
      isNew: body.isNew !== undefined ? Boolean(body.isNew) : undefined,
    };

    if (body.category) {
      const matchedCat = await findOrCreateCategory(body.category);
      if (matchedCat) {
        updateData.category = matchedCat.name;
        updateData.categoryId = matchedCat.id;
      }
    }

    if (Array.isArray(body.images)) {
      const existing = await prisma.product.findUnique({
        where: { id: Number(id) },
        select: { images: true },
      });
      updateData.images = resolveProductImagesForSave(body.images, existing?.images || [], id);
    }

    const product = await prisma.product.update({
      where: { id: Number(id) },
      data: updateData,
    });

    await updateAllCategoryCounts();

    try {
      revalidatePath("/");
      revalidatePath("/catalog");
      revalidatePath(`/product/${id}`);
      revalidatePath("/sitemap.xml");
    } catch (e) {
      console.warn("Revalidate warning:", e);
    }

    return NextResponse.json({ success: true, data: toProductImageUrls(product) });
  } catch (error) {
    console.error("Error updating product:", error);
    return NextResponse.json(
      { success: false, error: "Gagal memperbarui produk" },
      { status: 500 }
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await prisma.product.delete({
      where: { id: Number(id) },
    });

    await updateAllCategoryCounts();

    try {
      revalidatePath("/");
      revalidatePath("/catalog");
      revalidatePath(`/product/${id}`);
      revalidatePath("/sitemap.xml");
    } catch (e) {
      console.warn("Revalidate warning:", e);
    }

    return NextResponse.json({
      success: true,
      message: "Produk berhasil dihapus dari database",
    });
  } catch (error) {
    console.error("Error deleting product:", error);
    return NextResponse.json(
      { success: false, error: "Gagal menghapus produk" },
      { status: 500 }
    );
  }
}
