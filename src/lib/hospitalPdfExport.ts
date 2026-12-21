import { jsPDF } from 'jspdf';
import autoTable, { RowInput, CellHookData } from 'jspdf-autotable';
import { MAYAPADA_LOGO_DATA_URL } from '../assets/mayapadaLogo';
import { PdfExportConfig } from '../assets/defaultSignatures';
import { ActiveTab, ComputedHospitalRisk, RiskLevel } from '../types/riskRegister';
import {
  DashboardAnalytics,
  formatPercent,
  groupComputedRisks,
} from './riskEngine';

export type PdfSheetScope =
  | 'consolidated'
  | 'all-risk'
  | 'priority'
  | 'eval-all'
  | 'eval-priority'
  | 'full';

export const PDF_SCOPE_OPTIONS: Array<{
  id: PdfSheetScope;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'consolidated',
    label: 'Consolidated Risk',
    shortDesc: 'Rekapitulasi kategori & 8 kelompok risiko MFK',
  },
  {
    id: 'all-risk',
    label: 'Risk Assessment All',
    shortDesc: 'Seluruh daftar risiko, skor inheren, & mitigasi',
  },
  {
    id: 'priority',
    label: 'Risk Assessment Priority',
    shortDesc: 'Risiko prioritas lengkap dengan KPI Measurement',
  },
  {
    id: 'eval-all',
    label: 'Evaluasi Semester 1 Risk All',
    shortDesc: 'Evaluasi realisasi & residual seluruh risiko Sem.1',
  },
  {
    id: 'eval-priority',
    label: 'Evaluasi Semester 1 Risk Priority',
    shortDesc: 'Evaluasi Semester 1 khusus risiko prioritas',
  },
  {
    id: 'full',
    label: 'Semua 5 Sheet Resmi',
    shortDesc: 'Laporan lengkap 5 lembar kerja dalam 1 file PDF',
  },
];

export const SHEET_SUBTITLE_MAP: Record<Exclude<PdfSheetScope, 'full'>, string> = {
  consolidated: 'CONSOLIDATED RISK',
  'all-risk': 'RISK ASSESSMENT ALL',
  priority: 'RISK ASSESSMENT PRIORITY',
  'eval-all': 'EVALUASI SEMESTER 1 RISK ALL',
  'eval-priority': 'EVALUASI SEMESTER 1 RISK PRIORITY',
};

export function mapTabToPdfScope(tab: ActiveTab): PdfSheetScope {
  switch (tab) {
    case 'consolidated':
      return 'consolidated';
    case 'all-risk':
      return 'all-risk';
    case 'priority':
      return 'priority';
    case 'eval-semester':
    case 'eval-all':
      return 'eval-all';
    case 'eval-priority':
      return 'eval-priority';
    default:
      return 'consolidated';
  }
}

function sanitizePdfText(value: string | null | undefined): string {
  if (!value) return '—';
  const cleaned = value
    .replace(/\bK3(?:RS|L)\b/gi, 'HSE')
    .replace(/\*\*/g, '')
    .replace(/[•▪]/g, '-')
    .replace(/\r\n/g, '\n')
    .trim();
  return cleaned || '—';
}

function getLevelColors(level: RiskLevel | null): {
  fill: [number, number, number];
  text: [number, number, number];
} {
  if (level === 'High') {
    return { fill: [220, 38, 38], text: [255, 255, 255] };
  }
  if (level === 'Moderate') {
    return { fill: [245, 158, 11], text: [30, 41, 59] };
  }
  if (level === 'Low') {
    return { fill: [0, 158, 73], text: [255, 255, 255] };
  }
  return { fill: [241, 245, 249], text: [100, 116, 139] };
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withAutoTable = doc as unknown as { lastAutoTable?: { finalY?: number } };
  return typeof withAutoTable.lastAutoTable?.finalY === 'number'
    ? withAutoTable.lastAutoTable.finalY
    : fallbackY;
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  if (dataUrl.startsWith('data:image/webp')) {
    return 'WEBP';
  }
  return 'PNG';
}

/**
 * Draws the official Mayapada Hospital Kuningan vector Kop Header at the top of a page.
 * Returns the Y position (mm) where table content should begin.
 */
function drawDocumentKop(
  doc: jsPDF,
  config: PdfExportConfig,
  sheetSubtitle: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 10;
  const contentWidth = pageWidth - margin * 2;

  // Top dual brand accent strip (Mayapada Deep Blue + Hospital Green)
  doc.setFillColor(0, 59, 99);
  doc.rect(margin, 8, contentWidth * 0.72, 1.8, 'F');
  doc.setFillColor(0, 158, 73);
  doc.rect(margin + contentWidth * 0.72, 8, contentWidth * 0.28, 1.8, 'F');

  // Permanent Mayapada Hospital logo (aspect ratio 1122x329 ≈ 3.41 -> 37.5mm x 11mm)
  try {
    doc.addImage(MAYAPADA_LOGO_DATA_URL, 'PNG', margin, 12.2, 37.5, 11, undefined, 'FAST');
  } catch {
    // Fallback text if logo image fails
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 59, 99);
    doc.text('MAYAPADA HOSPITAL', margin, 19);
  }

  // Subtle vertical separator between logo and title block
  doc.setDrawColor(196, 219, 236);
  doc.setLineWidth(0.35);
  doc.line(margin + 41, 12.2, margin + 41, 25.2);

  // Instansi eyebrow
  const titleX = margin + 44.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(0, 90, 156);
  doc.text(sanitizePdfText(config.namaInstansi).toUpperCase(), titleX, 15.3);

  // Main editable document title + year
  const cleanTitle = sanitizePdfText(config.docTitle).toUpperCase();
  const cleanTahun = sanitizePdfText(config.tahun);
  const fullHeadline = cleanTitle.includes(cleanTahun)
    ? cleanTitle
    : `${cleanTitle} TAHUN ${cleanTahun}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(0, 59, 99);
  doc.text(fullHeadline, titleX, 20.6, { maxWidth: contentWidth - 110 });

  // Clean Year / optional subtitle line
  const optionalSub = config.unitLabel?.trim() ? `${sanitizePdfText(config.unitLabel)}  |  ` : '';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${optionalSub}Tahun : ${cleanTahun}`, titleX, 24.9, {
    maxWidth: contentWidth - 110,
  });

  // Right-side clean sheet badge box (sharp vector rectangle + text)
  const badgeW = 62;
  const badgeX = pageWidth - margin - badgeW;
  doc.setFillColor(240, 248, 255);
  doc.setDrawColor(184, 217, 238);
  doc.setLineWidth(0.3);
  doc.roundedRect(badgeX, 12.5, badgeW, 12.2, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(0, 158, 73);
  doc.text('LEMBAR DOKUMEN RESMI', badgeX + badgeW / 2, 16.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(0, 59, 99);
  doc.text(sheetSubtitle, badgeX + badgeW / 2, 21.8, {
    align: 'center',
    maxWidth: badgeW - 4,
  });

  // Bottom Kop divider line
  doc.setDrawColor(0, 59, 99);
  doc.setLineWidth(0.45);
  doc.line(margin, 27.6, pageWidth - margin, 27.6);

  return 31;
}

function renderConsolidatedSheet(
  doc: jsPDF,
  config: PdfExportConfig,
  analytics: DashboardAnalytics
): number {
  const startY = drawDocumentKop(doc, config, SHEET_SUBTITLE_MAP.consolidated);
  const margin = 10;

  // Compact executive summary strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(0, 59, 99);
  doc.text(
    `Ringkasan Risiko :  Total ${analytics.totalRisks} Risiko   |   Priority: ${analytics.priorityRisks}   |   High (12-25): ${analytics.highCount}   |   Moderate (5-11): ${analytics.mediumCount}   |   Low (1-4): ${analytics.lowCount}   |   Dievaluasi Sem.1: ${analytics.evaluatedCount}/${analytics.totalRisks}`,
    margin,
    startY + 2.5
  );

  // Table A: Category Consolidation
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 90, 156);
  doc.text('A. Rekapitulasi Berdasarkan Risk Category', margin, startY + 8.5);

  const catBody: RowInput[] = analytics.categoryConsolidation.rows.map((r) => [
    String(r.no),
    r.label,
    String(r.total),
    String(r.low),
    String(r.medium),
    String(r.high),
  ]);
  catBody.push([
    '',
    'TOTAL KESELURUHAN',
    String(analytics.categoryConsolidation.totals.total),
    String(analytics.categoryConsolidation.totals.low),
    String(analytics.categoryConsolidation.totals.medium),
    String(analytics.categoryConsolidation.totals.high),
  ]);

  autoTable(doc, {
    startY: startY + 10.5,
    margin: { left: margin, right: margin },
    head: [['No', 'Risk Category', 'Total', 'Low (1-4)', 'Moderate (5-11)', 'High (12-25)']],
    body: catBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.8,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [0, 59, 99],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 14 },
      1: { halign: 'left' },
      2: { halign: 'center', cellWidth: 28, fontStyle: 'bold' },
      3: { halign: 'center', cellWidth: 32 },
      4: { halign: 'center', cellWidth: 34 },
      5: { halign: 'center', cellWidth: 34 },
    },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'body' && data.row.index === catBody.length - 1) {
        data.cell.styles.fillColor = [232, 243, 252];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = [0, 59, 99];
      }
      if (data.section === 'head' && data.column.index === 3) {
        data.cell.styles.fillColor = [0, 158, 73];
      }
      if (data.section === 'head' && data.column.index === 4) {
        data.cell.styles.fillColor = [245, 158, 11];
        data.cell.styles.textColor = [30, 41, 59];
      }
      if (data.section === 'head' && data.column.index === 5) {
        data.cell.styles.fillColor = [220, 38, 38];
      }
    },
  });

  // Table B: Risk Group Consolidation (8 Kelompok MFK)
  const afterCatY = getLastTableY(doc, startY + 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 90, 156);
  doc.text('B. Rekapitulasi Berdasarkan 8 Kelompok Risiko MFK', margin, afterCatY + 7);

  const grpBody: RowInput[] = analytics.groupConsolidation.rows.map((r) => [
    String(r.no),
    r.label,
    String(r.total),
    String(r.low),
    String(r.medium),
    String(r.high),
  ]);
  grpBody.push([
    '',
    'TOTAL KESELURUHAN',
    String(analytics.groupConsolidation.totals.total),
    String(analytics.groupConsolidation.totals.low),
    String(analytics.groupConsolidation.totals.medium),
    String(analytics.groupConsolidation.totals.high),
  ]);

  autoTable(doc, {
    startY: afterCatY + 9,
    margin: { left: margin, right: margin },
    head: [['No', 'Risk Group (MFK)', 'Total', 'Low (1-4)', 'Moderate (5-11)', 'High (12-25)']],
    body: grpBody,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.8,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [0, 59, 99],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 14 },
      1: { halign: 'left' },
      2: { halign: 'center', cellWidth: 28, fontStyle: 'bold' },
      3: { halign: 'center', cellWidth: 32 },
      4: { halign: 'center', cellWidth: 34 },
      5: { halign: 'center', cellWidth: 34 },
    },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'body' && data.row.index === grpBody.length - 1) {
        data.cell.styles.fillColor = [232, 243, 252];
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor = [0, 59, 99];
      }
      if (data.section === 'head' && data.column.index === 3) {
        data.cell.styles.fillColor = [0, 158, 73];
      }
      if (data.section === 'head' && data.column.index === 4) {
        data.cell.styles.fillColor = [245, 158, 11];
        data.cell.styles.textColor = [30, 41, 59];
      }
      if (data.section === 'head' && data.column.index === 5) {
        data.cell.styles.fillColor = [220, 38, 38];
      }
    },
  });

  return getLastTableY(doc, afterCatY + 60);
}

function renderAllRiskSheet(
  doc: jsPDF,
  config: PdfExportConfig,
  risks: ComputedHospitalRisk[]
): number {
  const startY = drawDocumentKop(doc, config, SHEET_SUBTITLE_MAP['all-risk']);
  const margin = 10;
  const grouped = groupComputedRisks(risks);

  const body: RowInput[] = [];
  const rowLevelMap = new Map<number, RiskLevel>();

  grouped.forEach((grp) => {
    body.push([
      {
        content: grp.banner,
        colSpan: 12,
        styles: {
          fillColor: [46, 125, 50],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 7.2,
          halign: 'left',
          cellPadding: { top: 1.7, bottom: 1.7, left: 2.5, right: 2 },
        },
      },
    ]);

    grp.items.forEach((item) => {
      const rowIndex = body.length;
      rowLevelMap.set(rowIndex, item.inherentLevel);
      body.push([
        String(item.groupNo),
        sanitizePdfText(item.riskCategory),
        sanitizePdfText(item.risk),
        sanitizePdfText(item.penyebab),
        sanitizePdfText(item.impactDescription),
        String(item.severity),
        String(item.likelihood),
        `${item.inherentRisk}\n(${item.inherentLevel})`,
        sanitizePdfText(item.mitigationPlan),
        sanitizePdfText(item.riskOwner),
        sanitizePdfText(item.dueDate),
        item.isPriority ? 'Priority' : 'Regular',
      ]);
    });
  });

  if (body.length === 0) {
    body.push([
      {
        content: 'Belum ada data risiko pada lembar Risk Assessment All.',
        colSpan: 12,
        styles: { halign: 'center', textColor: [100, 116, 139], fontStyle: 'italic' },
      },
    ]);
  }

  autoTable(doc, {
    startY,
    margin: { left: margin, right: margin, bottom: 15 },
    head: [
      [
        'No',
        'Risk Category',
        'Risk',
        'Penyebab',
        'Impact Description',
        'S',
        'L',
        'Inherent',
        'Mitigation Plan',
        'Risk Owner',
        'Due Date',
        'Status',
      ],
    ],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.4,
      cellPadding: 1.4,
      overflow: 'linebreak',
      valign: 'top',
      lineColor: [203, 213, 225],
      lineWidth: 0.18,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [0, 59, 99],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.6,
      halign: 'center',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 7.5, halign: 'center' },
      1: { cellWidth: 20 },
      2: { cellWidth: 34 },
      3: { cellWidth: 31 },
      4: { cellWidth: 36 },
      5: { cellWidth: 7.5, halign: 'center' },
      6: { cellWidth: 7.5, halign: 'center' },
      7: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      8: { cellWidth: 66.5 },
      9: { cellWidth: 21 },
      10: { cellWidth: 14, halign: 'center' },
      11: { cellWidth: 16, halign: 'center' },
    },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'body' && data.column.index === 7) {
        const level = rowLevelMap.get(data.row.index);
        if (level) {
          const colors = getLevelColors(level);
          data.cell.styles.fillColor = colors.fill;
          data.cell.styles.textColor = colors.text;
          data.cell.styles.valign = 'middle';
        }
      }
      if (data.section === 'body' && data.column.index === 11 && data.cell.raw === 'Priority') {
        data.cell.styles.textColor = [0, 59, 99];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  return getLastTableY(doc, startY + 25);
}

function renderPrioritySheet(
  doc: jsPDF,
  config: PdfExportConfig,
  risks: ComputedHospitalRisk[]
): number {
  const startY = drawDocumentKop(doc, config, SHEET_SUBTITLE_MAP.priority);
  const margin = 10;
  const priorityRisks = risks.filter((r) => r.isPriority);
  const grouped = groupComputedRisks(priorityRisks);

  const body: RowInput[] = [];
  const rowLevelMap = new Map<number, RiskLevel>();

  grouped.forEach((grp) => {
    body.push([
      {
        content: grp.banner,
        colSpan: 11,
        styles: {
          fillColor: [46, 125, 50],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 7.2,
          halign: 'left',
          cellPadding: { top: 1.7, bottom: 1.7, left: 2.5, right: 2 },
        },
      },
    ]);

    grp.items.forEach((item, idx) => {
      const rowIndex = body.length;
      rowLevelMap.set(rowIndex, item.inherentLevel);
      body.push([
        String(idx + 1),
        sanitizePdfText(item.riskCategory),
        sanitizePdfText(item.risk),
        sanitizePdfText(item.penyebab),
        sanitizePdfText(item.impactDescription),
        String(item.severity),
        String(item.likelihood),
        `${item.inherentRisk}\n(${item.inherentLevel})`,
        sanitizePdfText(item.mitigationPlan),
        sanitizePdfText(item.measurement),
        `${sanitizePdfText(item.riskOwner)}\n[${sanitizePdfText(item.dueDate)}]`,
      ]);
    });
  });

  if (body.length === 0) {
    body.push([
      {
        content: 'Belum ada risiko yang ditandai sebagai Risk Assessment Priority.',
        colSpan: 11,
        styles: { halign: 'center', textColor: [100, 116, 139], fontStyle: 'italic' },
      },
    ]);
  }

  autoTable(doc, {
    startY,
    margin: { left: margin, right: margin, bottom: 15 },
    head: [
      [
        'No',
        'Risk Category',
        'Risk',
        'Penyebab',
        'Impact Description',
        'S',
        'L',
        'Inherent',
        'Mitigation Plan',
        'Measurement (KPI)',
        'Owner / Due Date',
      ],
    ],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.2,
      cellPadding: 1.4,
      overflow: 'linebreak',
      valign: 'top',
      lineColor: [203, 213, 225],
      lineWidth: 0.18,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [0, 59, 99],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.5,
      halign: 'center',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 7.5, halign: 'center' },
      1: { cellWidth: 19 },
      2: { cellWidth: 31 },
      3: { cellWidth: 28 },
      4: { cellWidth: 32 },
      5: { cellWidth: 7, halign: 'center' },
      6: { cellWidth: 7, halign: 'center' },
      7: { cellWidth: 15.5, halign: 'center', fontStyle: 'bold' },
      8: { cellWidth: 53 },
      9: { cellWidth: 53 },
      10: { cellWidth: 24 },
    },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'body' && data.column.index === 7) {
        const level = rowLevelMap.get(data.row.index);
        if (level) {
          const colors = getLevelColors(level);
          data.cell.styles.fillColor = colors.fill;
          data.cell.styles.textColor = colors.text;
          data.cell.styles.valign = 'middle';
        }
      }
    },
  });

  return getLastTableY(doc, startY + 25);
}

function renderEvalAllSheet(
  doc: jsPDF,
  config: PdfExportConfig,
  risks: ComputedHospitalRisk[]
): number {
  const startY = drawDocumentKop(doc, config, SHEET_SUBTITLE_MAP['eval-all']);
  const margin = 10;
  const grouped = groupComputedRisks(risks);

  const body: RowInput[] = [];
  const inherentLevelMap = new Map<number, RiskLevel>();
  const residualLevelMap = new Map<number, RiskLevel | null>();

  grouped.forEach((grp) => {
    body.push([
      {
        content: grp.banner,
        colSpan: 11,
        styles: {
          fillColor: [46, 125, 50],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 7.2,
          halign: 'left',
          cellPadding: { top: 1.7, bottom: 1.7, left: 2.5, right: 2 },
        },
      },
    ]);

    grp.items.forEach((item) => {
      const rowIndex = body.length;
      inherentLevelMap.set(rowIndex, item.inherentLevel);
      residualLevelMap.set(rowIndex, item.residualLevel);
      body.push([
        String(item.groupNo),
        sanitizePdfText(item.riskCategory),
        sanitizePdfText(item.risk),
        `${item.inherentRisk}\n(${item.inherentLevel})`,
        sanitizePdfText(item.mitigationPlan),
        sanitizePdfText(item.riskOwner),
        item.implementationSem1?.trim() ? sanitizePdfText(item.implementationSem1) : 'Belum',
        item.isEvaluatedSem1 ? String(item.evalSeveritySem1) : '—',
        item.isEvaluatedSem1 ? String(item.evalLikelihoodSem1) : '—',
        item.residualRiskScore !== null
          ? `${item.residualRiskScore}\n(${item.residualLevel})`
          : 'Belum',
        item.achievementRpnSem1 !== null ? formatPercent(item.achievementRpnSem1, 0) : '—',
      ]);
    });
  });

  if (body.length === 0) {
    body.push([
      {
        content: 'Belum ada data evaluasi Semester 1.',
        colSpan: 11,
        styles: { halign: 'center', textColor: [100, 116, 139], fontStyle: 'italic' },
      },
    ]);
  }

  autoTable(doc, {
    startY,
    margin: { left: margin, right: margin, bottom: 15 },
    head: [
      [
        'No',
        'Risk Category',
        'Risk',
        'Inherent',
        'Mitigation Plan',
        'Risk Owner',
        'Impl. Sem.1',
        'S',
        'L',
        'Residual',
        'RPN Sem.1',
      ],
    ],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.4,
      cellPadding: 1.4,
      overflow: 'linebreak',
      valign: 'top',
      lineColor: [203, 213, 225],
      lineWidth: 0.18,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [0, 59, 99],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.5,
      halign: 'center',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 21 },
      2: { cellWidth: 46 },
      3: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 86 },
      5: { cellWidth: 24 },
      6: { cellWidth: 23, halign: 'center' },
      7: { cellWidth: 8, halign: 'center' },
      8: { cellWidth: 8, halign: 'center' },
      9: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      10: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'body' && data.column.index === 3) {
        const level = inherentLevelMap.get(data.row.index);
        if (level) {
          const colors = getLevelColors(level);
          data.cell.styles.fillColor = colors.fill;
          data.cell.styles.textColor = colors.text;
          data.cell.styles.valign = 'middle';
        }
      }
      if (data.section === 'body' && data.column.index === 9) {
        const level = residualLevelMap.get(data.row.index) ?? null;
        if (level) {
          const colors = getLevelColors(level);
          data.cell.styles.fillColor = colors.fill;
          data.cell.styles.textColor = colors.text;
          data.cell.styles.valign = 'middle';
        }
      }
    },
  });

  return getLastTableY(doc, startY + 25);
}

function renderEvalPrioritySheet(
  doc: jsPDF,
  config: PdfExportConfig,
  risks: ComputedHospitalRisk[]
): number {
  const startY = drawDocumentKop(doc, config, SHEET_SUBTITLE_MAP['eval-priority']);
  const margin = 10;
  const priorityRisks = risks.filter((r) => r.isPriority);
  const grouped = groupComputedRisks(priorityRisks);

  const body: RowInput[] = [];
  const inherentLevelMap = new Map<number, RiskLevel>();
  const residualLevelMap = new Map<number, RiskLevel | null>();

  grouped.forEach((grp) => {
    body.push([
      {
        content: grp.banner,
        colSpan: 11,
        styles: {
          fillColor: [46, 125, 50],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 7.2,
          halign: 'left',
          cellPadding: { top: 1.7, bottom: 1.7, left: 2.5, right: 2 },
        },
      },
    ]);

    grp.items.forEach((item, idx) => {
      const rowIndex = body.length;
      inherentLevelMap.set(rowIndex, item.inherentLevel);
      residualLevelMap.set(rowIndex, item.residualLevel);
      body.push([
        String(idx + 1),
        sanitizePdfText(item.riskCategory),
        sanitizePdfText(item.risk),
        `${item.inherentRisk}\n(${item.inherentLevel})`,
        sanitizePdfText(item.mitigationPlan),
        sanitizePdfText(item.measurement),
        item.implementationSem1?.trim() ? sanitizePdfText(item.implementationSem1) : 'Belum',
        item.isEvaluatedSem1 ? String(item.evalSeveritySem1) : '—',
        item.isEvaluatedSem1 ? String(item.evalLikelihoodSem1) : '—',
        item.residualRiskScore !== null
          ? `${item.residualRiskScore}\n(${item.residualLevel})`
          : 'Belum',
        item.achievementRpnSem1 !== null ? formatPercent(item.achievementRpnSem1, 0) : '—',
      ]);
    });
  });

  if (body.length === 0) {
    body.push([
      {
        content: 'Belum ada data evaluasi Semester 1 untuk Risk Priority.',
        colSpan: 11,
        styles: { halign: 'center', textColor: [100, 116, 139], fontStyle: 'italic' },
      },
    ]);
  }

  autoTable(doc, {
    startY,
    margin: { left: margin, right: margin, bottom: 15 },
    head: [
      [
        'No',
        'Risk Category',
        'Risk',
        'Inherent',
        'Mitigation Plan',
        'Measurement (KPI)',
        'Impl. Sem.1',
        'S',
        'L',
        'Residual',
        'RPN Sem.1',
      ],
    ],
    body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.2,
      cellPadding: 1.35,
      overflow: 'linebreak',
      valign: 'top',
      lineColor: [203, 213, 225],
      lineWidth: 0.18,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [0, 59, 99],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.4,
      halign: 'center',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 7.5, halign: 'center' },
      1: { cellWidth: 19 },
      2: { cellWidth: 38 },
      3: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 64 },
      5: { cellWidth: 64.5 },
      6: { cellWidth: 19, halign: 'center' },
      7: { cellWidth: 7.5, halign: 'center' },
      8: { cellWidth: 7.5, halign: 'center' },
      9: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
      10: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (data: CellHookData) => {
      if (data.section === 'body' && data.column.index === 3) {
        const level = inherentLevelMap.get(data.row.index);
        if (level) {
          const colors = getLevelColors(level);
          data.cell.styles.fillColor = colors.fill;
          data.cell.styles.textColor = colors.text;
          data.cell.styles.valign = 'middle';
        }
      }
      if (data.section === 'body' && data.column.index === 9) {
        const level = residualLevelMap.get(data.row.index) ?? null;
        if (level) {
          const colors = getLevelColors(level);
          data.cell.styles.fillColor = colors.fill;
          data.cell.styles.textColor = colors.text;
          data.cell.styles.valign = 'middle';
        }
      }
    },
  });

  return getLastTableY(doc, startY + 25);
}

/**
 * Draws active signature blocks cleanly at the bottom of the final page with
 * automatic proportional alignment (3 cols / 2 cols / 1 right-aligned col / 0 hidden).
 */
function drawBottomSignatureBlocks(
  doc: jsPDF,
  config: PdfExportConfig,
  lastContentY: number
): void {
  const activeSignatures = config.signatures.filter((s) => s.enabled);
  if (activeSignatures.length === 0) return;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const blockHeight = 37;
  const bottomSafeLimit = pageHeight - 13;

  let blockTopY = lastContentY + 9;
  if (blockTopY + blockHeight > bottomSafeLimit) {
    doc.addPage();
    blockTopY = 26;
  } else {
    // Keep neatly anchored toward the bottom if there is generous room on the final page
    const anchoredBottomY = bottomSafeLimit - blockHeight;
    if (anchoredBottomY > blockTopY && anchoredBottomY - blockTopY < 55) {
      blockTopY = anchoredBottomY;
    }
  }

  // Subtle horizontal divider above signature area
  doc.setDrawColor(214, 229, 240);
  doc.setLineWidth(0.25);
  doc.line(margin, blockTopY - 3, pageWidth - margin, blockTopY - 3);

  const count = activeSignatures.length;
  let centers: number[] = [];
  if (count === 3) {
    centers = [margin + 46, pageWidth / 2, pageWidth - margin - 46];
  } else if (count === 2) {
    centers = [margin + 68, pageWidth - margin - 68];
  } else {
    centers = [pageWidth - margin - 50];
  }

  activeSignatures.forEach((sig, index) => {
    const centerX = centers[index] ?? pageWidth / 2;

    // Role label (Dibuat oleh: / Mengetahui:)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.setTextColor(51, 65, 85);
    doc.text(sanitizePdfText(sig.roleLabel), centerX, blockTopY + 3, {
      align: 'center',
      maxWidth: 74,
    });

    // Transparent signature image OR clean blank wet-signature area
    if (sig.imageDataUrl) {
      try {
        const format = detectImageFormat(sig.imageDataUrl);
        doc.addImage(
          sig.imageDataUrl,
          format,
          centerX - 21,
          blockTopY + 5.2,
          42,
          15.5,
          undefined,
          'FAST'
        );
      } catch {
        // Leave clean space if an unsupported image format was provided
      }
    }

    // Crisp signature underline
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.28);
    doc.line(centerX - 28, blockTopY + 23.2, centerX + 28, blockTopY + 23.2);

    // Official Name (bold editable vector text)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(0, 59, 99);
    doc.text(sanitizePdfText(sig.name), centerX, blockTopY + 28, {
      align: 'center',
      maxWidth: 78,
    });

    // Job Title (editable vector text)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(sanitizePdfText(sig.title), centerX, blockTopY + 32.6, {
      align: 'center',
      maxWidth: 78,
    });
  });
}

function drawPageFooters(doc: jsPDF, config: PdfExportConfig): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;

  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 9.5, pageWidth - margin, pageHeight - 9.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${sanitizePdfText(config.namaInstansi)}  ·  FMSGA  ·  Tahun ${sanitizePdfText(config.tahun)}`,
      margin,
      pageHeight - 5.2
    );

    doc.text(
      `Halaman ${page} dari ${totalPages}`,
      pageWidth - margin,
      pageHeight - 5.2,
      { align: 'right' }
    );
  }
}

export function exportHospitalPdfDocument(params: {
  scope: PdfSheetScope;
  config: PdfExportConfig;
  risks: ComputedHospitalRisk[];
  analytics: DashboardAnalytics;
}): void {
  const { scope, config, risks, analytics } = params;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  let finalY = 35;

  if (scope === 'consolidated') {
    finalY = renderConsolidatedSheet(doc, config, analytics);
  } else if (scope === 'all-risk') {
    finalY = renderAllRiskSheet(doc, config, risks);
  } else if (scope === 'priority') {
    finalY = renderPrioritySheet(doc, config, risks);
  } else if (scope === 'eval-all') {
    finalY = renderEvalAllSheet(doc, config, risks);
  } else if (scope === 'eval-priority') {
    finalY = renderEvalPrioritySheet(doc, config, risks);
  } else {
    renderConsolidatedSheet(doc, config, analytics);
    doc.addPage();
    renderAllRiskSheet(doc, config, risks);
    doc.addPage();
    renderPrioritySheet(doc, config, risks);
    doc.addPage();
    renderEvalAllSheet(doc, config, risks);
    doc.addPage();
    finalY = renderEvalPrioritySheet(doc, config, risks);
  }

  drawBottomSignatureBlocks(doc, config, finalY);
  drawPageFooters(doc, config);

  const safeScopeSlug =
    scope === 'full'
      ? 'Lengkap_5_Sheet'
      : scope === 'consolidated'
        ? 'Consolidated_Risk'
        : scope === 'all-risk'
          ? 'Risk_Assessment_All'
          : scope === 'priority'
            ? 'Risk_Assessment_Priority'
            : scope === 'eval-all'
              ? 'Evaluasi_Sem1_All'
              : 'Evaluasi_Sem1_Priority';

  const safeYear = (config.tahun || String(new Date().getFullYear())).replace(/[^0-9A-Za-z_-]/g, '');
  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`Risk_Assessment_FMSGA_MHK_${safeScopeSlug}_${safeYear}_${stamp}.pdf`);
}
