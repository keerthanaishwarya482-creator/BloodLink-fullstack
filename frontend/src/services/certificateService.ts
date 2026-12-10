import { apiFetch, isApiConnected } from "./config";

export interface Certificate {
  id: string;
  donorName: string;
  achievement: string;
  bloodBank: string;
  issuedAt: string;
  donationDate?: string;
}

export const certificateService = {
  async list(): Promise<Certificate[]> {
    if (!isApiConnected()) return [];
    return apiFetch<Certificate[]>("/certificates");
  },
  async toPngBlob(c: Certificate): Promise<Blob> {
    const image = new Image();
    image.src = "/images/bloodlink-certificate-template.webp";
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 1536;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Certificate canvas is unavailable");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Mask only the sample's personal values while preserving the supplied artwork.
    ctx.fillStyle = "#fff5f4";
    ctx.fillRect(485, 385, 570, 105);
    ctx.fillRect(215, 746, 275, 48);
    ctx.fillRect(625, 746, 350, 48);
    ctx.textAlign = "center";
    ctx.fillStyle = "#790d18";
    ctx.font = "italic 72px Georgia, serif";
    ctx.fillText(c.donorName, 770, 470, 560);
    ctx.textAlign = "left";
    ctx.fillStyle = "#171717";
    ctx.font = "bold 29px Arial, sans-serif";
    const date = new Date(c.donationDate || c.issuedAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    ctx.fillText(date, 235, 782, 245);
    ctx.fillText(c.id, 635, 782, 330);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Certificate export failed")), "image/png"));
  },
};
