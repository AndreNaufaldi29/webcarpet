import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  try {
    const { id, idx } = await params;
    const portfolioId = Number(id);

    if (!Number.isInteger(portfolioId) || portfolioId <= 0) {
      return new NextResponse("Invalid portfolio ID", { status: 400 });
    }

    const portfolio = await prisma.portfolio.findUnique({
      where: { id: portfolioId },
      select: { image: true, images: true },
    });

    if (!portfolio) {
      return new NextResponse("Portfolio not found", { status: 404 });
    }

    let imgSrc = null;
    if (idx === "cover") {
      imgSrc = portfolio.image;
    } else {
      const imageIndex = Number(idx);
      if (!Number.isInteger(imageIndex) || imageIndex < 0) {
        return new NextResponse("Invalid image index", { status: 400 });
      }
      imgSrc = Array.isArray(portfolio.images) ? portfolio.images[imageIndex] : null;
    }

    if (!imgSrc || typeof imgSrc !== "string") {
      return new NextResponse("Image not found", { status: 404 });
    }

    if (imgSrc.startsWith("data:")) {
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

    if (/^https?:\/\//i.test(imgSrc)) {
      return NextResponse.redirect(imgSrc, 307);
    }

    return new NextResponse("Unsupported image source", { status: 404 });
  } catch (error) {
    console.error("Error serving portfolio image:", error);
    return new NextResponse("Failed to load image", { status: 500 });
  }
}
