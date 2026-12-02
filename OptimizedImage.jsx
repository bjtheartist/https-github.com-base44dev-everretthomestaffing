import React, { useState, useRef, useEffect } from 'react';
import { cn } from './utils';

export default function OptimizedImage({ src, alt, className, containerClassName, priority = false }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const imgRef = useRef(null);

  // An image served from cache can finish before React attaches onLoad.
  useEffect(() => {
    setIsLoaded(false);
    setHasError(false);
    const img = imgRef.current;
    if (img && img.complete) {
      if (img.naturalWidth > 0) setIsLoaded(true);
      else setHasError(true);
    }
  }, [src]);

  return (
    <div className={cn("relative overflow-hidden bg-elite-beige", containerClassName)}>
      {/* The image is always in the page; the browser's built-in lazy loading
          decides when to fetch it. Nothing here can leave a photo unrendered. */}
      {!hasError && (
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setIsLoaded(true)}
          onError={() => setHasError(true)}
          className={cn(
            "transition-opacity duration-500",
            isLoaded ? "opacity-100" : "opacity-0",
            className
          )}
        />
      )}
      {!isLoaded && !hasError && (
        <div className="absolute inset-0 bg-gradient-to-r from-elite-beige via-elite-sand to-elite-beige animate-pulse" />
      )}
      {/* If a photo ever fails to load, show a calm brand-colored panel instead of a broken-image icon. */}
      {hasError && (
        <div className="absolute inset-0 bg-gradient-to-br from-elite-beige to-elite-sand" role="img" aria-label={alt} />
      )}
    </div>
  );
}
