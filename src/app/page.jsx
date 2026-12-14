import dynamic from "next/dynamic";
import HeroSearch from "../components/HeroSearch";
import Category from "../components/Category";
import FeaturedCollection from "../components/FeaturedCollection";
import LatestArrival from "../components/LatestArrival";
import LazyTestimonialForm from "../components/LazyTestimonialForm";
import { SpeedInsights } from "@vercel/speed-insights/next";
import prisma from "@/lib/prisma";
import { DEFAULT_SETTINGS } from "@/lib/settingsStore";
import { DEFAULT_SLIDES, DEFAULT_CAROUSEL_SETTINGS } from "@/lib/carouselStore";
import { DEFAULT_CATEGORIES } from "@/lib/categoryStore";
import { DEFAULT_PRODUCTS } from "@/lib/productStore";
import { DEFAULT_TESTIMONIALS } from "@/lib/testimonialStore";
import { computeCategoryProductCount } from "@/lib/categorySync";
import { toProductImageUrls } from "@/lib/productImageUrl";

const Testimonial = dynamic(() => import("../components/Testimonial"), {
  ssr: true,
});

export const revalidate = 180;

export async function generateMetadata() {
  let settings = DEFAULT_SETTINGS;

  try {
    const dbSetting = await prisma.setting.findUnique({
      where: { id: 1 },
    });
    if (dbSetting) {
      settings = { ...DEFAULT_SETTINGS, ...dbSetting };
    }
  } catch (e) {
    // Gunakan fallback default jika database offline saat build
  }

  const title =
    settings.metaTitle ||
    `${settings.companyName} - Produsen & Toko Karpet Masjid & Hotel Premium`;
  const description =
    settings.metaDescription || settings.description;
  const keywords = settings.metaKeywords
    ? settings.metaKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    : [];
  const imageUrl =
    settings.ogImage ||
    "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200";

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: "/",
      languages: {
        "id-ID": "/",
      },
    },
    openGraph: {
      title,
      description,
      url: "/",
      siteName: settings.companyName,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: settings.companyName,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

async function getHomeInitialData() {
  let slides = DEFAULT_SLIDES;
  let carouselSettings = DEFAULT_CAROUSEL_SETTINGS;
  let categories = DEFAULT_CATEGORIES;
  let products = DEFAULT_PRODUCTS;
  let testimonials = DEFAULT_TESTIMONIALS;

  try {
    const [dbSlides, dbCategories, dbProducts, dbTestimonials, dbSetting] =
      await Promise.all([
        prisma.heroSlide
          .findMany({
            where: { status: { not: "Nonaktif" } },
            orderBy: [{ order: "asc" }, { id: "asc" }],
          })
          .catch(() => null),
        prisma.category
          .findMany({
            where: { status: { not: "Nonaktif" } },
            orderBy: { id: "asc" },
          })
          .catch(() => null),
        prisma.product
          .findMany({
            where: { status: { not: "Nonaktif" } },
            orderBy: { id: "asc" },
          })
          .catch(() => null),
        prisma.testimonial
          .findMany({
            where: { status: "Aktif" },
            orderBy: { id: "desc" },
          })
          .catch(() => null),
        prisma.setting
          .findUnique({
            where: { id: 1 },
            select: { carouselAutoplay: true, carouselInterval: true },
          })
          .catch(() => null),
      ]);

    if (Array.isArray(dbSlides) && dbSlides.length > 0) {
      slides = dbSlides.map(({ createdAt, updatedAt, ...rest }) => rest);
    }

    if (dbSetting) {
      carouselSettings = {
        ...DEFAULT_CAROUSEL_SETTINGS,
        autoplay: dbSetting.carouselAutoplay ?? true,
        interval: dbSetting.carouselInterval ?? 6500,
      };
    }

    if (Array.isArray(dbCategories) && dbCategories.length > 0) {
      const validCategoryIds = new Set(dbCategories.map((c) => c.id));
      const productsForCount = Array.isArray(dbProducts) ? dbProducts : [];
      categories = dbCategories.map(({ createdAt, updatedAt, ...rest }) => {
        const count = computeCategoryProductCount(rest, productsForCount, validCategoryIds);
        return {
          ...rest,
          products: count,
          productsCount: count,
        };
      });
    }

    if (Array.isArray(dbProducts) && dbProducts.length > 0) {
      products = dbProducts.map(({ createdAt, updatedAt, ...rest }) =>
        toProductImageUrls(rest, { coverOnly: true })
      );
    }

    if (Array.isArray(dbTestimonials) && dbTestimonials.length > 0) {
      testimonials = dbTestimonials.map(({ createdAt, updatedAt, ...rest }) => rest);
    }
  } catch (e) {
    // Gunakan fallback data default jika database sedang offline saat build
  }

  return { slides, carouselSettings, categories, products, testimonials };
}

export default async function HomePage() {
  const { slides, carouselSettings, categories, products, testimonials } =
    await getHomeInitialData();

  return (
    <>
      <SpeedInsights />
      <HeroSearch
        initialSlides={slides}
        initialCarouselSettings={carouselSettings}
        initialCategories={categories}
        initialProducts={products}
      />
      <Category initialCategories={categories} />
      <FeaturedCollection
        initialProducts={products}
        initialTestimonials={testimonials}
      />
      <LatestArrival
        initialProducts={products}
        initialTestimonials={testimonials}
      />
      <Testimonial initialTestimonials={testimonials} />
      <LazyTestimonialForm
        initialCategories={categories.map(({ id, name, status }) => ({ id, name, status }))}
        initialProducts={products.map(({ id, name, category, status }) => ({ id, name, category, status }))}
      />
    </>
  );
}
