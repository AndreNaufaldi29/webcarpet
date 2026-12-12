"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function ScrollReveal() {
  const pathname = usePathname();

  useEffect(() => {
    let observer = null;
    let cancelled = false;

    const initReveal = () => {
      if (cancelled || typeof IntersectionObserver === "undefined") return;

      const targetSelectors = [
        ".reveal-on-scroll",
        "[data-reveal]",
        ".section-header",
        ".catalog-header",
        ".portfolio-header",
        ".branch-header",
        ".category-card",
        ".featured-card",
        ".arrival-card",
        ".catalog-card",
        ".portfolio-card",
        ".branch-card",
        ".stat-card",
        ".branch-map",
        ".testimonial-section",
        ".testimonial-form-section",
        ".product-detail-card",
        ".portfolio-detail-grid",
      ];

      const elements = Array.from(
        document.querySelectorAll(targetSelectors.join(", "))
      );
      if (elements.length === 0) return;

      // Batch DOM reads first to prevent layout thrashing & skip above-the-fold elements
      const viewportHeight = window.innerHeight || 900;
      const belowFoldElements = elements.filter(
        (el) => el.getBoundingClientRect().top >= viewportHeight * 0.95
      );

      if (belowFoldElements.length === 0) return;

      observer = new IntersectionObserver(
        (entries, obs) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("revealed");
              obs.unobserve(entry.target);
            }
          });
        },
        {
          root: null,
          rootMargin: "0px 0px -40px 0px",
          threshold: 0.08,
        }
      );

      // Batch DOM writes after all reads are complete
      belowFoldElements.forEach((el, index) => {
        el.classList.add("reveal-init");
        el.style.setProperty("--stagger-delay", `${(index % 6) * 0.08}s`);
        observer.observe(el);
      });
    };

    const scheduleId =
      typeof window.requestIdleCallback === "function"
        ? window.requestIdleCallback(initReveal, { timeout: 600 })
        : window.setTimeout(initReveal, 120);

    return () => {
      cancelled = true;
      if (typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(scheduleId);
      } else {
        window.clearTimeout(scheduleId);
      }
      if (observer) observer.disconnect();
    };
  }, [pathname]);

  return null;
}
