import { formatMXN, formatDate, STATUS_META, STATUS_ORDER, PRIORITY_META } from './format';

const CURRENCY_FMT = '"$"#,##0.00';
const PCT_FMT = '0.0%';

function sanitizeExcelText(val) {
  const s = String(val ?? '');
  // Prevent Excel formula injection on untrusted text cells
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

function setCellFormat(ws, ref, z) {
  if (ws[ref]) ws[ref].z = z;
}

function autoFitCols(ws, rows, minWidths = []) {
  const colCount = rows.reduce((m, r) => Math.max(m, r.length), 0);
  ws['!cols'] = Array.from({ length: colCount }, (_, ci) => {
    let maxLen = minWidths[ci] || 10;
    for (const r of rows) {
      const val = r[ci];
      if (val === null || val === undefined) continue;
      const text = typeof val === 'object' && val.f ? '999999.00' : String(val);
      if (text.length > maxLen) maxLen = Math.min(text.length, 44);
    }
    return { wch: maxLen + 3 };
  });
}

function applyFormula(ws, ref, formula, cachedValue, numFmt) {
  ws[ref] = { t: 'n', f: formula, v: Math.round(Number(cachedValue || 0) * 10000) / 10000, z: numFmt };
}

export async function exportTicketsXlsx(tickets) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: 'TechDesk - Órdenes de Servicio',
    Author: 'TechDesk',
    CreatedDate: new Date()
  };

  const titleRow = [`TechDesk — Reporte de Órdenes de Servicio (${new Date().toLocaleString('es-MX')})`];
  const headers = [
    'Folio',
    'Fecha Registro',
    'Cliente',
    'Empresa',
    'Teléfono',
    'Tipo',
    'Marca',
    'Modelo',
    'No. Serie',
    'Técnico',
    'Estado',
    'Prioridad',
    'Refacciones Utilizadas',
    'Diagnóstico',
    'Mano de Obra',
    'Refacciones ($)',
    'Total (MXN)',
    'Garantía (días)'
  ];

  const dataRows = tickets.map((t) => [
    t.folio,
    formatDate(t.created_at),
    sanitizeExcelText(t.customer_name),
    sanitizeExcelText(t.customer_company || 'Particular'),
    sanitizeExcelText(t.customer_phone || '—'),
    sanitizeExcelText(t.device_type),
    sanitizeExcelText(t.brand),
    sanitizeExcelText(t.model),
    sanitizeExcelText(t.serial_number || 'N/A'),
    sanitizeExcelText(t.tech_name || 'Sin asignar'),
    STATUS_META[t.status]?.label || t.status,
    PRIORITY_META[t.priority]?.label || t.priority,
    sanitizeExcelText(t.parts_summary || 'Sin refacciones'),
    sanitizeExcelText(t.diagnosis || 'Pendiente'),
    Number(t.labor_cost || 0),
    Number(t.parts_cost || 0),
    Number(t.total_cost || 0),
    Number(t.warranty_days || 0)
  ]);

  const aoa = [titleRow, [], headers, ...dataRows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }];

  const startExcelRow = 4; // 1-indexed (row 1 title, 2 blank, 3 headers, 4 first data)
  const endExcelRow = startExcelRow + dataRows.length - 1;

  for (let r = startExcelRow; r <= endExcelRow; r++) {
    setCellFormat(ws, `O${r}`, CURRENCY_FMT);
    setCellFormat(ws, `P${r}`, CURRENCY_FMT);
    setCellFormat(ws, `Q${r}`, CURRENCY_FMT);
  }

  if (dataRows.length > 0) {
    const tRow = endExcelRow + 1;
    const sumLabor = dataRows.reduce((s, r) => s + Number(r[14] || 0), 0);
    const sumParts = dataRows.reduce((s, r) => s + Number(r[15] || 0), 0);
    const sumTotal = dataRows.reduce((s, r) => s + Number(r[16] || 0), 0);
    ws[`A${tRow}`] = { t: 's', v: `TOTALES (${dataRows.length} órdenes)` };
    applyFormula(ws, `O${tRow}`, `SUM(O${startExcelRow}:O${endExcelRow})`, sumLabor, CURRENCY_FMT);
    applyFormula(ws, `P${tRow}`, `SUM(P${startExcelRow}:P${endExcelRow})`, sumParts, CURRENCY_FMT);
    applyFormula(ws, `Q${tRow}`, `SUM(Q${startExcelRow}:Q${endExcelRow})`, sumTotal, CURRENCY_FMT);
    ws['!ref'] = `A1:R${tRow}`;
    ws['!autofilter'] = { ref: `A3:R${endExcelRow}` };
  }

  autoFitCols(ws, [headers, ...dataRows], [14, 18, 20, 20, 14, 14, 12, 16, 14, 16, 16, 11, 28, 30, 14, 14, 14, 13]);
  XLSX.utils.book_append_sheet(wb, ws, 'Órdenes de Servicio');

  // Hoja 2: Resumen por Estado
  const sumHeaders = ['Estado', 'Cantidad', '% del Total', 'Monto (MXN)'];
  const sumRows = STATUS_ORDER.map((st) => {
    const subset = tickets.filter((t) => t.status === st);
    const total = subset.reduce((acc, t) => acc + Number(t.total_cost || 0), 0);
    return [STATUS_META[st].label, subset.length, 0, Math.round(total * 100) / 100];
  });
  const wsSum = XLSX.utils.aoa_to_sheet([
    [`TechDesk — Resumen por Estado (${new Date().toLocaleDateString('es-MX')})`],
    [],
    sumHeaders,
    ...sumRows
  ]);
  wsSum['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }];

  const sumTotalRow = 4 + sumRows.length; // 11
  const totalTicketCount = sumRows.reduce((s, r) => s + Number(r[1] || 0), 0);
  const totalTicketAmount = sumRows.reduce((s, r) => s + Number(r[3] || 0), 0);
  for (let i = 0; i < sumRows.length; i++) {
    const r = 4 + i;
    const pct = totalTicketCount > 0 ? sumRows[i][1] / totalTicketCount : 0;
    applyFormula(wsSum, `C${r}`, `IF($B$${sumTotalRow}>0,B${r}/$B$${sumTotalRow},0)`, pct, PCT_FMT);
    setCellFormat(wsSum, `D${r}`, CURRENCY_FMT);
  }
  wsSum[`A${sumTotalRow}`] = { t: 's', v: 'TOTAL GENERAL' };
  applyFormula(wsSum, `B${sumTotalRow}`, `SUM(B4:B${sumTotalRow - 1})`, totalTicketCount, '0');
  applyFormula(wsSum, `C${sumTotalRow}`, `SUM(C4:C${sumTotalRow - 1})`, totalTicketCount > 0 ? 1 : 0, PCT_FMT);
  applyFormula(wsSum, `D${sumTotalRow}`, `SUM(D4:D${sumTotalRow - 1})`, totalTicketAmount, CURRENCY_FMT);
  wsSum['!ref'] = `A1:D${sumTotalRow}`;
  wsSum['!cols'] = [{ wch: 24 }, { wch: 13 }, { wch: 14 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsSum, 'Resumen');

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `TechDesk_Ordenes_${dateStr}.xlsx`);
}

export async function exportInventoryXlsx(parts) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  wb.Props = {
    Title: 'TechDesk - Inventario de Refacciones',
    Author: 'TechDesk',
    CreatedDate: new Date()
  };

  const headers = [
    'SKU',
    'Descripción',
    'Categoría',
    'Marca',
    'Ubicación',
    'Stock',
    'Mínimo',
    'Estado Stock',
    'Costo Unit.',
    'Precio Venta',
    'Margen %',
    'Valor Inventario'
  ];

  const dataRows = parts.map((p) => {
    const state = p.stock === 0 ? 'AGOTADO' : p.stock <= p.min_stock ? 'STOCK BAJO' : 'OK';
    return [
      p.sku,
      sanitizeExcelText(p.name),
      sanitizeExcelText(p.category),
      sanitizeExcelText(p.brand || '—'),
      sanitizeExcelText(p.location || '—'),
      Number(p.stock || 0),
      Number(p.min_stock || 0),
      state,
      Number(p.unit_cost || 0),
      Number(p.unit_price || 0),
      0,
      0
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([
    [`TechDesk — Inventario de Refacciones (${new Date().toLocaleString('es-MX')})`],
    [],
    headers,
    ...dataRows
  ]);
  ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }];

  const startRow = 4;
  const endRow = startRow + dataRows.length - 1;
  let totalStockUnits = 0;
  let totalInvValue = 0;
  for (let i = 0; i < dataRows.length; i++) {
    const r = startRow + i;
    const stock = Number(dataRows[i][5] || 0);
    const cost = Number(dataRows[i][8] || 0);
    const price = Number(dataRows[i][9] || 0);
    const margin = price > 0 ? (price - cost) / price : 0;
    const val = stock * cost;
    totalStockUnits += stock;
    totalInvValue += val;
    setCellFormat(ws, `I${r}`, CURRENCY_FMT);
    setCellFormat(ws, `J${r}`, CURRENCY_FMT);
    applyFormula(ws, `K${r}`, `IF(J${r}>0,(J${r}-I${r})/J${r},0)`, margin, PCT_FMT);
    applyFormula(ws, `L${r}`, `F${r}*I${r}`, val, CURRENCY_FMT);
  }

  if (dataRows.length > 0) {
    const tRow = endRow + 1;
    ws[`A${tRow}`] = { t: 's', v: `TOTALES (${dataRows.length} SKUs)` };
    applyFormula(ws, `F${tRow}`, `SUM(F${startRow}:F${endRow})`, totalStockUnits, '0');
    applyFormula(ws, `L${tRow}`, `SUM(L${startRow}:L${endRow})`, totalInvValue, CURRENCY_FMT);
    ws['!ref'] = `A1:L${tRow}`;
    ws['!autofilter'] = { ref: `A3:L${endRow}` };
  }

  autoFitCols(ws, [headers, ...dataRows], [15, 32, 16, 13, 13, 9, 9, 13, 14, 14, 12, 16]);
  XLSX.utils.book_append_sheet(wb, ws, 'Inventario');

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `TechDesk_Inventario_${dateStr}.xlsx`);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printServiceOrder(ticket) {
  const statusLabel = STATUS_META[ticket.status]?.label || ticket.status;
  const priorityLabel = PRIORITY_META[ticket.priority]?.label || ticket.priority;

  const partsRows = (ticket.parts || []).length > 0
    ? ticket.parts.map((p) => `
      <tr>
        <td style="font-family:monospace">${escapeHtml(p.part_sku)}</td>
        <td>${escapeHtml(p.part_name)}</td>
        <td style="text-align:center">${Number(p.quantity)}</td>
        <td style="text-align:right">${escapeHtml(formatMXN(p.unit_price))}</td>
        <td style="text-align:right">${escapeHtml(formatMXN(p.subtotal))}</td>
      </tr>
    `).join('')
    : `<tr><td colspan="5" style="text-align:center;color:#64748b;padding:12px;">Sin refacciones utilizadas</td></tr>`;

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Orden de Servicio ${escapeHtml(ticket.folio)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 28px; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px; }
    .brand h1 { margin: 0; font-size: 24px; color: #1e293b; letter-spacing: -0.02em; }
    .brand p { margin: 4px 0 0; font-size: 12px; color: #475569; }
    .folio { text-align: right; }
    .folio .num { font-size: 20px; font-weight: 800; color: #2563eb; }
    .folio .meta { font-size: 12px; color: #475569; margin-top: 3px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 18px; }
    .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 14px; }
    .box h3 { margin: 0 0 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #2563eb; }
    .row { font-size: 12.5px; margin: 3px 0; }
    .row strong { color: #334155; }
    .section { margin-bottom: 18px; }
    .section h3 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #1e293b; }
    .text-box { border: 1px solid #e2e8f0; background: #f8fafc; border-radius: 6px; padding: 10px 12px; font-size: 12.5px; white-space: pre-wrap; min-height: 44px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th { background: #1e293b; color: #fff; text-align: left; padding: 8px 10px; font-size: 11px; text-transform: uppercase; }
    td { border-bottom: 1px solid #e2e8f0; padding: 8px 10px; }
    .totals { margin-left: auto; width: 280px; margin-top: 12px; }
    .totals div { display: flex; justify-content: space-between; font-size: 13px; padding: 4px 0; }
    .totals .grand { font-size: 16px; font-weight: 800; color: #2563eb; border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 8px; }
    .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 48px; }
    .sign-line { border-top: 1px solid #334155; text-align: center; padding-top: 6px; font-size: 12px; color: #334155; }
    .footer { margin-top: 28px; font-size: 11px; color: #64748b; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px; }
    @media print { body { padding: 14px; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      <h1>TechDesk Soporte Técnico</h1>
      <p>Órdenes de Servicio, Diagnóstico y Mantenimiento de Equipos • Puebla, Pue.</p>
    </div>
    <div class="folio">
      <div class="num">${escapeHtml(ticket.folio)}</div>
      <div class="meta">Fecha: ${escapeHtml(formatDate(ticket.created_at))}</div>
      <div class="meta">Estado: <strong>${escapeHtml(statusLabel)}</strong> • Prioridad: ${escapeHtml(priorityLabel)}</div>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <h3>Datos del Cliente</h3>
      <div class="row"><strong>Nombre:</strong> ${escapeHtml(ticket.customer_name)}</div>
      <div class="row"><strong>Empresa:</strong> ${escapeHtml(ticket.customer_company || 'Particular')}</div>
      <div class="row"><strong>Teléfono:</strong> ${escapeHtml(ticket.customer_phone || '—')}</div>
      <div class="row"><strong>Correo:</strong> ${escapeHtml(ticket.customer_email || '—')}</div>
    </div>
    <div class="box">
      <h3>Datos del Equipo</h3>
      <div class="row"><strong>Equipo:</strong> ${escapeHtml(ticket.device_type)} ${escapeHtml(ticket.brand)} ${escapeHtml(ticket.model)}</div>
      <div class="row"><strong>No. Serie:</strong> ${escapeHtml(ticket.serial_number || 'N/A')}</div>
      <div class="row"><strong>Accesorios:</strong> ${escapeHtml(ticket.accessories || 'Ninguno')}</div>
      <div class="row"><strong>Técnico asignado:</strong> ${escapeHtml(ticket.tech_name || 'Sin asignar')}</div>
    </div>
  </div>

  <div class="section">
    <h3>Falla Reportada por el Cliente</h3>
    <div class="text-box">${escapeHtml(ticket.issue_description)}</div>
  </div>

  <div class="section">
    <h3>Diagnóstico Técnico y Trabajo Realizado</h3>
    <div class="text-box">${escapeHtml(ticket.diagnosis || 'Pendiente de diagnóstico técnico.')}</div>
  </div>

  <div class="section">
    <h3>Refacciones y Materiales</h3>
    <table>
      <thead>
        <tr>
          <th>SKU</th>
          <th>Descripción</th>
          <th style="text-align:center">Cant.</th>
          <th style="text-align:right">Precio Unit.</th>
          <th style="text-align:right">Subtotal</th>
        </tr>
      </thead>
      <tbody>${partsRows}</tbody>
    </table>

    <div class="totals">
      <div><span>Mano de obra:</span><span>${escapeHtml(formatMXN(ticket.labor_cost))}</span></div>
      <div><span>Refacciones:</span><span>${escapeHtml(formatMXN(ticket.parts_cost))}</span></div>
      <div class="grand"><span>TOTAL (MXN):</span><span>${escapeHtml(formatMXN(ticket.total_cost))}</span></div>
    </div>
  </div>

  <div class="signs">
    <div class="sign-line">Firma del Técnico<br>${escapeHtml(ticket.tech_name || 'TechDesk')}</div>
    <div class="sign-line">Firma de Conformidad del Cliente<br>${escapeHtml(ticket.customer_name)}</div>
  </div>

  <div class="footer">
    Garantía de servicio: ${Number(ticket.warranty_days || 0)} días naturales en mano de obra y refacciones reemplazadas (no aplica por golpes, líquidos o mal uso).<br>
    Generado por TechDesk • ${escapeHtml(new Date().toLocaleString('es-MX'))}
  </div>

  <script>window.onload = () => setTimeout(() => window.print(), 250);</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=900,height=780');
  if (!w) {
    return false;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}
