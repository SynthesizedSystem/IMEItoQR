import { Component, inject, signal } from '@angular/core';
import { ItqCsvDropzone } from './itq-csv-dropzone/itq-csv-dropzone';
import { Imeitoqrpdf } from '../services/imeitoqrpdf';

@Component({
  imports: [ItqCsvDropzone],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('IMEItoQR');
  itqService = inject(Imeitoqrpdf);

  isGenerating = false;
  progress = 0;
  statusMessage = '';

  selectedFile: File | null = null;

  onGenerateButtonClick(): void {
    if (!this.selectedFile) {
      this.statusMessage = 'Error: No CSV file selected.';
      this.isGenerating = false;
      return;
    }

    this.isGenerating = true;
    this.progress = 0;
    this.statusMessage = 'Reading CSV…';

    this.itqService
      .generateFromCsv(this.selectedFile, ({ done, total }) => {
        this.progress = done / total;
        this.statusMessage = `Generating QR codes… ${done}/${total}`;
      })
      .then(({ doc, imeis }) => {
        this.itqService.downloadPdf(doc, this.selectedFile?.name || 'imei.csv');
        const pages = this.itqService.pageCountFor(imeis.length);
        this.statusMessage = `Done. Generated ${pages} page(s) with ${imeis.length} QR code(s).`;
      })
      .catch((err) => {
        console.error(err);
        this.statusMessage = `Error: ${err.message || err}`;
      })
      .finally(() => {
        this.isGenerating = false;
      });
  }

  onCsvSelected(file: File | null): void {
    this.selectedFile = file;
  }
}
