"use client";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";

const TestimonialForm = dynamic(() => import("./TestimonialForm"), {
  ssr: false,
  loading: () => (
    <section
      className="testimonial-form-section"
      aria-busy="true"
      style={{ minHeight: "680px" }}
    />
  ),
});

export default function LazyTestimonialForm({
  initialCategories,
  initialProducts,
}) {
  const [shouldLoad, setShouldLoad] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (shouldLoad) return;

    // Muat segera jika pengunjung langsung menuju anchor #kirim-testimoni
    if (typeof window !== "undefined" && window.location.hash === "#kirim-testimoni") {
      setShouldLoad(true);
      return;
    }

    const handleHashChange = () => {
      if (window.location.hash === "#kirim-testimoni") {
        setShouldLoad(true);
      }
    };
    window.addEventListener("hashchange", handleHashChange);

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return () => window.removeEventListener("hashchange", handleHashChange);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "450px 0px" }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, [shouldLoad]);

  return (
    <div
      ref={containerRef}
      id={shouldLoad ? undefined : "kirim-testimoni"}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 680px",
      }}
    >
      {shouldLoad ? (
        <TestimonialForm
          initialCategories={initialCategories}
          initialProducts={initialProducts}
        />
      ) : (
        <section
          className="testimonial-form-section"
          aria-hidden="true"
          style={{ minHeight: "680px" }}
        />
      )}
    </div>
  );
}
