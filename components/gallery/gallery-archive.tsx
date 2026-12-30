"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  MapPin,
  X,
} from "lucide-react";
import type { PublicGalleryItem } from "@/features/content/public-content";
import { cn } from "@/lib/utils";

type GalleryArchiveProps = {
  items: PublicGalleryItem[];
  showingPlaceholders: boolean;
};

/**
 * Editorial masonry gallery with dynamic category filtering and an accessible
 * keyboard/touch lightbox. Preserves natural portrait and landscape ratios.
 */
export function GalleryArchive({
  items,
  showingPlaceholders,
}: GalleryArchiveProps) {
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const item of items) {
      const tag = item.badge?.trim();
      if (tag && !seen.has(tag.toLowerCase())) {
        seen.add(tag.toLowerCase());
        list.push(tag);
      }
    }
    return list;
  }, [items]);

  const filteredItems = useMemo(() => {
    if (activeCategory === "All") return items;
    const needle = activeCategory.toLowerCase();
    return items.filter(
      (item) => (item.badge ?? "").trim().toLowerCase() === needle,
    );
  }, [items, activeCategory]);

  const activeItem =
    lightboxIndex !== null && lightboxIndex >= 0 && lightboxIndex < filteredItems.length
      ? filteredItems[lightboxIndex]
      : null;

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  const showPrev = useCallback(() => {
    setLightboxIndex((current) => {
      if (current === null || filteredItems.length === 0) return null;
      return (current - 1 + filteredItems.length) % filteredItems.length;
    });
  }, [filteredItems.length]);

  const showNext = useCallback(() => {
    setLightboxIndex((current) => {
      if (current === null || filteredItems.length === 0) return null;
      return (current + 1) % filteredItems.length;
    });
  }, [filteredItems.length]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeLightbox();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        showPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        showNext();
      } else if (event.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxIndex, closeLightbox, showPrev, showNext]);

  if (items.length === 0) {
    return (
      <div className="rounded-[1.5rem] border border-border-default bg-bg-surface p-8 text-center">
        <p className="font-display text-lg font-bold text-brand-navy">
          No gallery photographs published yet.
        </p>
        <p className="mt-2 text-sm text-text-muted">
          Programme and community photographs will appear here once published by
          the GGI team.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {showingPlaceholders ? (
        <p className="rounded-xl border border-brand-sky/30 bg-bg-surface px-4 py-3 text-xs text-text-muted">
          Showing illustrative programme moments. Staff-published photographs
          from the CMS will appear here automatically.
        </p>
      ) : null}

      {categories.length > 0 ? (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter gallery by category"
        >
          <button
            type="button"
            onClick={() => {
              setActiveCategory("All");
              setLightboxIndex(null);
            }}
            aria-pressed={activeCategory === "All"}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky",
              activeCategory === "All"
                ? "bg-brand-navy text-white"
                : "border border-border-default bg-bg-surface text-brand-navy hover:border-brand-navy/40",
            )}
          >
            All ({items.length})
          </button>
          {categories.map((category) => {
            const count = items.filter(
              (item) =>
                (item.badge ?? "").trim().toLowerCase() ===
                category.toLowerCase(),
            ).length;
            const selected =
              activeCategory.toLowerCase() === category.toLowerCase();
            return (
              <button
                key={category}
                type="button"
                onClick={() => {
                  setActiveCategory(category);
                  setLightboxIndex(null);
                }}
                aria-pressed={selected}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky",
                  selected
                    ? "bg-brand-magenta text-white"
                    : "border border-border-default bg-bg-surface text-brand-navy hover:border-brand-navy/40",
                )}
              >
                {category} ({count})
              </button>
            );
          })}
        </div>
      ) : null}

      {filteredItems.length === 0 ? (
        <div className="rounded-[1.5rem] border border-border-default bg-bg-surface p-8 text-center">
          <p className="font-display text-lg font-bold text-brand-navy">
            No photographs match “{activeCategory}”.
          </p>
          <button
            type="button"
            onClick={() => setActiveCategory("All")}
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand-navy px-5 text-sm font-semibold text-white hover:bg-brand-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
          >
            Show all photographs
          </button>
        </div>
      ) : (
        <ul className="columns-1 gap-6 space-y-6 sm:columns-2 lg:columns-3">
          {filteredItems.map((item, index) => (
            <li key={item.id} className="break-inside-avoid">
              <figure className="group overflow-hidden rounded-[1.25rem] border border-border-default/80 bg-bg-surface transition hover:border-brand-sky/50">
                <button
                  type="button"
                  onClick={(event) => {
                    triggerRef.current = event.currentTarget;
                    setLightboxIndex(index);
                  }}
                  aria-label={`View larger photograph: ${item.title}`}
                  className="relative block w-full cursor-zoom-in overflow-hidden bg-brand-navy/5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-sky"
                >
                  {brokenIds[item.id] ? (
                    <div className="flex aspect-[4/3] w-full items-center justify-center bg-bg-base p-6 text-center text-xs text-text-muted">
                      Photograph unavailable
                    </div>
                  ) : (
                    <Image
                      src={item.imageSrc}
                      alt={item.caption || item.title}
                      width={1200}
                      height={900}
                      className="block h-auto w-full transition duration-500 group-hover:scale-[1.02]"
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      onError={() =>
                        setBrokenIds((prev) => ({ ...prev, [item.id]: true }))
                      }
                    />
                  )}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute bottom-3 right-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-navy/80 text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    <Expand className="h-4 w-4" />
                  </span>
                </button>
                <figcaption className="p-4 sm:p-5">
                  {item.badge ? (
                    <span className="inline-block rounded-full bg-blob-sky/60 px-2.5 py-0.5 text-[11px] font-semibold text-brand-navy">
                      {item.badge}
                    </span>
                  ) : null}
                  <h2 className="mt-2 font-display text-base font-bold leading-snug text-brand-navy sm:text-lg">
                    {item.title}
                  </h2>
                  {item.caption ? (
                    <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
                      {item.caption}
                    </p>
                  ) : null}
                  {item.location ? (
                    <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-sky" aria-hidden />
                      {item.location}
                    </p>
                  ) : null}
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}

      {activeItem && lightboxIndex !== null ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-lightbox-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-navy/92 p-3 sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeLightbox();
          }}
        >
          <div
            ref={dialogRef}
            className="relative flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-[1.5rem] bg-bg-surface shadow-xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border-default px-4 py-3 sm:px-6">
              <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                Photograph {lightboxIndex + 1} of {filteredItems.length}
              </p>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeLightbox}
                aria-label="Close photograph viewer"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border-default text-brand-navy hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div className="relative h-[52vh] w-full bg-brand-navy/95 sm:h-[62vh]">
              <Image
                src={activeItem.imageSrc}
                alt={activeItem.caption || activeItem.title}
                fill
                className="object-contain p-3 sm:p-6"
                sizes="95vw"
                priority
              />
            </div>

            <div className="flex flex-col gap-4 border-t border-border-default bg-bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {activeItem.badge ? (
                    <span className="rounded-full bg-blob-sky/60 px-2.5 py-0.5 text-[11px] font-semibold text-brand-navy">
                      {activeItem.badge}
                    </span>
                  ) : null}
                  {activeItem.location ? (
                    <span className="inline-flex items-center gap-1 text-xs text-text-muted">
                      <MapPin className="h-3.5 w-3.5 text-brand-sky" aria-hidden />
                      {activeItem.location}
                    </span>
                  ) : null}
                </div>
                <h3
                  id="gallery-lightbox-title"
                  className="mt-1 font-display text-lg font-bold text-brand-navy"
                >
                  {activeItem.title}
                </h3>
                {activeItem.caption ? (
                  <p className="mt-1 text-sm text-text-muted">
                    {activeItem.caption}
                  </p>
                ) : null}
              </div>

              {filteredItems.length > 1 ? (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={showPrev}
                    aria-label="Previous photograph"
                    className="inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full border border-border-default px-4 text-sm font-semibold text-brand-navy hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                    <span className="sr-only sm:not-sr-only">Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={showNext}
                    aria-label="Next photograph"
                    className="inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full bg-brand-navy px-4 text-sm font-semibold text-white hover:bg-brand-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
                  >
                    <span className="sr-only sm:not-sr-only">Next</span>
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
