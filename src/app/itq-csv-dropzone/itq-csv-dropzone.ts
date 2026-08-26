import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output } from '@angular/core';

@Component({
  imports: [CommonModule],
  selector: 'app-itq-csv-dropzone',
  styleUrl: './itq-csv-dropzone.css',
  templateUrl: './itq-csv-dropzone.html',
})
export class ItqCsvDropzone {
/** Emits the accepted File once validation passes */
  @Output() fileSelected = new EventEmitter<File | null>();

  isDragOver = false;
  selectedFile: File | null = null;
  errorMessage: string | null = null;

  private readonly maxSizeBytes = 10 * 1024 * 1024; // 10MB cap, adjust as needed

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.handleFiles(files);
    }
  }

  onFileInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.handleFiles(input.files);
    }
    // Reset so selecting the same file again still fires a change event
    input.value = '';
  }

  removeFile(): void {
    this.selectedFile = null;
    this.errorMessage = null;
    this.fileSelected.emit(null);
  }

  private handleFiles(files: FileList): void {
    this.errorMessage = null;

    if (files.length > 1) {
      this.errorMessage = 'Please drop only one file.';
      return;
    }

    const file = files[0];

    if (!this.isCsv(file)) {
      this.errorMessage = 'Only .csv files are allowed.';
      return;
    }

    if (file.size > this.maxSizeBytes) {
      this.errorMessage = `File is too large. Max size is ${this.maxSizeBytes / (1024 * 1024)}MB.`;
      return;
    }

    this.selectedFile = file;
    this.fileSelected.emit(file);
  }

  private isCsv(file: File): boolean {
    const nameMatches = file.name.toLowerCase().endsWith('.csv');
    const typeMatches =
      file.type === 'text/csv' ||
      file.type === 'application/vnd.ms-excel' ||
      file.type === ''; // some OSes report no MIME type for .csv

    return nameMatches && typeMatches;
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
}
