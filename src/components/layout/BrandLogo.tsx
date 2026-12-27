export interface BrandLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZE_MAP = {
  sm: { px: 28, cls: "h-7 w-7 rounded-lg" },
  md: { px: 36, cls: "h-9 w-9 rounded-lg" },
  lg: { px: 44, cls: "h-11 w-11 rounded-xl" },
  xl: { px: 64, cls: "h-16 w-16 rounded-2xl" },
} as const;

/**
 * Official IUDEX Academia brand emblem rendered from the web-optimized
 * public asset generated from data/icon.png.
 */
export function BrandLogo({ size = "md", className = "" }: BrandLogoProps) {
  const spec = SIZE_MAP[size];
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/brand/iudex-icon.png"
      alt="Logo de IUDEX Academia"
      width={spec.px}
      height={spec.px}
      decoding="async"
      className={`shrink-0 object-contain drop-shadow-xs ${spec.cls} ${className}`}
    />
  );
}
