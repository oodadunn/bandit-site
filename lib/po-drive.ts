/**
 * Google Drive archive hook for vendor purchase-order PDFs.
 * Uploads only when a Drive access token is configured. Otherwise the
 * admin UI stores a manual archive link.
 */
import { updatePurchaseOrder, type PurchaseOrderRecord } from "@/lib/purchase-orders";

export const PO_DRIVE_FOLDER_PATH = "Bandit Wire LLC / 03 - Vendors & Purchasing / Purchase Orders";
export const DEFAULT_PO_DRIVE_FOLDER_ID = "1-AZgNEHHuMZ2DxrMbwGY2rmWLerTuDmW";

export type DriveArchiveResult = {
  archived: boolean;
  folderPath: string;
  fileId: string | null;
  webViewLink: string | null;
  skippedReason?: string;
};

function driveFolderId(): string {
  return process.env.GOOGLE_DRIVE_PO_FOLDER_ID?.trim() || DEFAULT_PO_DRIVE_FOLDER_ID;
}

function driveAccessToken(): string | null {
  return process.env.GOOGLE_DRIVE_ACCESS_TOKEN?.trim() || null;
}

export async function archivePurchaseOrderPdf(
  po: PurchaseOrderRecord,
  pdfBytes: Uint8Array
): Promise<DriveArchiveResult> {
  const folderPath = PO_DRIVE_FOLDER_PATH;
  if (po.drive_file_id && po.drive_web_view_link) {
    return {
      archived: true,
      folderPath,
      fileId: po.drive_file_id,
      webViewLink: po.drive_web_view_link,
    };
  }

  const token = driveAccessToken();
  if (!token) {
    return {
      archived: false,
      folderPath,
      fileId: null,
      webViewLink: po.drive_web_view_link,
      skippedReason: "Google Drive upload is not configured. Archive the PDF manually and paste the Drive link.",
    };
  }

  const metadata = {
    name: `${po.po_number}.pdf`,
    mimeType: "application/pdf",
    parents: [driveFolderId()],
  };
  const boundary = `bandit-po-${Date.now()}`;
  const preamble =
    `--${boundary}\r\n` +
    "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    "Content-Type: application/pdf\r\n\r\n";
  const closing = `\r\n--${boundary}--`;
  const body = Buffer.concat([Buffer.from(preamble, "utf8"), Buffer.from(pdfBytes), Buffer.from(closing, "utf8")]);

  try {
    const response = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
        },
        body,
      }
    );
    const data = (await response.json().catch(() => ({}))) as { id?: string; webViewLink?: string; error?: { message?: string } };
    if (!response.ok || !data.id) {
      return {
        archived: false,
        folderPath,
        fileId: null,
        webViewLink: null,
        skippedReason: data.error?.message || `Drive upload failed (${response.status}).`,
      };
    }
    await updatePurchaseOrder(po.id, {
      drive_file_id: data.id,
      drive_web_view_link: data.webViewLink ?? `https://drive.google.com/file/d/${data.id}/view`,
    });
    return {
      archived: true,
      folderPath,
      fileId: data.id,
      webViewLink: data.webViewLink ?? `https://drive.google.com/file/d/${data.id}/view`,
    };
  } catch (error) {
    return {
      archived: false,
      folderPath,
      fileId: null,
      webViewLink: null,
      skippedReason: error instanceof Error ? error.message : "Drive upload failed.",
    };
  }
}
