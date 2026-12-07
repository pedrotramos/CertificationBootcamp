import React, { useMemo, useState } from 'react';
import { safeImageUrl } from '../services/safeImageUrl';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  showFallback?: boolean;
  omitted?: boolean;
}

export default function SafeImage({ src, alt, className, showFallback = false, omitted = false }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = useMemo(() => safeImageUrl(src), [src]);
  const fallback = (
    <div className="w-full p-4 text-center text-sm font-bold text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded">
      Imagem indisponível
    </div>
  );

  if (omitted || !safeSrc || failed) return omitted || showFallback ? fallback : null;

  return (
    <img
      src={safeSrc}
      alt={alt}
      className={className}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
