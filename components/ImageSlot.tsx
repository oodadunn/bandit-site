import Image from "next/image";
import { IMAGE_SLOTS, type ImageSlotId } from "@/lib/images";

export default function ImageSlot({
  slot,
  src,
  alt,
  width,
  height,
  className = "",
  priority = false,
}: {
  slot: ImageSlotId;
  src?: string;
  alt?: string;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
}) {
  const meta = IMAGE_SLOTS[slot];
  if (src) {
    return (
      <Image
        src={src}
        alt={alt ?? meta.alt}
        width={width ?? 1200}
        height={height ?? 900}
        priority={priority}
        sizes="(max-width: 768px) 100vw, 560px"
        className={`h-auto w-full object-contain ${className}`}
      />
    );
  }

  return (
    <figure
      data-image-slot={meta.id}
      data-future-src={meta.futurePath}
      className={`rounded-xl border border-dashed border-[#39FF14]/30 bg-[#111] px-4 py-8 text-center min-h-[160px] flex flex-col justify-center ${className}`}
      style={{ aspectRatio: meta.aspect }}
    >
      <figcaption className="text-xs font-mono uppercase tracking-wider text-gray-500">
        {meta.label}
      </figcaption>
      <p className="mt-2 text-sm text-gray-400">{meta.alt}</p>
      <p className="mt-3 text-xs text-gray-600">Photo slot ready for a verified image.</p>
    </figure>
  );
}
