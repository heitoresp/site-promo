"use client";

import Image from "next/image";
import { useState } from "react";

interface PromoImageProps {
  src: string | null;
  alt: string;
  loja: string;
  fill?: boolean;
  sizes?: string;
  className?: string;
}

export function PromoImage({ src, alt, fill = true, sizes, className }: PromoImageProps) {
  const fallback = "/promo-placeholder.svg";
  const [url, setUrl] = useState(src ?? fallback);

  return (
    <Image
      src={url}
      unoptimized={/^https?:\/\//i.test(url)}
      alt={alt}
      fill={fill}
      sizes={sizes}
      className={className}
      onError={() => setUrl(fallback)}
    />
  );
}
