import Image from "next/image";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { getPublicGalleryItems } from "@/features/content/public-content";

/**
 * Curated homepage gallery preview connected to live published gallery items.
 * Preserves natural portrait and landscape aspect ratios without distortion.
 */
export async function HomeGallery() {
  const all = await getPublicGalleryItems();
  const featured = all.slice(0, 4);

  if (featured.length === 0) return null;

  return (
    <section className="bg-bg-surface px-4 py-16 lg:px-6 lg:py-20">
      <div className="mx-auto max-w-6xl">
        <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-brand-magenta">
              Gallery
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-brand-navy sm:text-4xl">
              Moments from the field.
            </h2>
          </div>
          <Link
            href="/gallery"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-sky hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
          >
            View Full Gallery
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Reveal>

        <div className="mt-10 columns-1 gap-5 space-y-5 sm:columns-2 lg:columns-4">
          {featured.map((item) => (
            <figure
              key={item.id}
              className="break-inside-avoid overflow-hidden rounded-[1.25rem] border border-border-default bg-bg-base transition hover:border-brand-sky/50"
            >
              <Link
                href="/gallery"
                className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
                aria-label={`View ${item.title} in the full gallery`}
              >
                <Image
                  src={item.imageSrc}
                  alt={item.caption || item.title}
                  width={1200}
                  height={900}
                  className="block h-auto w-full"
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                />
                <figcaption className="p-4">
                  {item.badge ? (
                    <span className="inline-block rounded-full bg-blob-sky/60 px-2.5 py-0.5 text-[11px] font-semibold text-brand-navy">
                      {item.badge}
                    </span>
                  ) : null}
                  <h3 className="mt-1.5 font-display text-base font-bold leading-snug text-brand-navy">
                    {item.title}
                  </h3>
                  {item.caption ? (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-text-muted">
                      {item.caption}
                    </p>
                  ) : null}
                  {item.location ? (
                    <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-text-muted">
                      <MapPin className="h-3 w-3 text-brand-sky" aria-hidden />
                      {item.location}
                    </p>
                  ) : null}
                </figcaption>
              </Link>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
