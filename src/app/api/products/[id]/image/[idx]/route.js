import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { id, idx } = await params;
    const productId = Number(id);
    const imageIndex = Number(idx);

    if (!Number.isInteger(productId) || !Number.isInteger(imageIndex) || imageIndex < 0) {
      return new NextResponse("Invalid image parameters", { status: 400 });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { images: true, updatedAt: true },
    });

    if (!product || !Array.isArray(product.images) || !product.images[imageIndex]) {
      return new NextResponse("Image not found", { status: 404 });
    }

    const imgSrc = product.images[imageIndex];

    if (typeof imgSrc === "string" && imgSrc.startsWith("data:")) {
      const match = imgSrc.match(/^data:([^;,]+);base64,(.+)$/);
      if (!match) {
        return new NextResponse("Invalid data URI", { status: 400 });
      }

      const contentType = match[1] || "image/jpeg";
      const buffer = Buffer.from(match[2], "base64");
      const hasVersion = Boolean(new URL(request.url).searchParams.get("v"));

      return new NextResponse(buffer, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(buffer.length),
          "Cache-Control": hasVersion
            ? "public, max-age=31536000, s-maxage=31536000, immutable"
            : "public, max-age=60, s-maxage=120, stale-while-revalidate=300",
        },
      });
    }

    if (typeof imgSrc === "string" && /^https?:\/\//i.test(imgSrc)) {
      return NextResponse.redirect(imgSrc, 307);
    }

    return new NextResponse("Unsupported image source", { status: 404 });
  } catch (error) {
    console.error("Error serving product image:", error);
    return new NextResponse("Failed to load image", { status: 500 });
  }
}
