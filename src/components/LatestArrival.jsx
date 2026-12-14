"use client";

import Image from "next/image";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  FiArrowRight,
  FiGrid,
  FiStar,
} from "react-icons/fi";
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

function LatestArrival({ initialProducts, initialTestimonials }) {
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

  // Filter products: prioritized by isNew === true, fallback to latest active products
  const activeProducts = products.filter((p) => p.status !== "Nonaktif");
  const newArrivalsOnly = activeProducts.filter((p) => Boolean(p.isNew));
  const displayProducts = newArrivalsOnly.length > 0 ? newArrivalsOnly : activeProducts.slice(0, 3);

  return (
    <section
      className="arrival-section"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 720px",
      }}
    >
      <div className="arrival-header">
        <span className="section-badge animate-badge-pop">
          <span>PRODUK TERBARU</span>
        </span>

        <h2>
          Karpet Premium Untuk Berbagai Kebutuhan
        </h2>

        <p>
          Temukan koleksi karpet terbaru dengan kualitas terbaik untuk masjid, hotel, kantor maupun rumah.
        </p>
      </div>

      <div className="arrival-grid">
        {displayProducts.map((item, index) => {
          const coverImage =
            (Array.isArray(item.images) && item.images[0]) ||
            item.image ||
            "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=600";

          const ratingData = calculateProductRatingFromTestimonials(item, testimonials);
          const reviewCount = ratingData.reviews;
          const avgRating = ratingData.rating;

          return (
            <div
              className="arrival-card"
              key={item.id || index}
              style={{ animationDelay: `${index * 0.08}s` }}
            >
              <div className="arrival-image">
                <Image
                  src={coverImage}
                  alt={item.name}
                  fill
                  unoptimized={typeof coverImage === "string" && coverImage.startsWith("/api/")}
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  quality={75}
                  loading="lazy"
                  style={{ objectFit: "cover" }}
                />

                <span className="arrival-badge">
                  {item.category}
                </span>
              </div>

              <div className="arrival-card-body">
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

                <p>{item.description || "Karpet dengan kualitas terbaik untuk masjid, hotel, kantor, dan hunian."}</p>

                <Link
                  href={`/product/${item.id}`}
                  className="arrival-btn"
                >
                  <span>Lihat Produk</span>
                  <FiArrowRight />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      <div className="arrival-footer">
        <Link
          href="/catalog"
          className="catalog-btn"
        >
          <FiGrid />
          <span>Lihat Semua Produk</span>
        </Link>
      </div>
    </section>
  );
}

export default LatestArrival;
