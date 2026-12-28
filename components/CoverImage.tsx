import Image from "next/image";

export default function CoverImage({
  src,
  alt,
  aspect = "4/3",
  sizes = "(min-width: 1024px) 25vw, (min-width: 640px) 45vw, 90vw",
  priority = false,
  className = "",
  imageClassName = "object-cover",
  zoom = false,
}: {
  src: string;
  alt: string;
  aspect?: "4/3" | "16/9";
  sizes?: string;
  priority?: boolean;
  className?: string;
  imageClassName?: string;
  zoom?: boolean;
}) {
  const aspectClass = aspect === "16/9" ? "aspect-[16/9]" : "aspect-[4/3]";
  return (
    <div className={`relative ${aspectClass} overflow-hidden min-w-0 ${className}`}>
      <Image
        src={src}
        alt={alt}
        fill
        priority={priority}
        sizes={sizes}
        className={`${imageClassName} ${zoom ? "media-zoom" : ""}`.trim()}
      />
    </div>
  );
}
