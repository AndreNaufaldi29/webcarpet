import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";
import { toPortfolioImageUrls, resolvePortfolioImagesForSave } from "@/lib/portfolioImageUrl";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const portfolio = await prisma.portfolio.findUnique({
      where: { id: Number(id) },
    });

    if (!portfolio) {
      return NextResponse.json(
        { success: false, error: "Portofolio tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, data: toPortfolioImageUrls(portfolio) },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Error fetching portfolio by ID:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data portofolio" },
      { status: 500 }
    );
  }
}

export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const body = await request.json();

    const updateData = { ...body };
    if (body.image !== undefined || Array.isArray(body.images)) {
      const existing = await prisma.portfolio.findUnique({
        where: { id: Number(id) },
        select: { image: true, images: true },
      });
      const resolved = resolvePortfolioImagesForSave(body.image, body.images, existing, id);
      if (resolved.image) updateData.image = resolved.image;
      if (resolved.images !== undefined) updateData.images = resolved.images;
    }

    const updated = await prisma.portfolio.update({
      where: { id: Number(id) },
      data: updateData,
    });

    try {
      revalidatePath("/");
      revalidatePath("/portofolio");
      revalidatePath(`/portfolio/${id}`);
      revalidatePath("/sitemap.xml");
    } catch (e) {
      console.warn("Revalidate portfolio update warning:", e);
    }

    return NextResponse.json({ success: true, data: toPortfolioImageUrls(updated) });
  } catch (error) {
    console.error("Error updating portfolio by ID:", error);
    return NextResponse.json(
      { success: false, error: "Gagal memperbarui portofolio" },
      { status: 500 }
    );
  }
}

export async function DELETE(request, { params }) {
  try {
    const { id } = await params;
    await prisma.portfolio.delete({
      where: { id: Number(id) },
    });

    try {
      revalidatePath("/");
      revalidatePath("/portofolio");
      revalidatePath(`/portfolio/${id}`);
      revalidatePath("/sitemap.xml");
    } catch (e) {
      console.warn("Revalidate portfolio delete warning:", e);
    }

    return NextResponse.json({ success: true, message: "Portofolio berhasil dihapus" });
  } catch (error) {
    console.error("Error deleting portfolio by ID:", error);
    return NextResponse.json(
      { success: false, error: "Gagal menghapus portofolio" },
      { status: 500 }
    );
  }
}
