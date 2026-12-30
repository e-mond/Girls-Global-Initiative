"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
} from "lucide-react";
import { useReducedMotion } from "framer-motion";
import type { PublicEventItem } from "@/features/content/public-content";
import { cn } from "@/lib/utils";

function statusBadge(item: PublicEventItem): {
  label: string;
  className: string;
} {
  switch (item.displayStatus) {
    case "cancelled":
      return {
        label: "Cancelled",
        className: "bg-state-error/15 text-state-error",
      };
    case "postponed":
      return {
        label: "Postponed",
        className: "bg-state-warning/20 text-brand-navy",
      };
    case "past":
      return {
        label: "Past",
        className: "bg-brand-navy/10 text-brand-navy",
      };
    default:
      return {
        label: "Upcoming",
        className: "bg-brand-sky/15 text-brand-navy",
      };
  }
}

/**
 * Responsive keyboard- and touch-friendly carousel for homepage events.
 * Honours prefers-reduced-motion and renders real CMS event metadata.
 */
export function HomeEventsCarousel({ items }: { items: PublicEventItem[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const reduceMotion = useReducedMotion();

  function scrollToIndex(nextIndex: number) {
    const clamped = Math.max(0, Math.min(nextIndex, items.length - 1));
    setActiveIndex(clamped);
    const el = scrollerRef.current;
    if (!el) return;
    const card = el.children[clamped] as HTMLElement | undefined;
    if (card) {
      el.scrollTo({
        left: card.offsetLeft,
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }
  }

  return (
    <div
      className="mt-10 space-y-5"
      role="region"
      aria-roledescription="carousel"
      aria-label="GGI events"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          scrollToIndex(activeIndex + 1);
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          scrollToIndex(activeIndex - 1);
        }
      }}
    >
      <div
        ref={scrollerRef}
        className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2 [scrollbar-width:thin]"
      >
        {items.map((item) => {
          const href = item.isPlaceholder ? "/events" : `/events/${item.slug}`;
          const badge = statusBadge(item);
          const dateLabel =
            item.displayStatus === "postponed" && item.revisedStartsOn
              ? `Revised: ${item.revisedStartsOn}`
              : item.startsOn;
          return (
            <article
              key={item.id}
              className="flex w-[86%] shrink-0 snap-start flex-col overflow-hidden rounded-[1.5rem] border border-border-default bg-bg-surface transition hover:border-brand-sky/50 sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.834rem)]"
            >
              <Link
                href={href}
                className="flex h-full flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
                aria-label={
                  item.isPlaceholder
                    ? "Browse events"
                    : `View details for ${item.title}`
                }
              >
                <div className="relative aspect-[16/10] w-full bg-blob-pink/30">
                  {item.imageSrc ? (
                    <Image
                      src={item.imageSrc}
                      alt={item.title}
                      fill
                      className="object-cover"
                      sizes="(max-width: 640px) 86vw, (max-width: 1024px) 48vw, 32vw"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-brand-navy/40">
                      <CalendarDays className="h-9 w-9" aria-hidden />
                    </div>
                  )}
                  <span
                    className={cn(
                      "absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold backdrop-blur-sm",
                      badge.className,
                    )}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-display text-lg font-bold leading-snug text-brand-navy sm:text-xl">
                    {item.title}
                  </h3>
                  <dl className="mt-3 space-y-1.5 text-xs text-text-muted">
                    {dateLabel ? (
                      <div className="flex items-center gap-1.5">
                        <dt className="sr-only">Date</dt>
                        <CalendarDays
                          className="h-3.5 w-3.5 shrink-0 text-brand-magenta"
                          aria-hidden
                        />
                        <dd>{dateLabel}</dd>
                      </div>
                    ) : null}
                    {item.endsOn ? (
                      <div className="flex items-center gap-1.5">
                        <dt className="sr-only">Time</dt>
                        <Clock
                          className="h-3.5 w-3.5 shrink-0 text-brand-sky"
                          aria-hidden
                        />
                        <dd>{item.endsOn}</dd>
                      </div>
                    ) : null}
                    {item.location ? (
                      <div className="flex items-center gap-1.5">
                        <dt className="sr-only">Location</dt>
                        <MapPin
                          className="h-3.5 w-3.5 shrink-0 text-brand-sky"
                          aria-hidden
                        />
                        <dd className="truncate">{item.location}</dd>
                      </div>
                    ) : null}
                  </dl>
                  <p className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-text-muted">
                    {item.summary}
                  </p>
                  {!item.isPlaceholder ? (
                    <span className="mt-4 inline-flex text-sm font-semibold text-brand-magenta">
                      View event details →
                    </span>
                  ) : null}
                </div>
              </Link>
            </article>
          );
        })}
      </div>

      {items.length > 1 ? (
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5" aria-label="Event slides">
            {items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Show event ${idx + 1}: ${item.title}`}
                aria-current={activeIndex === idx ? "true" : undefined}
                onClick={() => scrollToIndex(idx)}
                className={cn(
                  "h-2.5 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky",
                  activeIndex === idx
                    ? "w-6 bg-brand-magenta"
                    : "w-2.5 bg-brand-navy/25 hover:bg-brand-navy/45",
                )}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous event"
              disabled={activeIndex === 0}
              onClick={() => scrollToIndex(activeIndex - 1)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border-default bg-bg-surface text-brand-navy hover:border-brand-navy/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Next event"
              disabled={activeIndex >= items.length - 1}
              onClick={() => scrollToIndex(activeIndex + 1)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand-navy text-white hover:bg-brand-navy/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
