import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { StallSettings, VendorLedgerEntry } from '../types/ledger';
import {
  calculateVendorFinancials,
  calculateWeeklySummary,
  formatCurrency,
  formatShortDate,
  getIsoWeekDateRange,
} from './calculations';

type JsPDFWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function drawSummaryBox(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  bgColor: [number, number, number],
  textColor: [number, number, number]
) {
  doc.setFillColor(bgColor[0], bgColor[1], bgColor[2]);
  doc.roundedRect(x, y, w, h, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(x, y, w, h, 2, 2, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(label, x + 3.5, y + 6.5);
  doc.setFontSize(11);
  doc.setTextColor(textColor[0], textColor[1], textColor[2]);
  doc.text(value, x + 3.5, y + 15.5);
}

/**
 * Generates and downloads a print-ready Landscape A4 Consolidated Weekly Sales & VAT PDF Report.
 */
export function exportConsolidatedPdf(
  year: number,
  weekNumber: number,
  vendors: VendorLedgerEntry[],
  settings: StallSettings,
  vatSavedConfirmed: boolean
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' }) as JsPDFWithAutoTable;
  const summary = calculateWeeklySummary(vendors, settings);
  const { startDate, endDate } = getIsoWeekDateRange(year, weekNumber);
  const cur = settings.currency;

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 297, 29, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text(settings.stallName || 'Newtons Collectables Pokémon Stall', 15, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `CONSOLIDATED WEEKLY SALES & VAT REPORT  •  Week ${weekNumber}, ${year} (${formatShortDate(startDate)} – ${formatShortDate(endDate)})`,
    15,
    21.5
  );

  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text(`Generated: ${formatShortDate(new Date())}`, 282, 13, { align: 'right' });
  doc.setTextColor(203, 213, 225);
  doc.text(`${summary.vendorCount} Active Vendors`, 282, 21.5, { align: 'right' });

  // 5 KPI Summary Boxes
  const boxY = 35;
  const boxW = 50.5;
  const boxH = 21;
  const gap = 3.6;
  let bx = 15;

  drawSummaryBox(
    doc,
    bx,
    boxY,
    boxW,
    boxH,
    'TOTAL GROSS SALES',
    formatCurrency(summary.totalGrossSales, cur),
    [248, 250, 252],
    [15, 23, 42]
  );
  bx += boxW + gap;

  drawSummaryBox(
    doc,
    bx,
    boxY,
    boxW,
    boxH,
    'STOCK INCOME (TRADE-INS)',
    formatCurrency(summary.totalTradeTakenIn, cur),
    [250, 245, 255],
    [126, 34, 206]
  );
  bx += boxW + gap;

  drawSummaryBox(
    doc,
    bx,
    boxY,
    boxW,
    boxH,
    'TOTAL VENDOR PAYOUTS',
    formatCurrency(summary.totalVendorPayouts, cur),
    [240, 253, 244],
    [22, 101, 52]
  );
  bx += boxW + gap;

  drawSummaryBox(
    doc,
    bx,
    boxY,
    boxW,
    boxH,
    'CASH COMMISSION MADE',
    formatCurrency(summary.totalCommissionMade, cur),
    [254, 243, 199],
    [180, 83, 9]
  );
  bx += boxW + gap;

  drawSummaryBox(
    doc,
    bx,
    boxY,
    boxW,
    boxH,
    `VAT TO SAVE (${settings.vatRate}%)`,
    formatCurrency(summary.totalVatToSave, cur),
    [239, 246, 255],
    [29, 78, 216]
  );

  // Vendor Table
  const rows: string[][] = vendors.map((v, idx) => {
    const f = calculateVendorFinancials(v, settings);
    return [
      `#${idx + 1}`,
      v.vendorName,
      v.boothOrSpace || '—',
      formatCurrency(f.grossSales, cur),
      `${f.commissionRate}%`,
      formatCurrency(f.commissionAmount, cur),
      f.tradeTakenIn > 0 ? `-${formatCurrency(f.tradeTakenIn, cur)}` : `${cur}0.00`,
      f.cashWithdrawal > 0 ? `-${formatCurrency(f.cashWithdrawal, cur)}` : `${cur}0.00`,
      f.otherDeductions > 0 ? `-${formatCurrency(f.otherDeductions, cur)}` : `${cur}0.00`,
      formatCurrency(f.finalBalance, cur),
      formatCurrency(f.vatAmount, cur),
      v.paymentStatus.toUpperCase(),
    ];
  });

  rows.push([
    '',
    'TOTALS',
    `${summary.vendorCount} Vendors`,
    formatCurrency(summary.totalGrossSales, cur),
    '—',
    formatCurrency(summary.totalCommissionMade, cur),
    `-${formatCurrency(summary.totalTradeTakenIn, cur)}`,
    `-${formatCurrency(summary.totalCashWithdrawals, cur)}`,
    `-${formatCurrency(summary.totalOtherDeductions, cur)}`,
    formatCurrency(summary.totalVendorPayouts, cur),
    formatCurrency(summary.totalVatToSave, cur),
    vatSavedConfirmed ? 'VAT SAVED' : 'PENDING',
  ]);

  autoTable(doc, {
    startY: 62,
    margin: { left: 15, right: 15 },
    head: [
      [
        '#',
        'Vendor Name',
        'Space / Booth',
        'Gross Sales',
        'Comm %',
        'Comm Earned',
        'Trade (Stock)',
        'Cash Out',
        'Deductions',
        'Net Payout',
        'VAT to Save',
        'Status',
      ],
    ],
    body: rows,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 40, fontStyle: 'bold' },
      2: { cellWidth: 23 },
      3: { cellWidth: 24, halign: 'right' },
      4: { cellWidth: 15, halign: 'center' },
      5: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
      6: { cellWidth: 23, halign: 'right', textColor: [126, 34, 206] },
      7: { cellWidth: 22, halign: 'right', textColor: [180, 83, 9] },
      8: { cellWidth: 20, halign: 'right' },
      9: { cellWidth: 25, halign: 'right', fontStyle: 'bold' },
      10: { cellWidth: 23, halign: 'right', textColor: [29, 78, 216], fontStyle: 'bold' },
      11: { cellWidth: 19, halign: 'center' },
    },
    styles: { fontSize: 8, cellPadding: 2.3 },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.row.index === rows.length - 1) {
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.fillColor = [241, 245, 249];
      }
    },
  });

  // VAT Tax Reserve Advisory Box
  const tableFinalY = doc.lastAutoTable?.finalY ?? 155;
  const advisoryY = Math.min(tableFinalY + 7, 173);

  doc.setFillColor(239, 246, 255);
  doc.roundedRect(15, advisoryY, 267, 22, 2, 2, 'F');
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(15, advisoryY, 267, 22, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(29, 78, 216);
  doc.text('VAT TAX RESERVE ADVISORY (COMMISSION ONLY):', 20, advisoryY + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  const vatLine =
    settings.vatTreatment === 'inclusive'
      ? `Based on ${settings.vatRate}% VAT inclusive within stall commission income. Transfer ${formatCurrency(summary.totalVatToSave, cur)} to your VAT reserve pot.`
      : `Based on ${settings.vatRate}% VAT applied to stall commission revenue. Transfer ${formatCurrency(summary.totalVatToSave, cur)} to your VAT reserve pot.`;
  doc.text(vatLine, 20, advisoryY + 12.5);

  doc.setFont('helvetica', 'italic');
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Note: VAT applies strictly to commission (${formatCurrency(summary.totalCommissionMade, cur)}), not total vendor sales. Trade-ins (${formatCurrency(summary.totalTradeTakenIn, cur)}) are stock income, not cash profit.`,
    20,
    advisoryY + 18
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Net Cash Profit: ${formatCurrency(summary.netCashProfit, cur)}`, 277, advisoryY + 12.5, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `${settings.stallName}  •  Consolidated Accounting Report  •  Week ${weekNumber}, ${year}`,
    148.5,
    203,
    { align: 'center' }
  );

  doc.save(`Sales_Ledger_Consolidated_Week_${weekNumber}_${year}.pdf`);
}

/**
 * Generates and downloads a clean Portrait A4 Individual Vendor Payout Statement PDF.
 */
export function exportVendorStatementPdf(
  vendor: VendorLedgerEntry,
  year: number,
  weekNumber: number,
  settings: StallSettings
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as JsPDFWithAutoTable;
  const f = calculateVendorFinancials(vendor, settings);
  const { startDate, endDate } = getIsoWeekDateRange(year, weekNumber);
  const cur = settings.currency;

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 34, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(255, 255, 255);
  doc.text(settings.stallName || 'Newtons Collectables Pokémon Stall', 15, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text('VENDOR WEEKLY SALES & PAYOUT STATEMENT', 15, 22);
  if (settings.contactEmail || settings.phone) {
    doc.setFontSize(8.5);
    doc.text(
      [settings.contactEmail, settings.phone].filter(Boolean).join('  •  '),
      15,
      28.5
    );
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(251, 191, 36);
  doc.text(`Week ${weekNumber}, ${year}`, 195, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${formatShortDate(startDate)} – ${formatShortDate(endDate)}`, 195, 21, {
    align: 'right',
  });
  doc.text(`Issued: ${formatShortDate(new Date())}`, 195, 27.5, { align: 'right' });

  // Vendor Details Card
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(15, 42, 180, 28, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, 42, 180, 28, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('VENDOR DETAILS', 20, 49);
  doc.text('SETTLEMENT STATUS', 135, 49);

  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(vendor.vendorName, 20, 57);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const subDetails = [
    vendor.boothOrSpace ? `Space: ${vendor.boothOrSpace}` : null,
    vendor.contactInfo ? `Contact: ${vendor.contactInfo}` : null,
  ]
    .filter(Boolean)
    .join('   •   ');
  doc.text(subDetails || 'Stall Consignment Vendor', 20, 64);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  if (vendor.paymentStatus === 'paid') {
    doc.setTextColor(22, 101, 52);
  } else if (vendor.paymentStatus === 'partial') {
    doc.setTextColor(180, 83, 9);
  } else {
    doc.setTextColor(51, 65, 85);
  }
  doc.text(vendor.paymentStatus.toUpperCase(), 135, 57);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    vendor.paymentReference ? `Ref: ${vendor.paymentReference}` : settings.payoutDetails || 'Bank Transfer / Cash',
    135,
    64
  );

  // Settlement Line Items Table
  const breakdownRows: string[][] = [
    ['Gross Card & Collectibles Sales', 'Total recorded stall sales for the week', formatCurrency(f.grossSales, cur)],
    [
      `Less: Stall Commission (${f.commissionRate}%)`,
      'Pitch, showcase display, till service & convention footfall fee',
      `-${formatCurrency(f.commissionAmount, cur)}`,
    ],
    [
      'Net Sales After Commission',
      'Vendor proceeds before trade-ins and cash withdrawals',
      formatCurrency(f.netSalesAfterCommission, cur),
    ],
    [
      'Less: Trade-Ins Taken In',
      vendor.tradeNotes || 'Cards / collections traded in on vendor balance',
      f.tradeTakenIn > 0 ? `-${formatCurrency(f.tradeTakenIn, cur)}` : `${cur}0.00`,
    ],
    [
      'Less: Cash Withdrawals from Till',
      vendor.cashWithdrawalNotes || 'Cash drawn during stall hours',
      f.cashWithdrawal > 0 ? `-${formatCurrency(f.cashWithdrawal, cur)}` : `${cur}0.00`,
    ],
  ];

  if (f.otherDeductions > 0 || vendor.deductionNotes) {
    breakdownRows.push([
      'Less: Other Deductions',
      vendor.deductionNotes || 'Additional stall adjustments or supplies',
      f.otherDeductions > 0 ? `-${formatCurrency(f.otherDeductions, cur)}` : `${cur}0.00`,
    ]);
  }

  autoTable(doc, {
    startY: 78,
    margin: { left: 15, right: 15 },
    head: [['Description', 'Details / Notes', 'Amount']],
    body: breakdownRows,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    columnStyles: {
      0: { cellWidth: 62, fontStyle: 'bold' },
      1: { cellWidth: 83, textColor: [71, 85, 105] },
      2: { cellWidth: 35, halign: 'right', fontStyle: 'bold' },
    },
    styles: { fontSize: 9, cellPadding: 3.5 },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.row.index === 2) {
        hookData.cell.styles.fillColor = [248, 250, 252];
      }
    },
  });

  // Final Net Payout Highlight Banner
  const afterTableY = (doc.lastAutoTable?.finalY ?? 150) + 8;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(15, afterTableY, 180, 24, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text('FINAL NET PAYOUT BALANCE', 22, afterTableY + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text('Formula: (Gross Sales − Commission) − Trade-Ins − Cash Out − Deductions', 22, afterTableY + 17);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(251, 191, 36);
  doc.text(formatCurrency(f.finalBalance, cur), 188, afterTableY + 14.5, { align: 'right' });

  // Additional Notes
  let notesY = afterTableY + 34;
  if (vendor.notes || vendor.paymentDate) {
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(15, notesY, 180, 26, 2, 2, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(15, notesY, 180, 26, 2, 2, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('ADDITIONAL NOTES & PAYMENT LOG', 20, notesY + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const noteBody = [
      vendor.paymentDate ? `Payment Date: ${vendor.paymentDate}` : null,
      vendor.notes || null,
    ]
      .filter(Boolean)
      .join('  •  ');
    const wrapped = doc.splitTextToSize(noteBody, 170);
    doc.text(wrapped, 20, notesY + 14);
    notesY += 34;
  }

  // Payout Method Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Payout Method: ${settings.payoutDetails || 'Bank Transfer / Cash at Stall Close'}  •  Managed by ${settings.ownerName || 'Stall Manager'}`,
    105,
    282,
    { align: 'center' }
  );

  const safeFile = vendor.vendorName.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`${safeFile}_Statement_Week_${weekNumber}_${year}.pdf`);
}

/**
 * Exports the full weekly sales ledger and VAT breakdown as a CSV spreadsheet.
 */
export function exportConsolidatedCsv(
  year: number,
  weekNumber: number,
  vendors: VendorLedgerEntry[],
  settings: StallSettings
): void {
  const { startDate, endDate } = getIsoWeekDateRange(year, weekNumber);
  const summary = calculateWeeklySummary(vendors, settings);
  const cur = settings.currency;

  const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;

  const rows: string[][] = [
    ['POKEMON STALL SALES LEDGER - CONSOLIDATED REPORT'],
    ['Stall Name', escapeCsv(settings.stallName)],
    ['Week Number', `Week ${weekNumber}`],
    ['Year', String(year)],
    ['Date Range', `${startDate.toISOString().slice(0, 10)} to ${endDate.toISOString().slice(0, 10)}`],
    ['Currency', cur],
    ['VAT Rate', `${settings.vatRate}% (${settings.vatTreatment})`],
    [],
    [
      'Vendor Name',
      'Booth / Space',
      'Contact',
      `Gross Sales (${cur})`,
      'Commission %',
      `Commission Earned (${cur})`,
      `Net After Commission (${cur})`,
      `Trade Taken In [Stock Income] (${cur})`,
      'Trade Notes',
      `Cash Withdrawal (${cur})`,
      'Cash Withdrawal Notes',
      `Other Deductions (${cur})`,
      'Deduction Notes',
      `Final Vendor Payout (${cur})`,
      `VAT to Save (${cur})`,
      'Payment Status',
      'Payment Reference',
    ],
  ];

  for (const v of vendors) {
    const f = calculateVendorFinancials(v, settings);
    rows.push([
      escapeCsv(v.vendorName),
      escapeCsv(v.boothOrSpace),
      escapeCsv(v.contactInfo),
      f.grossSales.toFixed(2),
      f.commissionRate.toFixed(2),
      f.commissionAmount.toFixed(2),
      f.netSalesAfterCommission.toFixed(2),
      f.tradeTakenIn.toFixed(2),
      escapeCsv(v.tradeNotes),
      f.cashWithdrawal.toFixed(2),
      escapeCsv(v.cashWithdrawalNotes),
      f.otherDeductions.toFixed(2),
      escapeCsv(v.deductionNotes),
      f.finalBalance.toFixed(2),
      f.vatAmount.toFixed(2),
      v.paymentStatus,
      escapeCsv(v.paymentReference),
    ]);
  }

  rows.push([]);
  rows.push([
    'CONSOLIDATED TOTALS',
    '',
    '',
    summary.totalGrossSales.toFixed(2),
    '',
    summary.totalCommissionMade.toFixed(2),
    '',
    summary.totalTradeTakenIn.toFixed(2),
    '',
    summary.totalCashWithdrawals.toFixed(2),
    '',
    summary.totalOtherDeductions.toFixed(2),
    '',
    summary.totalVendorPayouts.toFixed(2),
    summary.totalVatToSave.toFixed(2),
    '',
    '',
  ]);
  rows.push(['NET CASH PROFIT (Commission - VAT)', '', '', '', '', summary.netCashProfit.toFixed(2)]);
  rows.push(['TOTAL STOCK INCOME (Trade-Ins Acquired)', '', '', '', '', summary.totalStockIncome.toFixed(2)]);

  const csvContent = rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Sales_Ledger_Week_${weekNumber}_${year}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
