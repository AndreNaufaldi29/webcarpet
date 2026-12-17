import { NextResponse } from "next/server";
import { queryPgWithRetry } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const globalCache = globalThis;
const imageMemCache =
  globalCache.__portfolioImgCache || (globalCache.__portfolioImgCache = new Map());
const inFlightFetches =
  globalCache.__portfolioImgInFlight || (globalCache.__portfolioImgInFlight = new Map());

const MAX_CACHE_ENTRIES = 40;
const UNVERSIONED_TTL_MS = 60 * 1000;

function setMemCache(key, entry) {
  if (imageMemCache.has(key)) {
    imageMemCache.delete(key);
  } else if (imageMemCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = imageMemCache.keys().next().value;
    if (oldestKey) imageMemCache.delete(oldestKey);
  }
  imageMemCache.set(key, entry);
}

async function fetchPortfolioImageEntry(portfolioId, idx) {
  let result;
  if (idx === "cover") {
    result = await queryPgWithRetry(
      "SELECT image AS img FROM portfolios WHERE id = $1 LIMIT 1",
      [portfolioId]
    );
  } else {
    const imageIndex = Number(idx);
    result = await queryPgWithRetry(
      "SELECT images[$2] AS img FROM portfolios WHERE id = $1 LIMIT 1",
      [portfolioId, imageIndex + 1]
    );
  }

  const imgSrc = result.rows?.[0]?.img;
  if (!imgSrc || typeof imgSrc !== "string") {
    return { kind: "not_found" };
  }

  if (imgSrc.startsWith("data:")) {
    const match = imgSrc.match(/^data:([^;,]+);base64,(.+)$/);
    if (!match) {
      return { kind: "invalid" };
    }
    const contentType = match[1] || "image/jpeg";
    const buffer = Buffer.from(match[2], "base64");
    return { kind: "buffer", contentType, buffer, storedAt: Date.now() };
  }

  if (/^https?:\/\//i.test(imgSrc)) {
    return { kind: "redirect", url: imgSrc, storedAt: Date.now() };
  }

  return { kind: "not_found" };
}

export async function GET(request, { params }) {
  try {
    const { id, idx } = await params;
    const portfolioId = Number(id);

    if (!Number.isInteger(portfolioId) || portfolioId <= 0) {
      return new NextResponse("Invalid portfolio ID", { status: 400 });
    }

    if (idx !== "cover") {
      const imageIndex = Number(idx);
      if (!Number.isInteger(imageIndex) || imageIndex < 0) {
        return new NextResponse("Invalid image index", { status: 400 });
      }
    }

    const version = new URL(request.url).searchParams.get("v") || "";
    const hasVersion = Boolean(version);
    const cacheKey = `${portfolioId}:${idx}:${version || "unversioned"}`;

    let entry = imageMemCache.get(cacheKey);
    if (entry && !hasVersion && Date.now() - entry.storedAt > UNVERSIONED_TTL_MS) {
      imageMemCache.delete(cacheKey);
      entry = undefined;
    }

    if (!entry) {
      let pending = inFlightFetches.get(cacheKey);
      if (!pending) {
        pending = fetchPortfolioImageEntry(portfolioId, idx)
          .then((res) => {
            if (res.kind === "buffer" || res.kind === "redirect") {
              setMemCache(cacheKey, res);
            }
            return res;
          })
          .finally(() => {
            inFlightFetches.delete(cacheKey);
          });
        inFlightFetches.set(cacheKey, pending);
      }
      entry = await pending;
    }

    if (entry.kind === "buffer") {
      return new NextResponse(entry.buffer, {
        status: 200,
        headers: {
          "Content-Type": entry.contentType,
          "Content-Length": String(entry.buffer.length),
          "Cache-Control": hasVersion
            ? "public, max-age=31536000, s-maxage=31536000, immutable"
            : "public, max-age=60, s-maxage=120, stale-while-revalidate=300",
        },
      });
    }

    if (entry.kind === "redirect") {
      return NextResponse.redirect(entry.url, 307);
    }

    if (entry.kind === "invalid") {
      return new NextResponse("Invalid data URI", { status: 400 });
    }

    return new NextResponse("Image not found", { status: 404 });
  } catch (error) {
    console.error("Error serving portfolio image:", error);
    return new NextResponse("Failed to load image", { status: 500 });
  }
}
