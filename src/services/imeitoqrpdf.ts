import { Service } from '@angular/core';
import { jsPDF } from 'jspdf';
import Papa from 'papaparse';
import QRCode from 'qrcode';

// ---------------- Configuration (mirrors the original console app) ----------------
const COLUMNS = 3;
const ROWS = 9;
const ITEMS_PER_PAGE = COLUMNS * ROWS; // 27
 
const PAGE_WIDTH_MM = 210; // A4 - use 215.9 x 279.4 for US Letter
const PAGE_HEIGHT_MM = 297;
const PADDING_V_MM = 9;
const PADDING_H_MM = 5.5;
const COL_WIDTH_MM = 66;
const CELL_PADDING_MM = 3;
const CELL_BORDER_MM = 1;
const MAX_QR_MM = 25;
 
const IMEI_PATTERN = /^\d{14,16}$/;
 
export interface QrPdfProgress {
  done: number;
  total: number;
}
 
export interface QrPdfResult {
  doc: jsPDF;
  imeis: string[];
}

@Service()
export class Imeitoqrpdf {

    // ---------------- CSV parsing ----------------
  parseCsvFile(file: File): Promise<string[][]> {
    return new Promise((resolve, reject) => {
      Papa.parse<string[]>(file, {
        skipEmptyLines: true,
        complete: (results) => resolve(results.data),
        error: (err: unknown) => reject(err),
      });
    });
  }
 
  // ---------------- IMEI extraction ----------------
  extractImeisFromRows(rows: string[][]): string[] {
    const imeis: string[] = [];
    for (const row of rows) {
      for (const cell of row) {
        const value = String(cell ?? '').trim().replace(/[\s-]/g, '');
        if (IMEI_PATTERN.test(value)) imeis.push(value);
      }
    }
    return imeis;
  }
 
  // ---------------- QR generation ----------------
  private async generateQrDataUrl(text: string): Promise<string> {
    return QRCode.toDataURL(text, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 400,
    });
  }
 
  // ---------------- PDF generation ----------------
  async buildPdf(
    imeiList: string[],
    onProgress?: (progress: QrPdfProgress) => void
  ): Promise<jsPDF> {
    const doc = new jsPDF({
      unit: 'mm',
      format: [PAGE_WIDTH_MM, PAGE_HEIGHT_MM],
    });
 
    const contentHeightMm = PAGE_HEIGHT_MM - 2 * PADDING_V_MM;
    const rowHeightMm = contentHeightMm / ROWS;
 
    const pages: string[][] = [];
    for (let i = 0; i < imeiList.length; i += ITEMS_PER_PAGE) {
      pages.push(imeiList.slice(i, i + ITEMS_PER_PAGE));
    }
 
    let processed = 0;
    const total = imeiList.length;
 
    for (let p = 0; p < pages.length; p++) {
      if (p > 0) doc.addPage([PAGE_WIDTH_MM, PAGE_HEIGHT_MM]);
      const pageImeis = pages[p];
 
      for (let index = 0; index < pageImeis.length; index++) {
        const imei = pageImeis[index];
        const col = index % COLUMNS;
        const row = Math.floor(index / COLUMNS);
 
        const cellX = PADDING_H_MM + col * COL_WIDTH_MM;
        const cellY = PADDING_V_MM + row * rowHeightMm;
 
        // Border
        doc.setLineWidth(CELL_BORDER_MM);
        doc.rect(cellX, cellY, COL_WIDTH_MM, rowHeightMm);
 
        // QR image, centered, padded, capped at 25mm
        const qrDataUrl = await this.generateQrDataUrl(imei);
        const maxImgHeightMm = Math.min(MAX_QR_MM, rowHeightMm - 2 * CELL_PADDING_MM);
        const maxImgWidthMm = COL_WIDTH_MM - 2 * CELL_PADDING_MM;
        const imgSize = Math.min(maxImgHeightMm, maxImgWidthMm);
 
        const imgX = cellX + (COL_WIDTH_MM - imgSize) / 2;
        const imgY = cellY + (rowHeightMm - imgSize) / 2;
 
        doc.addImage(qrDataUrl, 'PNG', imgX, imgY, imgSize, imgSize);
 
        processed++;
        onProgress?.({ done: processed, total });
      }
    }
 
    return doc;
  }
 
  // ---------------- Orchestration ----------------
  /**
   * Parses the CSV, extracts IMEIs, and builds the PDF in one call.
   * Throws if no IMEIs are found, so callers can catch and show an error state.
   */
  async generateFromCsv(
    file: File,
    onProgress?: (progress: QrPdfProgress) => void
  ): Promise<QrPdfResult> {
    const rows = await this.parseCsvFile(file);
    const imeis = this.extractImeisFromRows(rows);
 
    if (imeis.length === 0) {
      throw new Error('No IMEI numbers were found in the CSV file.');
    }
 
    const doc = await this.buildPdf(imeis, onProgress);
    return { doc, imeis };
  }
 
  downloadPdf(doc: jsPDF, originalFileName: string): void {
    const baseName = originalFileName.replace(/\.csv$/i, '') || 'imei';
    doc.save(`${baseName}_qrcodes.pdf`);
  }
 
  pageCountFor(imeiCount: number): number {
    return Math.ceil(imeiCount / ITEMS_PER_PAGE);
  }
}
