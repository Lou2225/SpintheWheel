import QRCode from "qrcode";

export interface BrandedQrPassOptions {
  eventTitle: string;
  nicknameHint: string;
  codeDisplay: string;
  url: string;
  expiresAtIso: string | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 3 && ctx.measureText(`${result}…`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}…`;
}

/**
 * Generates a raw scannable QR data URL for inline previews.
 */
export async function createQrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#041814",
      light: "#FFFFFF",
    },
  });
}

/**
 * Renders a high-resolution (`720 × 960`) branded printable Invite Pass PNG card
 * ready for Messenger, Viber, WhatsApp, or physical printing.
 */
export async function createBrandedQrPassPng(opts: BrandedQrPassOptions): Promise<string> {
  const width = 720;
  const height = 960;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return createQrDataUrl(opts.url);
  }

  // Deep radial backdrop matching the studio aesthetic
  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.22,
    40,
    width * 0.5,
    height * 0.5,
    620,
  );
  bgGrad.addColorStop(0, "#103b32");
  bgGrad.addColorStop(0.55, "#061d19");
  bgGrad.addColorStop(1, "#030b0d");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative glow behind QR area
  const glow = ctx.createRadialGradient(width * 0.5, 450, 20, width * 0.5, 450, 270);
  glow.addColorStop(0, "rgba(251, 207, 232, 0.22)");
  glow.addColorStop(1, "rgba(251, 207, 232, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 180, width, 540);

  // Outer sculpted card border
  drawRoundedRect(ctx, 32, 32, width - 64, height - 64, 40);
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(251, 207, 232, 0.35)";
  ctx.stroke();

  // Top badge pill
  const pillW = 280;
  const pillX = (width - pillW) / 2;
  drawRoundedRect(ctx, pillX, 74, pillW, 40, 20);
  ctx.fillStyle = "rgba(251, 207, 232, 0.14)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(251, 207, 232, 0.45)";
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#fbcfe8";
  ctx.font = "700 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("OFFICIAL ONE-TIME INVITE PASS", width / 2, 100);

  // Event title
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 34px system-ui, -apple-system, sans-serif";
  ctx.fillText(truncateText(ctx, opts.eventTitle || "Spin the Wheel", width - 120), width / 2, 166);

  // Recipient label
  ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
  ctx.font = "600 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("PREPARED FOR", width / 2, 208);

  ctx.fillStyle = "#f5b841";
  ctx.font = "800 28px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    truncateText(ctx, opts.nicknameHint || "Guest Invitee", width - 120),
    width / 2,
    246,
  );

  // White QR container card
  const qrBoxSize = 376;
  const qrBoxX = (width - qrBoxSize) / 2;
  const qrBoxY = 282;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 32);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#fbcfe8";
  ctx.stroke();

  const qrRawUrl = await createQrDataUrl(opts.url);
  const qrImg = await loadImage(qrRawUrl);
  ctx.drawImage(qrImg, qrBoxX + 24, qrBoxY + 24, qrBoxSize - 48, qrBoxSize - 48);

  // Invite Code Box
  const codeBoxW = 460;
  const codeBoxX = (width - codeBoxW) / 2;
  drawRoundedRect(ctx, codeBoxX, 694, codeBoxW, 82, 22);
  ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.font = "600 13px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText("INVITE CODE", width / 2, 720);

  ctx.fillStyle = "#fbcfe8";
  ctx.font = "800 32px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(opts.codeDisplay, width / 2, 760);

  // URL + Expiry footer
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.font = "500 15px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(truncateText(ctx, opts.url, width - 110), width / 2, 822);

  const expiryText = opts.expiresAtIso
    ? `Valid until ${new Date(opts.expiresAtIso).toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "Asia/Manila",
      })} (Asia/Manila)`
    : "No expiration date • Valid for 1 spin";
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.font = "600 15px system-ui, -apple-system, sans-serif";
  ctx.fillText(expiryText, width / 2, 862);

  ctx.fillStyle = "rgba(251, 207, 232, 0.6)";
  ctx.font = "600 13px system-ui, -apple-system, sans-serif";
  ctx.fillText("Scan the QR code or open the link to spin the 3D wheel", width / 2, 898);

  return canvas.toDataURL("image/png");
}

export const DEFAULT_INVITE_MESSAGE_TEMPLATE =
  "Hi {name}! You're invited to spin the 3D Prize Wheel for {event}.\n\nOpen your personal one-time link:\n{link}\n\nInvite code: {code}";

/**
 * Formats a ready-to-paste chat invitation message for Messenger, Viber, or SMS
 * using either the default template or a custom organizer template with
 * `{name}`, `{event}`, `{link}`, and `{code}` placeholders.
 */
export function buildShareableInviteMessage(opts: {
  eventTitle: string;
  nicknameHint: string;
  codeDisplay: string;
  url: string;
  template?: string;
}): string {
  const displayName =
    opts.nicknameHint && opts.nicknameHint !== "Guest Invitee" ? opts.nicknameHint : "there";
  const baseTemplate = opts.template?.trim() ? opts.template : DEFAULT_INVITE_MESSAGE_TEMPLATE;
  return baseTemplate
    .replaceAll("{name}", displayName)
    .replaceAll("{event}", opts.eventTitle || "Spin the Wheel")
    .replaceAll("{link}", opts.url)
    .replaceAll("{code}", opts.codeDisplay);
}
