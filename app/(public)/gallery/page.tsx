import Link from "next/link";
import { Camera, MapPin, Users } from "lucide-react";
import { GalleryArchive } from "@/components/gallery/gallery-archive";
import {
  ContentSection,
  CtaBand,
} from "@/components/layout/content-section";
import {
  IconFeatureGrid,
  PhotoBand,
} from "@/components/layout/editorial";
import { PageHeroPhoto } from "@/components/layout/public-page-intro";
import { PAGE_SEO } from "@/content/page-seo";
import { getPublicGalleryItems } from "@/features/content/public-content";
import { buildPageMetadata } from "@/lib/seo/page-metadata";

export const metadata = buildPageMetadata({
  title: PAGE_SEO.gallery.title,
  description: PAGE_SEO.gallery.description,
  path: "/gallery",
});

export default async function GalleryPage() {
  const items = await getPublicGalleryItems();
  const showingPlaceholders = items.every((item) => item.isPlaceholder);

  return (
    <>
      <PageHeroPhoto
        breadcrumb="Gallery"
        badge="Gallery"
        meta="Visual archive · Dignity first"
        title="Moments from the work with girls."
        description="A visual archive of school engagement, health outreach, mentorship circles, and community gatherings."
        imageSrc="/home/community-1.jpg?v=20261026"
        imageAlt="Two schoolgirls reading a book together outdoors in Ghana"
        ctas={[
          { href: "/communities", label: "Communities", variant: "secondary" },
          { href: "/partner", label: "Invite GGI", variant: "onDark" },
        ]}
      />

      <ContentSection
        eyebrow="How we photograph"
        title="Images that honour girls and communities."
        tone="surface"
      >
        <IconFeatureGrid
          items={[
            {
              title: "Field truth",
              body: "Moments from outreach, learning and celebration — not staged hardship.",
              icon: Camera,
            },
            {
              title: "Place with care",
              body: "Locations appear when GGI documents them; we never invent maps or counts.",
              icon: MapPin,
            },
            {
              title: "Shared story",
              body: "Gallery grows as partners and communities invite GGI in.",
              icon: Users,
            },
          ]}
        />
      </ContentSection>

      <ContentSection
        eyebrow="Visual archive"
        title="A living gallery of GGI's community work."
        description={
          showingPlaceholders
            ? "Programme photographs will appear here as they are published. Select any photograph to view it in full."
            : "Moments from GGI school visits, health programmes and community gatherings. Select any photograph to view it in full."
        }
        tone="cream"
      >
        <GalleryArchive
          items={items}
          showingPlaceholders={showingPlaceholders}
        />
        <p className="mt-8 text-sm text-text-muted">
          Explore community context on{" "}
          <Link
            href="/communities"
            className="font-semibold text-brand-sky hover:underline"
          >
            Communities
          </Link>{" "}
          or invite GGI via{" "}
          <Link
            href="/partner"
            className="font-semibold text-brand-sky hover:underline"
          >
            Partner
          </Link>
          .
        </p>
      </ContentSection>

      <PhotoBand
        src="/our-story/journey.jpg?v=20261026"
        alt="Schoolchildren gathering for a tree-planting activity in Ghana"
      />

      <CtaBand
        title="Share a community invitation."
        primary={{ href: "/partner", label: "Partner with us" }}
        secondary={{ href: "/contact", label: "Contact GGI" }}
      />
    </>
  );
}
