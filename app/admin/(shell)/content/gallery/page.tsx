import { ContentEntityManager } from "@/components/admin/content-entity-manager";

export default function AdminGalleryPage() {
  return (
    <ContentEntityManager
      entity="gallery_items"
      title="Gallery"
      description="Community gallery items. Upload an image file, add descriptive alt/caption text, assign a category badge, and set sort order."
      fields={[
        {
          name: "title",
          label: "Title",
          required: true,
          placeholder: "e.g. Mentoring circle",
        },
        {
          name: "caption",
          label: "Caption & alt description",
          type: "textarea",
          placeholder:
            "Describe what is happening in the photograph (used as accessible alt text and caption).",
        },
        {
          name: "location",
          label: "Location",
          placeholder: "Community or region (e.g. Enchi, Western North Region)",
        },
        {
          name: "imageUrl",
          label: "Image",
          type: "image",
          required: true,
          description:
            "Required gallery image (JPEG, PNG, WebP or GIF, max 5MB).",
        },
        {
          name: "badge",
          label: "Category / Badge",
          placeholder: "e.g. Community Outreach",
          description:
            "Used for public gallery filtering. Suggested: Events, Programmes, Community Outreach, Girls' Empowerment, Health & Wellbeing, Workshops & Awareness.",
        },
        {
          name: "sortOrder",
          label: "Sort order",
          type: "number",
          placeholder: "0",
          description: "Lower numbers appear first in the public gallery.",
        },
      ]}
      createDefaults={{ caption: "", sortOrder: 0 }}
      statusActions={[
        { status: "draft", label: "Unpublish" },
        { status: "published", label: "Publish" },
        { status: "archived", label: "Archive" },
      ]}
    />
  );
}
