"use client";

import { useState, useEffect } from "react";
import {
  getStoredTestimonials,
  subscribeTestimonials,
  DEFAULT_TESTIMONIALS,
} from "@/lib/testimonialStore";

function Testimonial({ initialTestimonials }) {
  const hasServerData = Array.isArray(initialTestimonials) && initialTestimonials.length > 0;
  const [testimonials, setTestimonials] = useState(() => {
    if (!hasServerData) return DEFAULT_TESTIMONIALS;
    const activeOnly = initialTestimonials.filter(
      (item) => item.status === "Aktif" || !item.status
    );
    return activeOnly.length > 0 ? activeOnly : DEFAULT_TESTIMONIALS;
  });
  const [current, setCurrent] = useState(0);
  const [mediaIndex, setMediaIndex] = useState(0);

  useEffect(() => {
    const loadActive = (allList) => {
      const list = Array.isArray(allList) ? allList : getStoredTestimonials();
      const activeOnly = list.filter(
        (item) => item.status === "Aktif" || !item.status
      );
      setTestimonials(
        activeOnly.length > 0 ? activeOnly : DEFAULT_TESTIMONIALS
      );
    };

    if (!hasServerData) {
      loadActive(getStoredTestimonials());
    }
    const unsubscribe = subscribeTestimonials((updatedList) => {
      loadActive(updatedList);
    });

    return () => unsubscribe();
  }, [hasServerData]);

  // Safe bounds check
  const activeList =
    testimonials.length > 0 ? testimonials : DEFAULT_TESTIMONIALS;
  const safeIndex = current >= activeList.length ? 0 : current;
  const currentItem = activeList[safeIndex] || activeList[0];

  const currentMedia =
    Array.isArray(currentItem?.media) && currentItem.media.length > 0
      ? currentItem.media
      : [];
  const hasMedia = currentMedia.length > 0;

  const safeMediaIndex =
    mediaIndex >= currentMedia.length ? 0 : mediaIndex;

  const next = () => {
    setCurrent((safeIndex + 1) % activeList.length);
    setMediaIndex(0);
  };

  const prev = () => {
    setCurrent(safeIndex === 0 ? activeList.length - 1 : safeIndex - 1);
    setMediaIndex(0);
  };

  if (!currentItem) return null;

  return (
    <section
      className="testimonial-section"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 540px",
      }}
    >
      <h2>Testimoni Pelanggan</h2>

      <p className="subtitle">
        Pengalaman nyata pelanggan yang telah menggunakan produk & layanan Rumah Indah Carpet
      </p>

      <div className="testimonial-card">
        <button
          className="arrow-btn"
          onClick={prev}
          aria-label="Testimoni Sebelumnya"
        >
          ❮
        </button>

        <div
          className="testimonial-grid"
          style={hasMedia ? undefined : { gridTemplateColumns: "1fr" }}
        >
          <div className="testimonial-info" style={hasMedia ? undefined : { maxWidth: "680px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "10px", flexWrap: "wrap", marginBottom: "8px" }}>
              <div className="stars">
                {"⭐".repeat(Math.max(1, Math.min(5, currentItem.rating || 5)))}
              </div>
              {(currentItem.productName || currentItem.category) && (
                <span
                  style={{
                    fontSize: "0.75rem",
                    padding: "3px 10px",
                    borderRadius: "20px",
                    background: "rgba(42, 97, 81, 0.12)",
                    color: "#2A6151",
                    fontWeight: "600",
                    border: "1px solid rgba(42, 97, 81, 0.25)",
                  }}
                >
                  {currentItem.productName || currentItem.category}
                </span>
              )}
            </div>

            <p className="testimonial-text">
              "{currentItem.text || currentItem.review}"
            </p>

            <div className="user">
              <div>
                <h4>{currentItem.name}</h4>
                <span>
                  {currentItem.role}
                  {currentItem.city ? ` • ${currentItem.city}` : ""}
                </span>
              </div>
            </div>
          </div>

          {hasMedia && (
          <div className="testimonial-media">
            {currentMedia[safeMediaIndex]?.type === "image" ? (
              <img
                src={currentMedia[safeMediaIndex].src}
                alt={`Dokumentasi Karpet - ${currentItem.name}`}
                loading="lazy"
                decoding="async"
              />
            ) : (
              <video controls preload="none" key={currentMedia[safeMediaIndex].src}>
                <source
                  src={currentMedia[safeMediaIndex].src}
                  type="video/mp4"
                />
              </video>
            )}

            {currentMedia.length > 1 && (
              <>
                <div className="media-controls">
                  <button
                    onClick={() =>
                      setMediaIndex(
                        safeMediaIndex === 0
                          ? currentMedia.length - 1
                          : safeMediaIndex - 1
                      )
                    }
                    aria-label="Media Sebelumnya"
                  >
                    ❮
                  </button>

                  <button
                    onClick={() =>
                      setMediaIndex(
                        safeMediaIndex === currentMedia.length - 1
                          ? 0
                          : safeMediaIndex + 1
                      )
                    }
                    aria-label="Media Berikutnya"
                  >
                    ❯
                  </button>
                </div>

                <div className="media-dots">
                  {currentMedia.map((_, index) => (
                    <span
                      key={index}
                      className={
                        safeMediaIndex === index ? "dot active-dot" : "dot"
                      }
                      onClick={() => setMediaIndex(index)}
                      style={{ cursor: "pointer" }}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
          )}
        </div>

        <button
          className="arrow-btn"
          onClick={next}
          aria-label="Testimoni Berikutnya"
        >
          ❯
        </button>
      </div>
    </section>
  );
}

export default Testimonial;