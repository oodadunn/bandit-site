/**
 * Shared Bandit raccoon logo embedding for every PDF generator.
 * Uses inlined PNG bytes so Vercel serverless runtimes never depend on
 * `public/` file tracing or a network fetch of the static asset.
 */
import { PDFDocument, type PDFImage, type PDFPage } from "pdf-lib";
import { BANDIT_PDF_LOGO_PNG_BASE64, BANDIT_PDF_LOGO_PNG_BYTE_LENGTH } from "@/lib/bandit-pdf-logo-png";

export function banditPdfLogoBytes(): Uint8Array {
  const bytes = Uint8Array.from(Buffer.from(BANDIT_PDF_LOGO_PNG_BASE64, "base64"));
  if (bytes.byteLength !== BANDIT_PDF_LOGO_PNG_BYTE_LENGTH) {
    throw new Error(
      `Bandit PDF logo decoded to ${bytes.byteLength} bytes; expected ${BANDIT_PDF_LOGO_PNG_BYTE_LENGTH}.`
    );
  }
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    throw new Error("Bandit PDF logo is not a PNG.");
  }
  return bytes;
}

export async function embedBanditPdfLogo(pdfDoc: PDFDocument): Promise<PDFImage> {
  try {
    return await pdfDoc.embedPng(banditPdfLogoBytes());
  } catch (error) {
    console.error("Bandit PDF logo embed failed", error);
    throw error;
  }
}

export function drawBanditPdfLogo(
  page: PDFPage,
  logo: PDFImage,
  options: { x: number; y: number; size: number }
): void {
  page.drawImage(logo, {
    x: options.x,
    y: options.y,
    width: options.size,
    height: options.size,
  });
}
