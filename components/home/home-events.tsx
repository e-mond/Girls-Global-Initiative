import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HomeEventsCarousel } from "@/components/home/home-events-carousel";
import { Reveal } from "@/components/motion/reveal";
import { getPublicEvents } from "@/features/content/public-content";

/** Homepage events section fed by published CMS events (with Africa/Accra lifecycle). */
export async function HomeEvents() {
  const all = await getPublicEvents(6);
  // Prioritise upcoming and postponed events first, followed by recent/past.
  const ordered = [...all].sort((a, b) => {
    const rank = (status: string) =>
      status === "upcoming"
        ? 0
        : status === "postponed"
          ? 1
          : status === "past"
            ? 2
            : 3;
    return rank(a.displayStatus) - rank(b.displayStatus);
  });

  return (
    <section className="bg-blob-sky/30 px-4 py-16 lg:px-6 lg:py-20">
      <div className="mx-auto max-w-6xl">
        <Reveal className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-brand-magenta">
              Events
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-brand-navy sm:text-4xl">
              Invitations and outreach.
            </h2>
          </div>
          <Link
            href="/events"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-sky hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
          >
            See All Events
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Reveal>

        {ordered.length === 0 ? (
          <p className="mt-8 rounded-[1.5rem] border border-dashed border-border-default bg-bg-surface p-8 text-sm text-text-muted">
            No events are listed yet. Check back soon or invite GGI to your
            school or community.
          </p>
        ) : (
          <HomeEventsCarousel items={ordered} />
        )}
      </div>
    </section>
  );
}
