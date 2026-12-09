import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { formatMoney, type CurrencyCode, type FinanceTransaction } from '../types';

const TYPE_LABELS: Record<FinanceTransaction['type'], string> = {
  income: 'Ingreso',
  fixed_expense: 'Gasto fijo',
  variable_expense: 'Gasto variable',
  extraordinary_expense: 'Gasto extraordinario',
};

export function exportFinancesToPDF(params: {
  familyName: string;
  currency: CurrencyCode;
  periodLabel: string;
  transactions: FinanceTransaction[];
  action: 'download' | 'print';
}) {
  const { familyName, currency, periodLabel, transactions, action } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalFixed = transactions.filter((t) => t.type === 'fixed_expense').reduce((s, t) => s + t.amount, 0);
  const totalVar = transactions.filter((t) => t.type === 'variable_expense').reduce((s, t) => s + t.amount, 0);
  const totalExtra = transactions.filter((t) => t.type === 'extraordinary_expense').reduce((s, t) => s + t.amount, 0);
  const totalExpenses = totalFixed + totalVar + totalExtra;
  const balance = totalIncome - totalExpenses;

  doc.setFontSize(18);
  doc.text(`NexoHogar — Informe Financiero (${familyName})`, 40, 44);
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`Período: ${periodLabel} · Generado: ${new Date().toLocaleDateString('es-AR')}`, 40, 62);

  autoTable(doc, {
    startY: 78,
    head: [['Concepto resumen', 'Importe']],
    body: [
      ['Total Ingresos', formatMoney(totalIncome, currency)],
      ['Gastos Fijos', formatMoney(totalFixed, currency)],
      ['Gastos Variables', formatMoney(totalVar, currency)],
      ['Gastos Extraordinarios', formatMoney(totalExtra, currency)],
      ['Total Egresos', formatMoney(totalExpenses, currency)],
      ['Balance Neto', formatMoney(balance, currency)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110] },
    styles: { fontSize: 9 },
  });

  // Breakdown by category & member
  const catMap = new Map<string, number>();
  const memberMap = new Map<string, number>();
  for (const t of transactions) {
    if (t.type !== 'income') {
      catMap.set(t.category, (catMap.get(t.category) ?? 0) + t.amount);
      memberMap.set(t.memberName, (memberMap.get(t.memberName) ?? 0) + t.amount);
    }
  }

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 220;

  autoTable(doc, {
    startY: afterSummaryY + 18,
    head: [['Categoría (Egresos)', 'Total']],
    body: Array.from(catMap.entries()).map(([cat, amt]) => [cat, formatMoney(amt, currency)]),
    theme: 'striped',
    headStyles: { fillColor: [51, 65, 85] },
    styles: { fontSize: 8.5 },
  });

  const afterCatY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 360;

  autoTable(doc, {
    startY: afterCatY + 18,
    head: [['Integrante (Egresos)', 'Total']],
    body: Array.from(memberMap.entries()).map(([name, amt]) => [name, formatMoney(amt, currency)]),
    theme: 'striped',
    headStyles: { fillColor: [51, 65, 85] },
    styles: { fontSize: 8.5 },
  });

  const afterMemberY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 480;

  autoTable(doc, {
    startY: afterMemberY + 20,
    head: [['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Integrante', 'Medio', 'Importe']],
    body: transactions.map((t) => [
      `${t.date} ${t.time}`,
      TYPE_LABELS[t.type],
      t.subcategory ? `${t.category} / ${t.subcategory}` : t.category,
      t.description,
      t.memberName,
      t.paymentMethod,
      formatMoney(t.amount, currency),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110] },
    styles: { fontSize: 8 },
  });

  if (action === 'print') {
    doc.autoPrint();
    const blobUrl = doc.output('bloburl');
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = String(blobUrl);
    document.body.appendChild(iframe);
    iframe.onload = () => {
      iframe.contentWindow?.print();
    };
  } else {
    doc.save(`NexoHogar_Finanzas_${periodLabel.replace(/\s+/g, '_')}.pdf`);
  }
}

export function exportFinancesToExcel(params: {
  familyName: string;
  periodLabel: string;
  transactions: FinanceTransaction[];
}) {
  const { familyName, periodLabel, transactions } = params;
  const wb = XLSX.utils.book_new();

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalFixed = transactions.filter((t) => t.type === 'fixed_expense').reduce((s, t) => s + t.amount, 0);
  const totalVar = transactions.filter((t) => t.type === 'variable_expense').reduce((s, t) => s + t.amount, 0);
  const totalExtra = transactions.filter((t) => t.type === 'extraordinary_expense').reduce((s, t) => s + t.amount, 0);

  const summaryRows = [
    { Concepto: 'Familia', Valor: familyName },
    { Concepto: 'Período', Valor: periodLabel },
    { Concepto: 'Total Ingresos', Valor: totalIncome },
    { Concepto: 'Gastos Fijos', Valor: totalFixed },
    { Concepto: 'Gastos Variables', Valor: totalVar },
    { Concepto: 'Gastos Extraordinarios', Valor: totalExtra },
    { Concepto: 'Total Egresos', Valor: totalFixed + totalVar + totalExtra },
    { Concepto: 'Balance Neto', Valor: totalIncome - (totalFixed + totalVar + totalExtra) },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Resumen');

  const movementRows = transactions.map((t) => ({
    Fecha: t.date,
    Hora: t.time,
    Tipo: TYPE_LABELS[t.type],
    Categoria: t.category,
    Subcategoria: t.subcategory || '',
    Descripcion: t.description,
    Importe: t.amount,
    Integrante: t.memberName,
    MedioPago: t.paymentMethod,
    Cuenta: t.accountName,
    Recurrente: t.isRecurring ? 'Sí' : 'No',
    Observaciones: t.notes || '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(movementRows), 'Movimientos');

  const catTotals = new Map<string, number>();
  const memberTotals = new Map<string, { ingresos: number; egresos: number }>();
  const monthlyTotals = new Map<string, { ingresos: number; fijos: number; variables: number; extraordinarios: number }>();

  for (const t of transactions) {
    const monthKey = t.date.slice(0, 7);
    if (!monthlyTotals.has(monthKey)) {
      monthlyTotals.set(monthKey, { ingresos: 0, fijos: 0, variables: 0, extraordinarios: 0 });
    }
    const mEntry = monthlyTotals.get(monthKey)!;
    if (t.type === 'income') mEntry.ingresos += t.amount;
    if (t.type === 'fixed_expense') mEntry.fijos += t.amount;
    if (t.type === 'variable_expense') mEntry.variables += t.amount;
    if (t.type === 'extraordinary_expense') mEntry.extraordinarios += t.amount;

    if (!memberTotals.has(t.memberName)) {
      memberTotals.set(t.memberName, { ingresos: 0, egresos: 0 });
    }
    const mem = memberTotals.get(t.memberName)!;
    if (t.type === 'income') mem.ingresos += t.amount;
    else {
      mem.egresos += t.amount;
      catTotals.set(t.category, (catTotals.get(t.category) ?? 0) + t.amount);
    }
  }

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(Array.from(catTotals.entries()).map(([Categoria, Total]) => ({ Categoria, Total }))),
    'Por Categoria'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      Array.from(memberTotals.entries()).map(([Integrante, v]) => ({
        Integrante,
        Ingresos: v.ingresos,
        Egresos: v.egresos,
        Balance: v.ingresos - v.egresos,
      }))
    ),
    'Por Integrante'
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      Array.from(monthlyTotals.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([Mes, v]) => ({
          Mes,
          Ingresos: v.ingresos,
          GastosFijos: v.fijos,
          GastosVariables: v.variables,
          GastosExtraordinarios: v.extraordinarios,
          Balance: v.ingresos - (v.fijos + v.variables + v.extraordinarios),
        }))
    ),
    'Comparacion Mensual'
  );

  XLSX.writeFile(wb, `NexoHogar_Finanzas_${periodLabel.replace(/\s+/g, '_')}.xlsx`);
}

export interface HistoricalExportRow {
  date: string;
  sourceLabel: string;
  category: string;
  description: string;
  memberName: string;
  amount: number;
  isIncome: boolean;
}

export function exportHistoricalRecordsToPDF(params: {
  familyName: string;
  currency: CurrencyCode;
  periodLabel: string;
  rows: HistoricalExportRow[];
}) {
  const { familyName, currency, periodLabel, rows } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const totalOut = rows.filter((r) => !r.isIncome).reduce((s, r) => s + r.amount, 0);
  const totalIn = rows.filter((r) => r.isIncome).reduce((s, r) => s + r.amount, 0);

  doc.setFontSize(17);
  doc.text(`NexoHogar — Gastos Históricos (${familyName})`, 40, 44);
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(
    `Filtro: ${periodLabel} · Registros: ${rows.length} · Egresos: ${formatMoney(totalOut, currency)} · Ingresos: ${formatMoney(totalIn, currency)}`,
    40,
    62
  );

  autoTable(doc, {
    startY: 78,
    head: [['Fecha', 'Origen', 'Categoría', 'Descripción', 'Responsable', 'Importe']],
    body: rows.map((r) => [
      r.date,
      r.sourceLabel,
      r.category,
      r.description,
      r.memberName,
      `${r.isIncome ? '+' : '-'}${formatMoney(r.amount, currency)}`,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110] },
    styles: { fontSize: 8 },
  });

  doc.save(`NexoHogar_Gastos_Historicos_${periodLabel.replace(/[^\w-]+/g, '_')}.pdf`);
}

export function exportHistoricalRecordsToExcel(params: {
  familyName: string;
  periodLabel: string;
  rows: HistoricalExportRow[];
}) {
  const { familyName, periodLabel, rows } = params;
  const wb = XLSX.utils.book_new();
  const totalOut = rows.filter((r) => !r.isIncome).reduce((s, r) => s + r.amount, 0);
  const totalIn = rows.filter((r) => r.isIncome).reduce((s, r) => s + r.amount, 0);

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      { Concepto: 'Familia', Valor: familyName },
      { Concepto: 'Filtro aplicado', Valor: periodLabel },
      { Concepto: 'Registros incluidos', Valor: rows.length },
      { Concepto: 'Total Egresos', Valor: totalOut },
      { Concepto: 'Total Ingresos', Valor: totalIn },
    ]),
    'Resumen'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      rows.map((r) => ({
        Fecha: r.date,
        Origen: r.sourceLabel,
        Categoria: r.category,
        Descripcion: r.description,
        Responsable: r.memberName,
        Tipo: r.isIncome ? 'Ingreso' : 'Egreso',
        Importe: r.amount,
      }))
    ),
    'Historial'
  );

  XLSX.writeFile(wb, `NexoHogar_Gastos_Historicos_${periodLabel.replace(/[^\w-]+/g, '_')}.xlsx`);
}

