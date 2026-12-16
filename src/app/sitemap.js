import prisma from "@/lib/prisma";

export default async function sitemap() {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL || "https://webcarpet-p2id.vercel.app";

  let products = [];
  let portfolios = [];
  let articles = [];

  try {
    const dbProducts = await prisma.product.findMany({
      where: { status: { not: "Nonaktif" } },
      select: { id: true, updatedAt: true },
    });
    if (Array.isArray(dbProducts)) {
      products = dbProducts;
    }
  } catch (e) {
    // Abaikan jika database offline saat build
  }

  try {
    const dbPortfolios = await prisma.portfolio.findMany({
      select: { id: true, updatedAt: true },
    });
    if (Array.isArray(dbPortfolios)) {
      portfolios = dbPortfolios;
    }
  } catch (e) {
    // Abaikan jika database offline saat build
  }

  try {
    const dbArticles = await prisma.article.findMany({
      where: { status: { notIn: ["Draf", "Arsip"] } },
      select: { slug: true, updatedAt: true },
    });
    if (Array.isArray(dbArticles)) {
      articles = dbArticles;
    }
  } catch (e) {
    // Abaikan jika database offline saat build
  }

  const staticRoutes = [
    {
      url: `${baseUrl}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/catalog`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/portofolio`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/cabang`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];

  const productRoutes = products.map((item) => ({
    url: `${baseUrl}/product/${item.id}`,
    lastModified: item.updatedAt ? new Date(item.updatedAt) : new Date(),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const portfolioRoutes = portfolios.map((item) => ({
    url: `${baseUrl}/portfolio/${item.id}`,
    lastModified: item.updatedAt ? new Date(item.updatedAt) : new Date(),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const blogRoutes = articles.map((art) => ({
    url: `${baseUrl}/blog/${art.slug}`,
    lastModified: art.updatedAt ? new Date(art.updatedAt) : new Date(),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [
    ...staticRoutes,
    ...productRoutes,
    ...portfolioRoutes,
    ...blogRoutes,
  ];
}
