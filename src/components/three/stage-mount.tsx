"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const LazyPersistentStage = dynamic(
  () => import("./persistent-stage").then((mod) => mod.PersistentStage),
  { ssr: false },
);

interface StageMountProps {
  presetId?: string;
}

/**
 * Client wrapper that lazy-loads the R3F 3D stage with `ssr: false` on guest routes (`GEMINI.md` §8),
 * keeping the initial route JS under the 180 KB gzipped budget.
 */
export function StageMount({ presetId }: StageMountProps) {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) {
    return null;
  }
  return <LazyPersistentStage presetId={presetId} />;
}
