"use client";

import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";

export interface SegmentLabelSpec {
  amountText: string;
  tierText: string;
  accentColor: string;
}

/**
 * Generates a razor-sharp high-DPI CanvasTexture for a 3D wheel segment label.
 * Zero network font dependencies, works 100% offline, and disposes cleanly.
 */
export function createSegmentLabelTexture(spec: SegmentLabelSpec): CanvasTexture | null {
  if (typeof document === "undefined") {
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Subtle dark glass pill background for high contrast on any segment color
  ctx.fillStyle = "rgba(9, 13, 22, 0.72)";
  ctx.strokeStyle = "rgba(229, 184, 75, 0.55)";
  ctx.lineWidth = 4;

  const pillX = 24;
  const pillY = 38;
  const pillW = canvas.width - 48;
  const pillH = canvas.height - 76;
  const radius = 36;

  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, radius);
  ctx.fill();
  ctx.stroke();

  // Primary plaque headline (e.g., "₱1,000", "AIRPODS", "TRY AGAIN", or "NEXT TIME")
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#F8FAFC";
  const headlineLen = spec.amountText.length;
  const headlineFontPx = headlineLen <= 7 ? 66 : headlineLen <= 11 ? 46 : 36;
  ctx.font = `800 ${headlineFontPx}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
  ctx.fillText(spec.amountText, canvas.width / 2, canvas.height / 2 - 20, pillW - 36);

  // Tier subtitle (e.g., "PLATINUM TIER", "ITEM PRIZE", "FREE RE-SPIN")
  ctx.fillStyle = "#E5B84B";
  ctx.font = "700 24px system-ui, -apple-system, 'Segoe UI', sans-serif";
  ctx.letterSpacing = "3px";
  ctx.fillText(spec.tierText.toUpperCase(), canvas.width / 2, canvas.height / 2 + 42, pillW - 36);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
