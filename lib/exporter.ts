import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ReceiptData } from '@/types/receipt';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToCSV(
  receipts: ReceiptData[],
  targetCurrency: string
): void {
  const headers = [
    'Receipt ID',
    'File Name',
    'Merchant',
    'Date',
    'Category',
    'Original Currency',
    'Subtotal',
    'Tax',
    'Original Total',
    'FX Rate',
    `Converted Total (${targetCurrency})`,
    'Flags',
    'Line Items',
  ];

  const rows = receipts.map((r) => [
    r.id,
    r.fileName,
    r.merchant ?? '',
    r.date ?? '',
    r.category,
    r.currency ?? '',
    r.subtotal !== null ? r.subtotal.toFixed(2) : '',
    r.tax !== null ? r.tax.toFixed(2) : '',
    r.total !== null ? r.total.toFixed(2) : '',
    r.exchangeRate !== null ? r.exchangeRate.toFixed(6) : '',
    r.convertedTotal !== null ? r.convertedTotal.toFixed(2) : '',
    r.flags.map((f) => `${f.type}: ${f.message}`).join(' | '),
    r.lineItems
      .map((item) => `${item.description} (${item.amount.toFixed(2)})`)
      .join('; '),
  ]);

  const totalConverted = receipts.reduce(
    (sum, r) => sum + (r.convertedTotal ?? 0),
    0
  );
  const flaggedCount = receipts.filter((r) => r.flags.length > 0).length;

  const summaryRows = [
    ['EZceipt Expense Report', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Target Currency', targetCurrency, 'Total Receipts', receipts.length, 'Flagged', flaggedCount, 'Total Spend', totalConverted.toFixed(2)],
    [],
    headers,
    ...rows,
  ];

  const csvContent = summaryRows
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, 'ezceipt-report.csv');
}

export function exportToPDF(
  receipts: ReceiptData[],
  targetCurrency: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  const totalConverted = receipts.reduce(
    (sum, r) => sum + (r.convertedTotal ?? 0),
    0
  );
  const totalTaxConverted = receipts.reduce((sum, r) => {
    if (r.tax !== null && r.exchangeRate !== null) {
      return sum + r.tax * r.exchangeRate;
    }
    return sum;
  }, 0);
  const flaggedCount = receipts.filter((r) => r.flags.length > 0).length;

  // Header
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 68, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont('helvetica', 'bold');
  doc.text('EZceipt', 40, 32);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text('Multilingual Receipt & Expense Report', 40, 50);

  doc.setTextColor(226, 232, 240);
  doc.text(
    `Generated: ${new Date().toISOString().slice(0, 10)}  |  Target Currency: ${targetCurrency}`,
    doc.internal.pageSize.getWidth() - 40,
    40,
    { align: 'right' }
  );

  // Summary Box
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Report Summary', 40, 95);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Receipts: ${receipts.length}    |    Total Converted Spend: ${totalConverted.toFixed(
      2
    )} ${targetCurrency}    |    Est. Converted Tax: ${totalTaxConverted.toFixed(
      2
    )} ${targetCurrency}    |    Flagged Issues: ${flaggedCount}`,
    40,
    114
  );

  // Itemized Table
  const tableBody = receipts.map((r) => [
    r.id,
    r.merchant ?? 'Unknown',
    r.date ?? 'N/A',
    r.category,
    r.total !== null && r.currency
      ? `${r.total.toFixed(2)} ${r.currency}`
      : 'N/A',
    r.exchangeRate !== null ? r.exchangeRate.toFixed(4) : 'N/A',
    r.convertedTotal !== null
      ? `${r.convertedTotal.toFixed(2)} ${targetCurrency}`
      : 'N/A',
    r.flags.length > 0
      ? r.flags.map((f) => f.type.replace('_', ' ')).join(', ')
      : 'Clean',
  ]);

  autoTable(doc, {
    startY: 132,
    head: [
      [
        'ID',
        'Merchant',
        'Date',
        'Category',
        'Original Total',
        'FX Rate',
        `Converted (${targetCurrency})`,
        'Flags',
      ],
    ],
    body: tableBody,
    theme: 'striped',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
    },
    columnStyles: {
      0: { cellWidth: 36, fontStyle: 'bold' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
  });

  doc.save('ezceipt-report.pdf');
}
