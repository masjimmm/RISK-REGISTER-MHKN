import ExcelJS from 'exceljs';
import {
  ComputedHospitalRisk,
  DocumentMetadata,
  HospitalWorkbookState,
} from '../types/riskRegister';
import {
  RISK_CATEGORIES,
  RISK_GROUPS,
  computeDashboardAnalytics,
  computeHospitalRisks,
  getRiskLevel,
  groupComputedRisks,
} from './riskEngine';
import {
  MAYAPADA_LOGO_BASE64,
  MAYAPADA_LOGO_HEIGHT,
  MAYAPADA_LOGO_WIDTH,
} from '../assets/mayapadaLogo';
import { GOOGLE_APPS_SCRIPT_CODE } from './gasSync';

const FONT_NAME = 'Calibri';

const COLOR = {
  deepBlue: 'FF003B63',
  primaryBlue: 'FF005A9C',
  medicalGreen: 'FF009E49',
  darkGreen: 'FF2E7D32',
  evalGreenDark: 'FF007A3D',
  softIce: 'FFF2F8FC',
  totalBg: 'FFE6F1F8',
  white: 'FFFFFFFF',
  textDark: 'FF0F172A',
  textMuted: 'FF475569',
  border: 'FFCBD5E1',
  borderDark: 'FF002D4C',
  lowFill: 'FFDCFCE7',
  lowText: 'FF15803D',
  medFill: 'FFFEF3C7',
  medText: 'FFB45309',
  highFill: 'FFFEE2E2',
  highText: 'FFB91C1C',
  highHeader: 'FFDC2626',
  medHeader: 'FFF59E0B',
  pendingRow: 'FFFDE68A',
};

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLOR.border } },
  left: { style: 'thin', color: { argb: COLOR.border } },
  bottom: { style: 'thin', color: { argb: COLOR.border } },
  right: { style: 'thin', color: { argb: COLOR.border } },
};

const headerBorder: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: COLOR.borderDark } },
  left: { style: 'thin', color: { argb: COLOR.borderDark } },
  bottom: { style: 'medium', color: { argb: COLOR.borderDark } },
  right: { style: 'thin', color: { argb: COLOR.borderDark } },
};

function colLetter(colIdx: number): string {
  let n = colIdx;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function estimateRowHeight(texts: string[], minHeight = 24): number {
  let maxLines = 1;
  texts.forEach((txt) => {
    if (!txt) return;
    const paragraphs = txt.split('\n');
    let lines = 0;
    paragraphs.forEach((p) => {
      lines += Math.max(1, Math.ceil(p.length / 42));
    });
    if (lines > maxLines) maxLines = lines;
  });
  return Math.max(minHeight, Math.min(220, maxLines * 15 + 10));
}

function applyRiskScoreStyle(cell: ExcelJS.Cell, score: number | null) {
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  if (score === null || score <= 0) {
    cell.font = { name: FONT_NAME, size: 10, italic: true, color: { argb: COLOR.medText } };
    return;
  }
  const level = getRiskLevel(score);
  if (level === 'High') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.highFill } };
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.highText } };
  } else if (level === 'Moderate') {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.medFill } };
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.medText } };
  } else {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.lowFill } };
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.lowText } };
  }
}

/**
 * Official Mayapada Hospital Kuningan Excel worksheet header (Rows 1–4)
 * with embedded permanent Mayapada Hospital PNG logo in the top-right corner.
 */
function renderCleanSheetHeader(
  ws: ExcelJS.Worksheet,
  logoImageId: number,
  totalCols: number,
  title: string,
  metadata: DocumentMetadata
) {
  const titleEndColIdx = Math.max(3, totalCols - 2);
  const titleEndCol = colLetter(titleEndColIdx);
  const unitDesc =
    metadata.unitFullName && !metadata.unitFullName.includes('(')
      ? metadata.unitFullName
      : 'Facility Management Service dan General Affairs';

  ws.getRow(1).height = 24;
  ws.getRow(2).height = 19;
  ws.getRow(3).height = 19;
  ws.getRow(4).height = 10;

  ws.mergeCells(`A1:${titleEndCol}1`);
  const titleCell = ws.getCell('A1');
  titleCell.value = title;
  titleCell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR.deepBlue } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  ws.mergeCells(`A2:${titleEndCol}2`);
  const instCell = ws.getCell('A2');
  instCell.value = metadata.namaInstansi;
  instCell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.primaryBlue } };
  instCell.alignment = { vertical: 'middle', horizontal: 'left' };

  ws.mergeCells(`A3:${titleEndCol}3`);
  const unitCell = ws.getCell('A3');
  unitCell.value = `Tahun : ${metadata.tahun}`;
  unitCell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.textDark } };
  unitCell.alignment = { vertical: 'middle', horizontal: 'left' };

  // Place permanent Mayapada Hospital logo proportionally at top-right corner of header
  const logoHeightPx = 48;
  const logoWidthPx = Math.round((MAYAPADA_LOGO_WIDTH / MAYAPADA_LOGO_HEIGHT) * logoHeightPx);
  ws.addImage(logoImageId, {
    tl: { col: Math.max(1, totalCols - 2.15), row: 0.25 },
    ext: { width: logoWidthPx, height: logoHeightPx },
  });
}

function addGroupBannerRow(
  ws: ExcelJS.Worksheet,
  rowIdx: number,
  totalCols: number,
  bannerText: string
) {
  ws.mergeCells(rowIdx, 1, rowIdx, totalCols);
  const cell = ws.getCell(rowIdx, 1);
  cell.value = bannerText;
  cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.white } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.darkGreen } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  ws.getRow(rowIdx).height = 22;
  for (let c = 1; c <= totalCols; c++) {
    ws.getCell(rowIdx, c).border = headerBorder;
  }
}

async function buildHospitalWorkbook(
  state: HospitalWorkbookState,
  options?: { includeMasterSyncSheet?: boolean; gasUrl?: string }
): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = `${state.metadata.namaInstansi} - Risk Register FMSGA`;
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const logoImageId = wb.addImage({
    base64: MAYAPADA_LOGO_BASE64,
    extension: 'png',
  });

  const computedRisks = computeHospitalRisks(state.risks);
  const groupedAll = groupComputedRisks(computedRisks);
  const priorityRisks = computedRisks.filter((r) => r.isPriority);
  const groupedPriority = groupComputedRisks(priorityRisks);
  const analytics = computeDashboardAnalytics(computedRisks);

  const sheet1RowMap = new Map<string, number>();

  /* ==========================================================================
   * SHEET 1: Risk Assessment All Risk (Columns A..L)
   * ======================================================================== */
  const ws1 = wb.addWorksheet('Risk Assessment All Risk', {
    views: [{ state: 'frozen', ySplit: 5, xSplit: 2 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws1.columns = [
    { width: 8 },  // A: Nomor
    { width: 22 }, // B: RISK CATEGORY
    { width: 26 }, // C: RISK GROUP
    { width: 34 }, // D: RISK
    { width: 34 }, // E: PENYEBAB
    { width: 38 }, // F: IMPACT DESCRIPTION
    { width: 12 }, // G: SEVERITY
    { width: 13 }, // H: LIKELIHOOD
    { width: 15 }, // I: INHERENT RISK
    { width: 40 }, // J: MITIGATION PLAN
    { width: 20 }, // K: RISK OWNER
    { width: 13 }, // L: DUE DATE
  ];

  renderCleanSheetHeader(
    ws1,
    logoImageId,
    12,
    `RISK ASSESSMENT ${state.metadata.tahun}`,
    state.metadata
  );

  const s1Headers = [
    'Nomor',
    'RISK CATEGORY',
    'RISK GROUP',
    'RISK',
    'PENYEBAB',
    'IMPACT DESCRIPTION',
    'SEVERITY',
    'LIKELIHOOD',
    'INHERENT RISK',
    'MITIGATION PLAN',
    'RISK OWNER',
    'DUE DATE',
  ];
  const s1HeaderRow = ws1.getRow(5);
  s1HeaderRow.height = 30;
  s1Headers.forEach((h, i) => {
    const cell = s1HeaderRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.deepBlue } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder;
  });

  let curRow1 = 6;
  groupedAll.forEach((grp) => {
    addGroupBannerRow(ws1, curRow1, 12, grp.banner);
    curRow1 += 1;

    grp.items.forEach((item, idx) => {
      const r = ws1.getRow(curRow1);
      sheet1RowMap.set(item.uid, curRow1);
      const zebraBg = idx % 2 === 1 ? COLOR.softIce : COLOR.white;

      r.getCell(1).value = item.groupNo;
      r.getCell(2).value = item.riskCategory;
      r.getCell(3).value = item.riskGroup;
      r.getCell(4).value = item.risk;
      r.getCell(5).value = item.penyebab;
      r.getCell(6).value = item.impactDescription;
      r.getCell(7).value = item.severity;
      r.getCell(8).value = item.likelihood;
      r.getCell(9).value = {
        formula: `G${curRow1}*H${curRow1}`,
        result: item.inherentRisk,
      };
      r.getCell(10).value = item.mitigationPlan;
      r.getCell(11).value = item.riskOwner;
      r.getCell(12).value = item.dueDate;

      for (let c = 1; c <= 12; c++) {
        const cell = r.getCell(c);
        cell.border = thinBorder;
        cell.font = { name: FONT_NAME, size: 10, color: { argb: COLOR.textDark } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraBg } };
        cell.alignment = {
          vertical: 'middle',
          horizontal:
            c === 1 || c === 2 || c === 7 || c === 8 || c === 9 || c === 12 ? 'center' : 'left',
          wrapText: true,
        };
      }
      r.getCell(1).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
      r.getCell(7).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
      r.getCell(8).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
      applyRiskScoreStyle(r.getCell(9), item.inherentRisk);

      r.height = estimateRowHeight([
        item.risk,
        item.penyebab,
        item.impactDescription,
        item.mitigationPlan,
        item.riskOwner,
      ]);

      curRow1 += 1;
    });
  });

  const lastRowSheet1 = Math.max(6, curRow1 - 1);

  /* ==========================================================================
   * SHEET 2: Consolidated Risk (Two Side-by-Side Automatic Formula Tables)
   * ======================================================================== */
  const ws2 = wb.addWorksheet('Consolidated Risk', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
    },
  });

  ws2.columns = [
    { width: 8 },  // A: Nomor
    { width: 26 }, // B: RISK CATEGORY
    { width: 13 }, // C: Total Risks
    { width: 11 }, // D: Low
    { width: 11 }, // E: Moderate
    { width: 11 }, // F: High
    { width: 4 },  // G: Spacer
    { width: 8 },  // H: Nomor
    { width: 34 }, // I: RISK GROUP
    { width: 13 }, // J: Total Risks
    { width: 11 }, // K: Low
    { width: 11 }, // L: Moderate
    { width: 11 }, // M: High
  ];

  renderCleanSheetHeader(
    ws2,
    logoImageId,
    13,
    `RISK ASSESSMENT FMSGA TAHUN ${state.metadata.tahun}`,
    state.metadata
  );

  ws2.mergeCells('A5:F5');
  const leftBanner = ws2.getCell('A5');
  leftBanner.value = `RISK ASSESSMENT FMSGA ${state.metadata.tahun} BERDASARKAN RISK CATEGORY`;
  leftBanner.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
  leftBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.deepBlue } };
  leftBanner.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

  ws2.mergeCells('H5:M5');
  const rightBanner = ws2.getCell('H5');
  rightBanner.value = `RISK ASSESSMENT FMSGA ${state.metadata.tahun} BERDASARKAN RISK GROUP`;
  rightBanner.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
  rightBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.deepBlue } };
  rightBanner.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  ws2.getRow(5).height = 28;

  const leftCols = ['Nomor', 'RISK CATEGORY', 'Total Risks', 'Low', 'Moderate', 'High'];
  const rightCols = ['Nomor', 'RISK GROUP', 'Total Risks', 'Low', 'Moderate', 'High'];
  const r6 = ws2.getRow(6);
  r6.height = 24;

  const styleConsolHeader = (cell: ExcelJS.Cell, label: string) => {
    cell.value = label;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder;
    if (label === 'Low') {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.medicalGreen } };
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
    } else if (label === 'Moderate') {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.medHeader } };
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.textDark } };
    } else if (label === 'High') {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.highHeader } };
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
    } else {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.primaryBlue } };
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
    }
  };

  leftCols.forEach((h, i) => styleConsolHeader(r6.getCell(i + 1), h));
  rightCols.forEach((h, i) => styleConsolHeader(r6.getCell(i + 8), h));

  const s1CatRange = `'Risk Assessment All Risk'!$B$6:$B$${lastRowSheet1}`;
  const s1GrpRange = `'Risk Assessment All Risk'!$C$6:$C$${lastRowSheet1}`;
  const s1ScoreRange = `'Risk Assessment All Risk'!$I$6:$I$${lastRowSheet1}`;

  const maxConsolRows = Math.max(RISK_CATEGORIES.length, RISK_GROUPS.length);

  for (let i = 0; i < maxConsolRows; i++) {
    const rowNum = 7 + i;
    const row = ws2.getRow(rowNum);
    row.height = 22;
    const zebra = i % 2 === 1 ? COLOR.softIce : COLOR.white;

    const styledCols: number[] = [];

    if (i < RISK_CATEGORIES.length) {
      const cat = RISK_CATEGORIES[i];
      const catStat = analytics.categoryConsolidation.rows[i];
      row.getCell(1).value = i + 1;
      row.getCell(2).value = cat;
      row.getCell(3).value = { formula: `COUNTIF(${s1CatRange},B${rowNum})`, result: catStat.total };
      row.getCell(4).value = {
        formula: `SUMPRODUCT((${s1CatRange}=B${rowNum})*(ISNUMBER(${s1ScoreRange}))*(${s1ScoreRange}>=1)*(${s1ScoreRange}<=4))`,
        result: catStat.low,
      };
      row.getCell(5).value = {
        formula: `SUMPRODUCT((${s1CatRange}=B${rowNum})*(ISNUMBER(${s1ScoreRange}))*(${s1ScoreRange}>=5)*(${s1ScoreRange}<=11))`,
        result: catStat.medium,
      };
      row.getCell(6).value = {
        formula: `SUMPRODUCT((${s1CatRange}=B${rowNum})*(ISNUMBER(${s1ScoreRange}))*(${s1ScoreRange}>=12))`,
        result: catStat.high,
      };
      styledCols.push(1, 2, 3, 4, 5, 6);
    }

    if (i < RISK_GROUPS.length) {
      const grp = RISK_GROUPS[i];
      const grpStat = analytics.groupConsolidation.rows[i];
      row.getCell(8).value = i + 1;
      row.getCell(9).value = grp;
      row.getCell(10).value = { formula: `COUNTIF(${s1GrpRange},I${rowNum})`, result: grpStat.total };
      row.getCell(11).value = {
        formula: `SUMPRODUCT((${s1GrpRange}=I${rowNum})*(ISNUMBER(${s1ScoreRange}))*(${s1ScoreRange}>=1)*(${s1ScoreRange}<=4))`,
        result: grpStat.low,
      };
      row.getCell(12).value = {
        formula: `SUMPRODUCT((${s1GrpRange}=I${rowNum})*(ISNUMBER(${s1ScoreRange}))*(${s1ScoreRange}>=5)*(${s1ScoreRange}<=11))`,
        result: grpStat.medium,
      };
      row.getCell(13).value = {
        formula: `SUMPRODUCT((${s1GrpRange}=I${rowNum})*(ISNUMBER(${s1ScoreRange}))*(${s1ScoreRange}>=12))`,
        result: grpStat.high,
      };
      styledCols.push(8, 9, 10, 11, 12, 13);
    }

    styledCols.forEach((c) => {
      const cell = row.getCell(c);
      cell.border = thinBorder;
      cell.font = { name: FONT_NAME, size: 10, color: { argb: COLOR.textDark } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: c === 2 || c === 9 ? 'left' : 'center',
      };
      if (c === 4 || c === 11) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.lowFill } };
        cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.lowText } };
      } else if (c === 5 || c === 12) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.medFill } };
        cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.medText } };
      } else if (c === 6 || c === 13) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.highFill } };
        cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.highText } };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebra } };
        if (c === 3 || c === 10) {
          cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
        }
      }
    });
  }

  const catLastRow = 6 + RISK_CATEGORIES.length;
  const catTotalRowIdx = catLastRow + 1;
  const grpLastRow = 6 + RISK_GROUPS.length;
  const grpTotalRowIdx = grpLastRow + 1;

  const catTotalRow = ws2.getRow(catTotalRowIdx);
  catTotalRow.height = 25;
  ws2.mergeCells(`A${catTotalRowIdx}:B${catTotalRowIdx}`);
  ws2.getCell(`A${catTotalRowIdx}`).value = 'Total Risks';
  ws2.getCell(`C${catTotalRowIdx}`).value = { formula: `SUM(C7:C${catLastRow})`, result: analytics.categoryConsolidation.totals.total };
  ws2.getCell(`D${catTotalRowIdx}`).value = { formula: `SUM(D7:D${catLastRow})`, result: analytics.categoryConsolidation.totals.low };
  ws2.getCell(`E${catTotalRowIdx}`).value = { formula: `SUM(E7:E${catLastRow})`, result: analytics.categoryConsolidation.totals.medium };
  ws2.getCell(`F${catTotalRowIdx}`).value = { formula: `SUM(F7:F${catLastRow})`, result: analytics.categoryConsolidation.totals.high };

  [1, 2, 3, 4, 5, 6].forEach((c) => {
    const cell = catTotalRow.getCell(c);
    cell.border = headerBorder;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.totalBg } };
    cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.deepBlue } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 1 ? 'right' : 'center',
    };
  });

  const grpTotalRow = ws2.getRow(grpTotalRowIdx);
  grpTotalRow.height = 25;
  ws2.mergeCells(`H${grpTotalRowIdx}:I${grpTotalRowIdx}`);
  ws2.getCell(`H${grpTotalRowIdx}`).value = 'Total Risks';
  ws2.getCell(`J${grpTotalRowIdx}`).value = { formula: `SUM(J7:J${grpLastRow})`, result: analytics.groupConsolidation.totals.total };
  ws2.getCell(`K${grpTotalRowIdx}`).value = { formula: `SUM(K7:K${grpLastRow})`, result: analytics.groupConsolidation.totals.low };
  ws2.getCell(`L${grpTotalRowIdx}`).value = { formula: `SUM(L7:L${grpLastRow})`, result: analytics.groupConsolidation.totals.medium };
  ws2.getCell(`M${grpTotalRowIdx}`).value = { formula: `SUM(M7:M${grpLastRow})`, result: analytics.groupConsolidation.totals.high };

  [8, 9, 10, 11, 12, 13].forEach((c) => {
    const cell = grpTotalRow.getCell(c);
    cell.border = headerBorder;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.totalBg } };
    cell.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.deepBlue } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: c === 8 ? 'right' : 'center',
    };
  });

  /* ==========================================================================
   * SHEET 3: Risk Assessment Priority (Columns A..L)
   * ======================================================================== */
  const ws3 = wb.addWorksheet('Risk Assessment Priority', {
    views: [{ state: 'frozen', ySplit: 5, xSplit: 2 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws3.columns = [
    { width: 8 },  // A: Nomor
    { width: 20 }, // B: RISK CATEGORY
    { width: 32 }, // C: RISK
    { width: 32 }, // D: PENYEBAB
    { width: 36 }, // E: IMPACT DESCRIPTION
    { width: 12 }, // F: SEVERITY
    { width: 13 }, // G: LIKELIHOOD
    { width: 14 }, // H: INHERENT RISK
    { width: 38 }, // I: MITIGATION PLAN
    { width: 40 }, // J: MEASUREMENT
    { width: 20 }, // K: RISK OWNER
    { width: 12 }, // L: DUE DATE
  ];

  renderCleanSheetHeader(
    ws3,
    logoImageId,
    12,
    `RISK ASSESSMENT PRIORITY TAHUN ${state.metadata.tahun}`,
    state.metadata
  );

  const s3Headers = [
    'Nomor',
    'RISK CATEGORY',
    'RISK',
    'PENYEBAB',
    'IMPACT DESCRIPTION',
    'SEVERITY',
    'LIKELIHOOD',
    'INHERENT RISK',
    'MITIGATION PLAN',
    'MEASUREMENT',
    'RISK OWNER',
    'DUE DATE',
  ];
  const s3HeaderRow = ws3.getRow(5);
  s3HeaderRow.height = 30;
  s3Headers.forEach((h, i) => {
    const cell = s3HeaderRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: i === 9 ? COLOR.primaryBlue : COLOR.deepBlue },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder;
  });

  let curRow3 = 6;
  groupedPriority.forEach((grp) => {
    addGroupBannerRow(ws3, curRow3, 12, grp.banner);
    curRow3 += 1;

    grp.items.forEach((item, idx) => {
      const r = ws3.getRow(curRow3);
      const zebraBg = idx % 2 === 1 ? COLOR.softIce : COLOR.white;

      r.getCell(1).value = item.groupNo;
      r.getCell(2).value = item.riskCategory;
      r.getCell(3).value = item.risk;
      r.getCell(4).value = item.penyebab;
      r.getCell(5).value = item.impactDescription;
      r.getCell(6).value = item.severity;
      r.getCell(7).value = item.likelihood;
      r.getCell(8).value = {
        formula: `F${curRow3}*G${curRow3}`,
        result: item.inherentRisk,
      };
      r.getCell(9).value = item.mitigationPlan;
      r.getCell(10).value = item.measurement;
      r.getCell(11).value = item.riskOwner;
      r.getCell(12).value = item.dueDate;

      for (let c = 1; c <= 12; c++) {
        const cell = r.getCell(c);
        cell.border = thinBorder;
        cell.font = { name: FONT_NAME, size: 10, color: { argb: COLOR.textDark } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraBg } };
        cell.alignment = {
          vertical: 'middle',
          horizontal:
            c === 1 || c === 2 || c === 6 || c === 7 || c === 8 || c === 12 ? 'center' : 'left',
          wrapText: true,
        };
      }
      r.getCell(1).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
      r.getCell(6).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
      r.getCell(7).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
      applyRiskScoreStyle(r.getCell(8), item.inherentRisk);

      r.height = estimateRowHeight([
        item.risk,
        item.penyebab,
        item.impactDescription,
        item.mitigationPlan,
        item.measurement,
        item.riskOwner,
      ]);

      curRow3 += 1;
    });
  });

  /* ==========================================================================
   * SHEET 4: Evaluasi Semester 1 Priority (Columns A..N — 28-char Excel tab limit compliant)
   * ======================================================================== */
  const ws4 = wb.addWorksheet('Evaluasi Semester 1 Priority', {
    views: [{ state: 'frozen', ySplit: 6, xSplit: 2 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws4.columns = [
    { width: 8 },  // A: Nomor
    { width: 20 }, // B: RISK CATEGORY
    { width: 32 }, // C: RISK
    { width: 32 }, // D: PENYEBAB
    { width: 34 }, // E: IMPACT DESCRIPTION
    { width: 11 }, // F: SEVERITY
    { width: 12 }, // G: LIKELIHOOD
    { width: 14 }, // H: INHERENT RISK
    { width: 36 }, // I: MITIGATION PLAN
    { width: 36 }, // J: MEASUREMENT
    { width: 11 }, // K: RESIDUAL SEVERITY
    { width: 12 }, // L: RESIDUAL LIKELIHOOD
    { width: 14 }, // M: RESIDUAL RISK SCORE
    { width: 18 }, // N: ACHIEVEMENTS OF RPN SEMESTER 1
  ];

  renderCleanSheetHeader(
    ws4,
    logoImageId,
    14,
    `EVALUASI SEMESTER 1 RISK PRIORITY TAHUN ${state.metadata.tahun}`,
    state.metadata
  );

  ws4.getRow(5).height = 24;
  ws4.getRow(6).height = 24;

  const s4BaseHeaders = [
    'Nomor',
    'RISK CATEGORY',
    'RISK',
    'PENYEBAB',
    'IMPACT DESCRIPTION',
    'SEVERITY',
    'LIKELIHOOD',
    'INHERENT RISK',
    'MITIGATION PLAN',
    'MEASUREMENT',
  ];
  s4BaseHeaders.forEach((h, i) => {
    const col = i + 1;
    ws4.mergeCells(5, col, 6, col);
    const cell = ws4.getCell(5, col);
    cell.value = h;
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLOR.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.deepBlue } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    ws4.getCell(5, col).border = headerBorder;
    ws4.getCell(6, col).border = headerBorder;
  });

  ws4.mergeCells('K5:M5');
  const monHdr = ws4.getCell('K5');
  monHdr.value = 'MONITORING & EVALUASI';
  monHdr.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
  monHdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.evalGreenDark } };
  monHdr.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = 11; c <= 13; c++) ws4.getCell(5, c).border = headerBorder;

  ['SEVERITY', 'LIKELIHOOD', 'RISK SCORE'].forEach((sub, idx) => {
    const cell = ws4.getCell(6, 11 + idx);
    cell.value = sub;
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLOR.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.medicalGreen } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder;
  });

  ws4.mergeCells('N5:N6');
  const rpnHdr4 = ws4.getCell('N5');
  rpnHdr4.value = 'ACHIEVEMENTS OF RPN SEMESTER 1';
  rpnHdr4.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLOR.white } };
  rpnHdr4.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.primaryBlue } };
  rpnHdr4.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  ws4.getCell('N5').border = headerBorder;
  ws4.getCell('N6').border = headerBorder;

  let curRow4 = 7;
  groupedPriority.forEach((grp) => {
    addGroupBannerRow(ws4, curRow4, 14, grp.banner);
    curRow4 += 1;

    grp.items.forEach((item, idx) => {
      const r = ws4.getRow(curRow4);
      const rowFill = !item.isEvaluatedSem1
        ? COLOR.pendingRow
        : idx % 2 === 1
          ? COLOR.softIce
          : COLOR.white;

      r.getCell(1).value = item.groupNo;
      r.getCell(2).value = item.riskCategory;
      r.getCell(3).value = item.risk;
      r.getCell(4).value = item.penyebab;
      r.getCell(5).value = item.impactDescription;
      r.getCell(6).value = item.severity;
      r.getCell(7).value = item.likelihood;
      r.getCell(8).value = { formula: `F${curRow4}*G${curRow4}`, result: item.inherentRisk };
      r.getCell(9).value = item.mitigationPlan;
      r.getCell(10).value = item.measurement;
      r.getCell(11).value = item.isEvaluatedSem1 ? item.evalSeveritySem1 : '';
      r.getCell(12).value = item.isEvaluatedSem1 ? item.evalLikelihoodSem1 : '';
      r.getCell(13).value = {
        formula: `IF(OR(K${curRow4}="",L${curRow4}=""),"",K${curRow4}*L${curRow4})`,
        result: item.residualRiskScore ?? undefined,
      };
      r.getCell(14).value = {
        formula: `IF(OR(M${curRow4}="",H${curRow4}=0),"",(H${curRow4}-M${curRow4})/H${curRow4})`,
        result: item.achievementRpnSem1 ?? undefined,
      };
      r.getCell(14).numFmt = '0%';

      for (let c = 1; c <= 14; c++) {
        const cell = r.getCell(c);
        cell.border = thinBorder;
        cell.font = { name: FONT_NAME, size: 10, color: { argb: COLOR.textDark } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowFill } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: c <= 2 || (c >= 6 && c <= 8) || c >= 11 ? 'center' : 'left',
          wrapText: true,
        };
      }
      r.getCell(1).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
      applyRiskScoreStyle(r.getCell(8), item.inherentRisk);
      if (item.isEvaluatedSem1) {
        applyRiskScoreStyle(r.getCell(13), item.residualRiskScore);
        r.getCell(14).font = {
          name: FONT_NAME,
          size: 10,
          bold: true,
          color: {
            argb:
              (item.achievementRpnSem1 ?? 0) > 0
                ? COLOR.lowText
                : (item.achievementRpnSem1 ?? 0) < 0
                  ? COLOR.highText
                  : COLOR.textDark,
          },
        };
      }

      r.height = estimateRowHeight([
        item.risk,
        item.penyebab,
        item.impactDescription,
        item.mitigationPlan,
        item.measurement,
      ]);

      curRow4 += 1;
    });
  });

  /* ==========================================================================
   * SHEET 5: Evaluasi Semester 1 All Risk (Columns A..J)
   * ======================================================================== */
  const ws5 = wb.addWorksheet('Evaluasi Semester 1 All Risk', {
    views: [{ state: 'frozen', ySplit: 6, xSplit: 2 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws5.columns = [
    { width: 8 },
    { width: 22 },
    { width: 34 },
    { width: 34 },
    { width: 36 },
    { width: 22 },
    { width: 12 },
    { width: 13 },
    { width: 14 },
    { width: 20 },
  ];

  renderCleanSheetHeader(
    ws5,
    logoImageId,
    10,
    `EVALUASI SEMESTER 1 ALL RISK TAHUN ${state.metadata.tahun}`,
    state.metadata
  );

  ws5.getRow(5).height = 24;
  ws5.getRow(6).height = 24;

  const s5BaseHeaders = [
    'Nomor',
    'RISK CATEGORY',
    'RISK',
    'PENYEBAB',
    'IMPACT DESCRIPTION',
    'IMPLEMENTATION OF MITIGATION SEMESTER 1',
  ];
  s5BaseHeaders.forEach((h, i) => {
    const col = i + 1;
    ws5.mergeCells(5, col, 6, col);
    const cell = ws5.getCell(5, col);
    cell.value = h;
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLOR.white } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col === 6 ? COLOR.primaryBlue : COLOR.deepBlue },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    ws5.getCell(5, col).border = headerBorder;
    ws5.getCell(6, col).border = headerBorder;
  });

  ws5.mergeCells('G5:I5');
  const resHdr5 = ws5.getCell('G5');
  resHdr5.value = 'FIRST SEMESTER I RESIDUAL RISK';
  resHdr5.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
  resHdr5.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.evalGreenDark } };
  resHdr5.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = 7; c <= 9; c++) ws5.getCell(5, c).border = headerBorder;

  ['SEVERITY', 'LIKELIHOOD', 'RISK SCORE'].forEach((sub, idx) => {
    const cell = ws5.getCell(6, 7 + idx);
    cell.value = sub;
    cell.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLOR.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.medicalGreen } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = headerBorder;
  });

  ws5.mergeCells('J5:J6');
  const rpnHdr5 = ws5.getCell('J5');
  rpnHdr5.value = 'ACHIEVEMENTS OF RPN SEMESTER 1';
  rpnHdr5.font = { name: FONT_NAME, size: 9.5, bold: true, color: { argb: COLOR.white } };
  rpnHdr5.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.primaryBlue } };
  rpnHdr5.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  ws5.getCell('J5').border = headerBorder;
  ws5.getCell('J6').border = headerBorder;

  let curRow5 = 7;
  groupedAll.forEach((grp) => {
    addGroupBannerRow(ws5, curRow5, 10, grp.banner);
    curRow5 += 1;

    grp.items.forEach((item: ComputedHospitalRisk, idx) => {
      const r = ws5.getRow(curRow5);
      const rowFill = !item.isEvaluatedSem1
        ? COLOR.pendingRow
        : idx % 2 === 1
          ? COLOR.softIce
          : COLOR.white;
      const srcRow = sheet1RowMap.get(item.uid) ?? 6;

      r.getCell(1).value = item.groupNo;
      r.getCell(2).value = item.riskCategory;
      r.getCell(3).value = item.risk;
      r.getCell(4).value = item.penyebab;
      r.getCell(5).value = item.impactDescription;
      r.getCell(6).value = item.implementationSem1 || '';
      r.getCell(7).value = item.isEvaluatedSem1 ? item.evalSeveritySem1 : '';
      r.getCell(8).value = item.isEvaluatedSem1 ? item.evalLikelihoodSem1 : '';
      r.getCell(9).value = {
        formula: `IF(OR(G${curRow5}="",H${curRow5}=""),"",G${curRow5}*H${curRow5})`,
        result: item.residualRiskScore ?? undefined,
      };
      r.getCell(10).value = {
        formula: `IF(OR(I${curRow5}="",'Risk Assessment All Risk'!I${srcRow}=0),"",('Risk Assessment All Risk'!I${srcRow}-I${curRow5})/'Risk Assessment All Risk'!I${srcRow})`,
        result: item.achievementRpnSem1 ?? undefined,
      };
      r.getCell(10).numFmt = '0%';

      for (let c = 1; c <= 10; c++) {
        const cell = r.getCell(c);
        cell.border = thinBorder;
        cell.font = { name: FONT_NAME, size: 10, color: { argb: COLOR.textDark } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowFill } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: c <= 2 || c >= 6 ? 'center' : 'left',
          wrapText: true,
        };
      }
      r.getCell(1).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };
      r.getCell(6).font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.deepBlue } };

      if (item.isEvaluatedSem1) {
        applyRiskScoreStyle(r.getCell(9), item.residualRiskScore);
        r.getCell(10).font = {
          name: FONT_NAME,
          size: 10,
          bold: true,
          color: {
            argb:
              (item.achievementRpnSem1 ?? 0) > 0
                ? COLOR.lowText
                : (item.achievementRpnSem1 ?? 0) < 0
                  ? COLOR.highText
                  : COLOR.textDark,
          },
        };
      }

      r.height = estimateRowHeight([item.risk, item.penyebab, item.impactDescription]);
      curRow5 += 1;
    });
  });

  /* ==========================================================================
   * OPTIONAL SHEET 6 (EXCEL MASTER): Panduan & Kode Sync Google Sheets
   * ======================================================================== */
  if (options?.includeMasterSyncSheet) {
    const wsSync = wb.addWorksheet('Panduan & Kode Sync', {
      pageSetup: {
        paperSize: 9,
        orientation: 'portrait',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });

    wsSync.columns = [
      { width: 8 },
      { width: 32 },
      { width: 92 },
    ];

    wsSync.mergeCells('A1:C1');
    const titleCell = wsSync.getCell('A1');
    titleCell.value = `EXCEL MASTER SINKRONISASI GOOGLE SHEETS — RISK REGISTER FMSGA (${state.metadata.tahun})`;
    titleCell.font = { name: FONT_NAME, size: 13, bold: true, color: { argb: COLOR.white } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.deepBlue } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsSync.getRow(1).height = 30;

    wsSync.mergeCells('A2:C2');
    const subCell = wsSync.getCell('A2');
    subCell.value = `${state.metadata.namaInstansi} | Siap diunggah ke Google Drive → Buka dengan Google Sheets → Pasang Code.gs`;
    subCell.font = { name: FONT_NAME, size: 10, italic: true, color: { argb: COLOR.deepBlue } };
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.softIce } };
    subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsSync.getRow(2).height = 22;

    const infoRows: Array<[string, string, string]> = [
      ['1', 'Nama Instansi', state.metadata.namaInstansi],
      ['2', 'Unit Pengelola', `${state.metadata.unit} (${state.metadata.unitFullName})`],
      ['3', 'Tahun Aktif', state.metadata.tahun],
      ['4', 'Jumlah Risiko Saat Ekspor', `${computedRisks.length} risiko (${priorityRisks.length} Risk Priority)`],
      ['5', 'PIN Valid di Code.gs', '666666 (Admin FMSGA) / 777777 (PSQRM)'],
      [
        '6',
        'URL Web App (/exec) Tersimpan',
        options.gasUrl?.trim() || 'Belum diisi — tempel URL hasil Deploy Web App ke menu Admin & Sheets',
      ],
    ];

    let rIdx = 4;
    wsSync.getRow(rIdx).values = ['No', 'Parameter Koneksi', 'Nilai / Keterangan'];
    [1, 2, 3].forEach((c) => {
      const cell = wsSync.getCell(rIdx, c);
      cell.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.primaryBlue } };
      cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'center' : 'left' };
      cell.border = headerBorder;
    });
    wsSync.getRow(rIdx).height = 24;
    rIdx += 1;

    infoRows.forEach(([no, label, val], idx) => {
      const row = wsSync.getRow(rIdx);
      row.values = [no, label, val];
      row.height = 22;
      const bg = idx % 2 === 1 ? COLOR.softIce : COLOR.white;
      [1, 2, 3].forEach((c) => {
        const cell = row.getCell(c);
        cell.border = thinBorder;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.font = {
          name: FONT_NAME,
          size: 10,
          bold: c <= 2,
          color: { argb: c === 2 ? COLOR.deepBlue : COLOR.textDark },
        };
        cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'center' : 'left', wrapText: true };
      });
      rIdx += 1;
    });

    rIdx += 1;
    wsSync.mergeCells(`A${rIdx}:C${rIdx}`);
    const stepHdr = wsSync.getCell(`A${rIdx}`);
    stepHdr.value = 'LANGKAH CONNECT LANGSUNG KE GOOGLE SPREADSHEET (4 LANGKAH)';
    stepHdr.font = { name: FONT_NAME, size: 10.5, bold: true, color: { argb: COLOR.white } };
    stepHdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.darkGreen } };
    stepHdr.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsSync.getRow(rIdx).height = 24;
    rIdx += 1;

    const steps: Array<[string, string, string]> = [
      [
        '1',
        'Upload ke Google Sheets',
        'Unggah file Excel Master (.xlsx) ini ke Google Drive → klik kanan → Buka dengan Google Sheets → klik File → Simpan sebagai Google Sheets (agar menjadi Spreadsheet native).',
      ],
      [
        '2',
        'Tempel Kode Apps Script (Code.gs)',
        'Di Google Sheets hasil konversi, klik Extensions → Apps Script → hapus isi Code.gs lama → tempel seluruh isi Code.gs (dari file Code.gs yang diunduh atau tombol Salin di aplikasi web) → klik Save.',
      ],
      [
        '3',
        'Deploy sebagai Web App',
        'Klik Deploy → New deployment → pilih jenis Web app → Execute as: Me → Who has access: Anyone → klik Deploy → beri izin akses → salin URL yang berakhiran /exec.',
      ],
      [
        '4',
        'Hubungkan di Aplikasi Web',
        'Buka tombol Admin & Sheets di aplikasi web → tempel URL /exec pada kolom URL Web App → klik Simpan URL → aktifkan Auto-Sync. Klik Kirim ke Spreadsheet atau Tarik Data kapan saja!',
      ],
    ];

    steps.forEach(([no, title, desc], idx) => {
      const row = wsSync.getRow(rIdx);
      row.values = [no, title, desc];
      row.height = 36;
      const bg = idx % 2 === 1 ? COLOR.softIce : COLOR.white;
      [1, 2, 3].forEach((c) => {
        const cell = row.getCell(c);
        cell.border = thinBorder;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.font = {
          name: FONT_NAME,
          size: 10,
          bold: c <= 2,
          color: { argb: c === 2 ? COLOR.deepBlue : COLOR.textDark },
        };
        cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'center' : 'left', wrapText: true };
      });
      rIdx += 1;
    });

    rIdx += 1;
    wsSync.mergeCells(`A${rIdx}:C${rIdx}`);
    const codeHdr = wsSync.getCell(`A${rIdx}`);
    codeHdr.value = 'REFERENSI RINGKAS KODE GOOGLE APPS SCRIPT (Code.gs) — DISARANKAN SALIN / UNDUH LANGSUNG DARI APLIKASI WEB';
    codeHdr.font = { name: FONT_NAME, size: 10, bold: true, color: { argb: COLOR.white } };
    codeHdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.deepBlue } };
    codeHdr.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    wsSync.getRow(rIdx).height = 24;
    rIdx += 1;

    wsSync.mergeCells(`A${rIdx}:C${rIdx}`);
    const codeCell = wsSync.getCell(`A${rIdx}`);
    codeCell.value = GOOGLE_APPS_SCRIPT_CODE;
    codeCell.font = { name: 'Courier New', size: 8.5, color: { argb: COLOR.textDark } };
    codeCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.softIce } };
    codeCell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
    codeCell.border = thinBorder;
    wsSync.getRow(rIdx).height = 240;
  }

  return wb;
}

async function triggerWorkbookDownload(wb: ExcelJS.Workbook, filename: string): Promise<void> {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportHospitalRiskRegisterExcel(
  state: HospitalWorkbookState
): Promise<void> {
  const wb = await buildHospitalWorkbook(state, { includeMasterSyncSheet: false });
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  await triggerWorkbookDownload(
    wb,
    `Consolidate_${state.metadata.unit}-GA_RISK_REGISTER_PRIORITAS_${state.metadata.tahun}_Mayapada_Hospital_Kuningan_${stamp}.xlsx`
  );
}

export async function exportMasterSpreadsheetExcel(
  state: HospitalWorkbookState,
  gasUrl?: string
): Promise<void> {
  const wb = await buildHospitalWorkbook(state, {
    includeMasterSyncSheet: true,
    gasUrl,
  });
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  await triggerWorkbookDownload(
    wb,
    `EXCEL_MASTER_GOOGLE_SHEETS_${state.metadata.unit}_${state.metadata.tahun}_Mayapada_Hospital_Kuningan_${stamp}.xlsx`
  );
}
