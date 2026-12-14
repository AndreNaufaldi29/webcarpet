"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import Link from "next/link";
import { FiArrowRight, FiStar } from "react-icons/fi";
import {
  getStoredProducts,
  subscribeProducts,
  syncProductsFromDatabase,
  calculateProductRatingFromTestimonials,
  DEFAULT_PRODUCTS,
} from "@/lib/productStore";
import {
  getStoredTestimonials,
  subscribeTestimonials,
  syncTestimonialsFromDatabase,
} from "@/lib/testimonialStore";

function FeaturedCollection({ initialProducts, initialTestimonials }) {
  const hasServerProducts = Array.isArray(initialProducts) && initialProducts.length > 0;
  const hasServerTestimonials = Array.isArray(initialTestimonials);
  const [products, setProducts] = useState(
    hasServerProducts ? initialProducts : DEFAULT_PRODUCTS
  );
  const [testimonials, setTestimonials] = useState(
    hasServerTestimonials ? initialTestimonials : []
  );

  useEffect(() => {
    if (!hasServerProducts) {
      setProducts(getStoredProducts());
      syncProductsFromDatabase().then((dbProducts) => {
        if (Array.isArray(dbProducts) && dbProducts.length > 0) {
          setProducts(dbProducts);
        }
      });
    }

    if (!hasServerTestimonials) {
      setTestimonials(getStoredTestimonials());
      syncTestimonialsFromDatabase().then((dbTestimonials) => {
        if (Array.isArray(dbTestimonials) && dbTestimonials.length > 0) {
          setTestimonials(dbTestimonials);
        }
      });
    }

    // Realtime subscriptions
    const unsubscribeProducts = subscribeProducts((updated) => {
      setProducts(updated);
    });

    const unsubscribeTestimonials = subscribeTestimonials((updated) => {
      setTestimonials(updated);
    });

    return () => {
      unsubscribeProducts();
      unsubscribeTestimonials();
    };
  }, [hasServerProducts, hasServerTestimonials]);

  // Filter products: prioritized by isFeatured === true, fallback to active products
  const activeProducts = products.filter((p) => p.status !== "Nonaktif");
  const featuredOnly = activeProducts.filter((p) => Boolean(p.isFeatured));
  const displayCollections = featuredOnly.length > 0 ? featuredOnly : activeProducts.slice(0, 4);

  return (
    <section
      className="featured-section"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 680px",
      }}
    >
      <div className="featured-header">
        <span className="section-badge animate-badge-pop">
          <span>KOLEKSI UNGGULAN</span>
        </span>

        <h2>
          Produk Terbaik Pilihan Pelanggan Rumah Indah Carpet
        </h2>

        <p>
          Berbagai koleksi karpet berkualitas tinggi yang telah dipercaya oleh ribuan pengurus masjid, hotel, dan kantor di seluruh Indonesia.
        </p>
      </div>

      <div className="featured-grid">
        {displayCollections.map((item, index) => {
          const coverImage =
            (Array.isArray(item.images) && item.images[0]) ||
            item.image ||
            "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=600";

          const ratingData = calculateProductRatingFromTestimonials(item, testimonials);
          const reviewCount = ratingData.reviews;
          const avgRating = ratingData.rating;

          return (
            <div
              className="featured-card"
              key={item.id || index}
              style={{ animationDelay: `${index * 0.08}s` }}
            >
              <div className="featured-image">
                <Image
                  src={coverImage}
                  alt={item.name}
                  fill
                  unoptimized={typeof coverImage === "string" && coverImage.startsWith("/api/")}
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
                  quality={75}
                  loading="lazy"
                  style={{ objectFit: "cover" }}
                />
              </div>

              <div className="featured-content">
                <h3>{item.name}</h3>

                <div className="catalog-card-rating" style={{ marginBottom: "12px" }}>
                  <div className="catalog-stars">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <FiStar
                        key={s}
                        className="star-icon-sm"
                        fill={reviewCount > 0 && s <= Math.round(avgRating) ? "#f59e0b" : "none"}
                        color={reviewCount > 0 && s <= Math.round(avgRating) ? "#f59e0b" : "#cbd5e1"}
                        size={13}
                      />
                    ))}
                  </div>
                  {reviewCount > 0 ? (
                    <>
                      <span className="catalog-rating-score">{avgRating.toFixed(1)}</span>
                      <span className="catalog-reviews-count">({reviewCount} Ulasan)</span>
                    </>
                  ) : (
                    <span className="catalog-reviews-count" style={{ fontStyle: "italic", opacity: 0.85 }}>
                      Belum ada ulasan
                    </span>
                  )}
                </div>

                <p>{item.description || "Koleksi karpet premium berkualitas tinggi dengan material terbaik."}</p>

                <Link
                  href={`/product/${item.id}`}
                  className="featured-btn"
                >
                  <span>Lihat Produk</span>
                  <FiArrowRight />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default FeaturedCollection;
