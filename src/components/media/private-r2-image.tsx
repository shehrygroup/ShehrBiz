"use client";

import { useEffect, useState, type ReactNode } from "react";
import { fetchViewUrl } from "@/lib/r2/upload-client";
import { cn } from "@/lib/utils";

export function PrivateR2Image({
  objectKey,
  alt,
  className,
  fallback,
}: {
  objectKey: string | null | undefined;
  alt: string;
  className?: string;
  fallback?: ReactNode;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let cancelled = false;
    const id = window.setTimeout(() => {
      if (cancelled) return;
      setUrl(null);
      setFailed(false);
      if (!objectKey) return;

      fetchViewUrl(objectKey)
        .then((viewUrl) => {
          if (active) setUrl(viewUrl);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
    }, 0);

    return () => {
      cancelled = true;
      active = false;
      window.clearTimeout(id);
    };
  }, [objectKey]);

  if (!objectKey || failed || !url) {
    return <>{fallback ?? null}</>;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      className={cn(className?.includes("object-") ? null : "object-cover", className)}
    />
  );
}
