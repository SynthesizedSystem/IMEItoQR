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
const NB_CODE_PATTERN = /^NB-\d{6}$/;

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
        // const value = String(cell ?? '').trim().replace(/[\s-]/g, '');
        // if (IMEI_PATTERN.test(value)) imeis.push(value);

        const value = String(cell ?? '')
          .trim()
          .replace(/[\s-]/g, '');
        if (IMEI_PATTERN.test(value)) {
          imeis.push(value);
          continue;
        }

        // NB codes need the dash preserved, so normalize separately
        const nbValue = String(cell ?? '')
          .trim()
          .toUpperCase();
        if (NB_CODE_PATTERN.test(nbValue)) {
          imeis.push(nbValue);
        }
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
  // Layout per cell: QR code on the left, 3 stacked text rows on the right.
  //   Row 1: "INVENTAR"  -> white text on black background
  //   Row 2: "BERENBERG" -> black text on white background
  //   Row 3: <IMEI>       -> black text on white background
  //
  // Assumes the following constants/fields already exist elsewhere in this class/file
  // (unchanged from the original): PAGE_WIDTH_MM, PAGE_HEIGHT_MM, PADDING_H_MM, PADDING_V_MM,
  // ROWS, COLUMNS, ITEMS_PER_PAGE, COL_WIDTH_MM, CELL_BORDER_MM, CELL_PADDING_MM, MAX_QR_MM,
  // and this.generateQrDataUrl(imei).

  async buildPdf(
    imeiList: string[],
    onProgress?: (progress: QrPdfProgress) => void,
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

        // Outer cell border
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(CELL_BORDER_MM);
        doc.rect(cellX, cellY, COL_WIDTH_MM, rowHeightMm);

        // ---- Left half: QR code ----
        const qrDataUrl = await this.generateQrDataUrl(imei);
        const qrSize = Math.min(
          MAX_QR_MM,
          rowHeightMm - 2 * CELL_PADDING_MM,
          COL_WIDTH_MM / 2 - 2 * CELL_PADDING_MM,
        );
        const qrX = cellX + CELL_PADDING_MM;
        const qrY = cellY + (rowHeightMm - qrSize) / 2;
        doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);

        // ---- Right half: 3 stacked text rows ----
        const textAreaX = qrX + qrSize + CELL_PADDING_MM;
        const textAreaWidth = cellX + COL_WIDTH_MM - CELL_PADDING_MM - textAreaX;
        const textAreaY = cellY + CELL_PADDING_MM;
        const textAreaHeight = rowHeightMm - 2 * CELL_PADDING_MM;
        const textRowHeight = textAreaHeight / 3;
        const textCenterX = textAreaX + textAreaWidth / 2;

        // Row 1: INVENTAR — white text on black background
        const row1Y = textAreaY;
        doc.setFillColor(0, 0, 0);
        doc.rect(textAreaX, row1Y, textAreaWidth, textRowHeight, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(this.fitFontSize(doc, 'INVENTAR', textAreaWidth, textRowHeight));
        doc.text('INVENTAR', textCenterX, row1Y + textRowHeight / 2, {
          align: 'center',
          baseline: 'middle',
        });

        // Row 2: BERENBERG — black text on white background
        const row2Y = row1Y + textRowHeight;
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(this.fitFontSize(doc, 'BERENBERG', textAreaWidth, textRowHeight));
        doc.text('BERENBERG', textCenterX, row2Y + textRowHeight / 2, {
          align: 'center',
          baseline: 'middle',
        });

        // Row 3: IMEI — black text on white background
        const row3Y = row2Y + textRowHeight;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(this.fitFontSize(doc, imei, textAreaWidth, textRowHeight));
        doc.text(imei, textCenterX, row3Y + textRowHeight / 2, {
          align: 'center',
          baseline: 'middle',
        });

        processed++;
        onProgress?.({ done: processed, total });
      }
    }

    return doc;
  }

  // Shrinks the font size (in pt) so `text` fits within a box of maxWidthMm x maxHeightMm.
  // Starts near the height-derived size and steps down until the measured width fits.
  private fitFontSize(
    doc: jsPDF,
    text: string,
    maxWidthMm: number,
    maxHeightMm: number,
    maxPt = 10,
    minPt = 5,
  ): number {
    const mmToPt = 72 / 25.4;
    let size = Math.min(maxPt, maxHeightMm * mmToPt * 0.7); // leave a little breathing room
    while (size > minPt) {
      doc.setFontSize(size);
      const widthMm = doc.getTextWidth(text);
      if (widthMm <= maxWidthMm) break;
      size -= 0.5;
    }
    return size;
  }

  // ---------------- Orchestration ----------------
  /**
   * Parses the CSV, extracts IMEIs, and builds the PDF in one call.
   * Throws if no IMEIs are found, so callers can catch and show an error state.
   */
  async generateFromCsv(
    file: File,
    onProgress?: (progress: QrPdfProgress) => void,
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
