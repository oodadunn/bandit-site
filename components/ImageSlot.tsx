import CoverImage from "@/components/CoverImage";
import { IMAGE_SLOTS, type ImageSlotId } from "@/lib/images";

export default function ImageSlot({
  slot,
  src,
  alt,
  className = "",
  priority = false,
  sizes,
}: {
  slot: ImageSlotId;
  src?: string;
  alt?: string;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const meta = IMAGE_SLOTS[slot];
  return (
    <CoverImage
      src={src ?? meta.src}
      alt={alt ?? meta.alt}
      aspect={meta.aspect}
      priority={priority}
      sizes={sizes}
      className={`rounded-xl ${className}`}
    />
  );
}
