// ============================================================================
// AgiControl v1.1.3 — Relatórios Gerenciais, Extratos WhatsApp/HTML & PDF A4
// ============================================================================
import { APP_VERSION } from './config.js?v=1.1.3';
import {
  round2,
  formatYMShort,
  formatDateBR,
  formatBRL,
  formatPct,
  escapeHTML,
  pdfSafeText
} from './utils.js?v=1.1.3';
import { UI, isPayablesMode } from './state.js?v=1.1.3';
import { computePortfolio } from './engine-loans.js?v=1.1.3';
import { computeAccountBalanceAtDate, computeFinanceOverview } from './engine-finance.js?v=1.1.3';

export function buildFinanceReportPayload() {
  const ov = computeFinanceOverview(UI.finReportMonth || UI.finSelectedMonth);
  const mode = UI.finReportPeriodMode || 'month'; // 'month' | 'year' | 'all'
  const repYM = UI.finReportMonth || ov.targetYM;
  const repYear = UI.finReportYear || repYM.slice(0, 4);
  const accScope = UI.finReportAccountScope || 'budget_only'; // 'budget_only' | 'all_accounts' | accountId

  let scopedAccounts = ov.includedAccounts;
  let scopeLabel = 'Contas no Orçamento';
  if (accScope === 'all_accounts') {
    scopedAccounts = ov.accounts;
    scopeLabel = 'Todas as Contas (Incluindo Fora do Orçamento)';
  } else if (accScope !== 'budget_only') {
    const single = ov.accounts.find((a) => a.id === accScope);
    if (single) {
      scopedAccounts = [single];
      scopeLabel = `Conta: ${single.name}${single.excludeFromBudget ? ' (Fora do Orçamento)' : ''}`;
    }
  }
  const scopedAccIds = new Set(scopedAccounts.map((a) => a.id));

  let periodLabel = formatYMShort(repYM);
  let periodEndISO = `${repYM}-31`;
  let periodStartISO = `${repYM}-01`;
  if (mode === 'year') {
    periodLabel = `Ano ${repYear}`;
    periodStartISO = `${repYear}-01-01`;
    periodEndISO = `${repYear}-12-31`;
  } else if (mode === 'all') {
    periodLabel = 'Todo o Histórico';
    periodStartISO = '1970-01-01';
    periodEndISO = '9999-12-31';
  }

  const periodTxs = ov.transactions.filter((t) => {
    if (mode === 'month' && t.ym !== repYM) return false;
    if (mode === 'year' && !t.ym.startsWith(repYear)) return false;
    const touchesScope = scopedAccIds.has(t.accountId) || (t.kind === 'transfer' && scopedAccIds.has(t.toAccountId));
    return touchesScope;
  });

  const paidInScope = periodTxs.filter(
    (t) => scopedAccIds.has(t.accountId) && !t.beforeFromInitDate && !t.isPairedTransfer
  );
  const repCatKindMap = new Map(ov.categories.map((c) => [c.id, c.kind]));
  const isRepRefundExp = (t) =>
    !t.isPairedTransfer && t.subType === 'refund' && t.kind === 'income' && t.categoryId && repCatKindMap.get(t.categoryId) === 'expense';
  const totalIncome = round2(
    paidInScope
      .filter((t) => t.kind === 'income' && t.subType !== 'adjustment' && !isRepRefundExp(t))
      .reduce((s, t) => s + t.amount, 0)
  );
  const grossRepExp = round2(
    paidInScope
      .filter((t) => t.kind === 'expense' && t.subType !== 'adjustment')
      .reduce((s, t) => s + t.amount, 0)
  );
  const repRefundExp = round2(paidInScope.filter(isRepRefundExp).reduce((s, t) => s + t.amount, 0));
  const totalExpense = round2(Math.max(0, grossRepExp - repRefundExp));
  const seenRepPairIds = new Set();
  let repTransfersSum = 0;
  periodTxs.forEach((t) => {
    if (t.kind === 'transfer' && !t.beforeFromInitDate && !t.beforeToInitDate) {
      repTransfersSum += t.amount;
    } else if (t.isPairedTransfer && !t.beforeFromInitDate && !seenRepPairIds.has(t.transferPairId)) {
      seenRepPairIds.add(t.transferPairId);
      repTransfersSum += t.amount;
    }
  });
  const totalTransfers = round2(repTransfersSum);
  const netResult = round2(totalIncome - totalExpense);
  const savingsPct = totalIncome > 0 ? (netResult / totalIncome) * 100 : 0;

  // Gastos Fixos no período
  let fixedItems = [];
  if (mode === 'month') {
    const b = ov.fin.budgets?.[repYM]?.fixedExpenses || [];
    fixedItems = b.filter((f) => f.active !== false && (!f.accountId || scopedAccIds.has(f.accountId) || accScope === 'budget_only'));
  } else {
    Object.entries(ov.fin.budgets || {}).forEach(([ymKey, bVal]) => {
      if (mode === 'year' && !ymKey.startsWith(repYear)) return;
      (bVal.fixedExpenses || []).forEach((f) => {
        if (f.active !== false) fixedItems.push({ ...f, ym: ymKey });
      });
    });
  }

  const totalFixedCommitted = round2(fixedItems.reduce((s, f) => s + (Number(f.amount) || 0), 0));
  // Quanto das despesas realizadas veio de lançamentos marcados como gasto fixo vs. variáveis
  const launchedFixedPaid = round2(
    paidInScope.filter((t) => t.kind === 'expense' && t.source === 'fixed_expense').reduce((s, t) => s + t.amount, 0)
  );
  const effectiveFixedRef = Math.max(totalFixedCommitted, launchedFixedPaid);
  const variableExpenses = round2(Math.max(0, totalExpense - launchedFixedPaid));
  const estimatedVariableOverCommitted = round2(Math.max(0, totalExpense - totalFixedCommitted));
  const fixedShareOfIncomePct = totalIncome > 0 ? (totalFixedCommitted / totalIncome) * 100 : 0;
  const freeIncomeAfterFixed = round2(totalIncome - totalFixedCommitted);

  // Demonstrativo por Categoria (Receitas & Despesas) + comparativo com orçamento (no modo mensal)
  const monthLimits = mode === 'month' ? (ov.fin.budgets?.[repYM]?.categoryLimits || {}) : {};
  const catSummary = (kindFilter) => {
    const map = new Map();
    const denom = kindFilter === 'income' ? totalIncome : totalExpense;
    paidInScope
      .filter((t) => t.subType !== 'adjustment')
      .forEach((t) => {
        if (kindFilter === 'expense' && isRepRefundExp(t)) {
          const key = t.categoryId;
          if (!map.has(key)) {
            map.set(key, {
              categoryId: key,
              name: t.categoryName,
              color: t.categoryColor,
              count: 0,
              total: 0,
              budgetLimit: mode === 'month' ? round2(Number(monthLimits[key]) || 0) : 0
            });
          }
          map.get(key).total = round2(map.get(key).total - t.amount);
          return;
        }
        if (t.kind !== kindFilter || (kindFilter === 'income' && isRepRefundExp(t))) return;
        const key = t.categoryId || `__none_${kindFilter}`;
        if (!map.has(key)) {
          map.set(key, {
            categoryId: key,
            name: t.categoryName,
            color: t.categoryColor,
            count: 0,
            total: 0,
            budgetLimit: kindFilter === 'expense' ? round2(Number(monthLimits[key]) || 0) : 0
          });
        }
        const item = map.get(key);
        item.count += 1;
        item.total = round2(item.total + t.amount);
      });

    // Inclui também categorias com orçamento definido mesmo com gasto R$ 0 no mês
    if (kindFilter === 'expense' && mode === 'month') {
      ov.expenseCategories.forEach((c) => {
        const lim = round2(Number(monthLimits[c.id]) || 0);
        if (lim > 0 && !map.has(c.id)) {
          map.set(c.id, {
            categoryId: c.id,
            name: c.name,
            color: c.color,
            count: 0,
            total: 0,
            budgetLimit: lim
          });
        }
      });
    }

    return Array.from(map.values())
      .sort((a, b) => b.total - a.total || b.budgetLimit - a.budgetLimit)
      .map((r) => ({
        ...r,
        pctOfTotal: denom > 0 ? (r.total / denom) * 100 : 0,
        budgetPct: r.budgetLimit > 0 ? (r.total / r.budgetLimit) * 100 : 0
      }));
  };

  const incomeCategoriesRows = catSummary('income');
  const expenseCategoriesRows = catSummary('expense');

  // Posição / Extrato por Conta no período respeitando initialBalanceDate (Conciliados + Não conciliados)
  const allRawTxs = ov.fin.transactions || [];
  const accountPositionRows = scopedAccounts.map((acc) => {
    const baseDate = acc.initialBalanceDate || '1970-01-01';
    const effectiveStart = periodStartISO > baseDate ? periodStartISO : baseDate;

    let openingBalance = round2(Number(acc.initialBalance) || 0);
    if (periodStartISO > baseDate) {
      const dayBefore = new Date(Date.UTC(
        Number(periodStartISO.slice(0, 4)),
        Number(periodStartISO.slice(5, 7)) - 1,
        Number(periodStartISO.slice(8, 10)) - 1
      )).toISOString().slice(0, 10);
      openingBalance = computeAccountBalanceAtDate(acc, allRawTxs, dayBefore).balance;
    }

    const pRows = allRawTxs.filter((t) => t.date >= effectiveStart && t.date <= periodEndISO);
    const isPaired = (t) => Boolean(t.transferPairId && t.pairedTxId);
    const inflows = round2(pRows.filter((t) => !isPaired(t) && t.kind === 'income' && t.accountId === acc.id).reduce((s, t) => s + t.amount, 0));
    const outflows = round2(pRows.filter((t) => !isPaired(t) && t.kind === 'expense' && t.accountId === acc.id).reduce((s, t) => s + t.amount, 0));
    const trIn = round2(
      pRows
        .filter((t) => (t.kind === 'transfer' && t.toAccountId === acc.id) || (isPaired(t) && t.kind === 'income' && t.accountId === acc.id))
        .reduce((s, t) => s + t.amount, 0)
    );
    const trOut = round2(
      pRows
        .filter((t) => (t.kind === 'transfer' && t.accountId === acc.id) || (isPaired(t) && t.kind === 'expense' && t.accountId === acc.id))
        .reduce((s, t) => s + t.amount, 0)
    );
    const netTr = round2(trIn - trOut);
    const closingBalance = periodEndISO < baseDate ? 0 : round2(openingBalance + inflows - outflows + netTr);

    return {
      id: acc.id,
      name: acc.name,
      institution: acc.institution,
      excludeFromBudget: acc.excludeFromBudget,
      initialBalance: acc.initialBalance,
      initialBalanceDate: acc.initialBalanceDate,
      openingBalance: periodEndISO < baseDate ? 0 : openingBalance,
      inflows,
      outflows,
      netTransfers: netTr,
      closingBalance
    };
  });

  const monthlyHistoryRows = [...ov.monthlySeries].reverse().slice(0, 12);

  return {
    mode,
    periodLabel,
    scopeLabel,
    repYM,
    repYear,
    accScope,
    ov,
    periodTxs,
    totalIncome,
    totalExpense,
    totalTransfers,
    netResult,
    savingsPct,
    fixedItems,
    totalFixedCommitted,
    launchedFixedPaid,
    effectiveFixedRef,
    variableExpenses,
    estimatedVariableOverCommitted,
    fixedShareOfIncomePct,
    freeIncomeAfterFixed,
    incomeCategoriesRows,
    expenseCategoriesRows,
    accountPositionRows,
    monthlyHistoryRows
  };
}

export function generateVectorFinanceReportPDF(rep) {
  if (!window.jspdf || !window.jspdf.jsPDF) return null;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 14;
  const pageW = 210;
  const contentW = pageW - margin * 2;

  // Cabeçalho
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(margin, 13, 74, 6, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(4, 120, 87);
  doc.text('AGICONTROL - CONTROLE FINANCEIRO', margin + 3, 17.1);

  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafeText(`Relatório Financeiro — ${rep.periodLabel}`), margin, 25.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text(pdfSafeText(`Escopo: ${rep.scopeLabel} | Emitido em ${formatDateBR(UI.todayISO)}`), margin, 30.8);

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.4);
  doc.line(margin, 34.5, pageW - margin, 34.5);
  doc.setLineWidth(0.2);

  // 4 KPIs
  const gap = 3;
  const cardW = (contentW - gap * 3) / 4;
  const cardY = 38.5;
  const kpis = [
    { lbl: 'ENTRADAS', val: formatBRL(rep.totalIncome), fill: [236, 253, 245], col: [4, 120, 87] },
    { lbl: 'SAÍDAS', val: formatBRL(rep.totalExpense), fill: [255, 241, 242], col: [190, 18, 60] },
    {
      lbl: 'RESULTADO LÍQUIDO',
      val: `${rep.netResult >= 0 ? '+' : ''}${formatBRL(rep.netResult)}`,
      fill: rep.netResult >= 0 ? [240, 253, 250] : [255, 241, 242],
      col: rep.netResult >= 0 ? [15, 118, 110] : [190, 18, 60]
    },
    { lbl: 'GASTOS FIXOS (BASE)', val: formatBRL(rep.totalFixedCommitted), fill: [238, 242, 255], col: [67, 56, 202] }
  ];
  kpis.forEach((k, i) => {
    const x = margin + i * (cardW + gap);
    doc.setFillColor(...k.fill);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, cardY, cardW, 16, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafeText(k.lbl), x + 3, cardY + 5.2);
    doc.setFontSize(9.8);
    doc.setTextColor(...k.col);
    doc.text(pdfSafeText(k.val), x + 3, cardY + 11.8);
  });

  let curY = 61;

  // Seção 1: Posição por Conta Bancária
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('1. POSICAO E EXTRATO CONSOLIDADO POR CONTA', margin, curY);

  doc.autoTable({
    startY: curY + 2,
    margin: { left: margin, right: margin },
    head: [['Conta', 'Data Saldo Inicial', 'Saldo Abertura', 'Entradas', 'Saídas', 'Transf. Líq.', 'Saldo Final']],
    body: rep.accountPositionRows.map((a) => [
      pdfSafeText(`${a.name}${a.excludeFromBudget ? ' [Fora Orc.]' : ''}`),
      pdfSafeText(formatDateBR(a.initialBalanceDate)),
      pdfSafeText(formatBRL(a.openingBalance)),
      pdfSafeText(formatBRL(a.inflows)),
      pdfSafeText(formatBRL(a.outflows)),
      pdfSafeText(formatBRL(a.netTransfers)),
      pdfSafeText(formatBRL(a.closingBalance))
    ]),
    styles: { font: 'helvetica', fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: 'bold' },
    columnStyles: {
      0: { fontStyle: 'bold' },
      2: { halign: 'right' },
      3: { halign: 'right', textColor: [4, 120, 87] },
      4: { halign: 'right', textColor: [190, 18, 60] },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' }
    }
  });

  curY = (doc.lastAutoTable?.finalY || curY + 18) + 7;

  // Seção 2: Despesas por Categoria e Orçamento
  if (rep.expenseCategoriesRows.length > 0) {
    if (curY > 248) { doc.addPage(); curY = 18; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text('2. DESPESAS POR CATEGORIA E COMPARATIVO COM ORCAMENTO', margin, curY);

    doc.autoTable({
      startY: curY + 2,
      margin: { left: margin, right: margin },
      head: [['Categoria de Despesa', 'Qtd.', '% das Saídas', 'Limite Orçado', 'Realizado']],
      body: rep.expenseCategoriesRows.map((c) => [
        pdfSafeText(c.name),
        String(c.count),
        pdfSafeText(formatPct(c.pctOfTotal, 1)),
        pdfSafeText(c.budgetLimit > 0 ? formatBRL(c.budgetLimit) : '-'),
        pdfSafeText(formatBRL(c.total))
      ]),
      styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2.1 },
      headStyles: { fillColor: [255, 241, 242], textColor: [159, 18, 57], fontStyle: 'bold' },
      columnStyles: {
        0: { fontStyle: 'bold' },
        1: { halign: 'center' },
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right', fontStyle: 'bold', textColor: [190, 18, 60] }
      }
    });
    curY = (doc.lastAutoTable?.finalY || curY + 18) + 7;
  }

  // Seção 3: Gastos Fixos ("Sem Fazer Nada")
  if (rep.fixedItems.length > 0) {
    if (curY > 248) { doc.addPage(); curY = 18; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(67, 56, 202);
    doc.text(pdfSafeText(`3. GASTOS FIXOS COMPROMETIDOS (${rep.fixedItems.length} ITENS - TOTAL ${formatBRL(rep.totalFixedCommitted)})`), margin, curY);

    doc.autoTable({
      startY: curY + 2,
      margin: { left: margin, right: margin },
      head: [['Gasto Fixo Recorrente', 'Dia Venc.', 'Valor Base']],
      body: rep.fixedItems.map((f) => [
        pdfSafeText(f.name),
        pdfSafeText(`Dia ${f.dueDay || 10}`),
        pdfSafeText(formatBRL(f.amount))
      ]),
      styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2 },
      headStyles: { fillColor: [238, 242, 255], textColor: [55, 48, 163], fontStyle: 'bold' },
      columnStyles: {
        0: { fontStyle: 'bold' },
        1: { halign: 'center', cellWidth: 28 },
        2: { halign: 'right', fontStyle: 'bold', cellWidth: 36 }
      }
    });
    curY = (doc.lastAutoTable?.finalY || curY + 18) + 7;
  }

  // Seção 4: Lançamentos do Período
  if (rep.periodTxs.length > 0) {
    if (curY > 245) { doc.addPage(); curY = 18; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(pdfSafeText(`4. EXTRATO DE LANCAMENTOS DO PERIODO (${rep.periodTxs.length})`), margin, curY);

    doc.autoTable({
      startY: curY + 2,
      margin: { left: margin, right: margin },
      head: [['Data', 'Tipo', 'Descrição', 'Conta', 'Categoria', 'Status', 'Valor']],
      body: rep.periodTxs.map((t) => [
        pdfSafeText(formatDateBR(t.date)),
        pdfSafeText(t.isPairedTransfer || t.kind === 'transfer' ? 'Transf.' : t.kind === 'income' ? 'Entrada' : 'Saída'),
        pdfSafeText(t.description),
        pdfSafeText(t.kind === 'transfer' ? `${t.accountName} -> ${t.toAccountName}` : t.accountName),
        pdfSafeText(t.categoryName),
        pdfSafeText(t.status === 'paid' ? 'Conciliado' : 'Não conciliado'),
        pdfSafeText(`${t.kind === 'income' ? '+' : t.kind === 'expense' ? '-' : ''}${formatBRL(t.amount)}`)
      ]),
      styles: { font: 'helvetica', fontSize: 7.2, cellPadding: 1.9 },
      headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: 'bold' },
      columnStyles: { 6: { halign: 'right', fontStyle: 'bold' } }
    });
  }

  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, 285, pageW - margin, 285);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text(pdfSafeText('AgiControl — Módulo de Controle Financeiro Independente'), margin, 289.5);
    doc.text(pdfSafeText(`Página ${p} de ${totalPages}`), pageW - margin, 289.5, { align: 'right' });
  }

  return doc;
}

export function buildClientReportData() {
  const isPay = isPayablesMode();
  const portfolio = computePortfolio('all', UI.portfolioMode);

  if (!isPay) {
    const person = portfolio.peopleSummaries.find((p) => p.id === UI.reportPersonId) || portfolio.peopleSummaries[0];
    if (!person) return null;

    let selectedLoans = person.loans;
    if (UI.reportLoanScope === 'open') {
      selectedLoans = person.loans.filter((l) => l.remainingCount > 0);
    } else if (UI.reportLoanScope !== 'all') {
      selectedLoans = person.loans.filter((l) => l.id === UI.reportLoanScope);
    }

    const allInsts = selectedLoans.flatMap((l) => l.installments).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const paidInsts = allInsts.filter((i) => i.paid).sort((a, b) => (a.receivedDate || a.dueDate).localeCompare(b.receivedDate || b.dueDate));
    const pendingInsts = allInsts.filter((i) => !i.paid).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const totalPrincipal = selectedLoans.reduce((s, l) => s + l.principal, 0);
    const totalContracted = selectedLoans.reduce((s, l) => s + l.contractedTotal, 0);
    const totalPaid = selectedLoans.reduce((s, l) => s + l.paidAmount, 0);
    const totalPaidAmortization = selectedLoans.reduce((s, l) => s + l.paidAmortization, 0);
    const totalPaidInterest = selectedLoans.reduce((s, l) => s + l.paidInterest, 0);
    const totalRemaining = Math.max(0, totalContracted - totalPaid);
    const totalRemainingPrincipal = selectedLoans.reduce((s, l) => s + l.remainingPrincipal, 0);
    const pct = totalContracted > 0 ? (totalPaid / totalContracted) * 100 : 0;

    let nextDue = null;
    if (pendingInsts.length > 0) {
      const firstDate = pendingInsts[0].dueDate;
      const sameDay = pendingInsts.filter((i) => i.dueDate === firstDate);
      nextDue = {
        dueDate: firstDate,
        total: sameDay.reduce((s, i) => s + i.amount, 0),
        items: sameDay
      };
    }

    return buildGroupedReportPayload({
      isPay: false,
      person,
      selectedLoans,
      allInsts,
      paidInsts,
      pendingInsts,
      totalPrincipal,
      totalContracted,
      totalPaid,
      totalPaidAmortization,
      totalPaidInterest,
      totalRemaining,
      totalRemainingPrincipal,
      pct,
      nextDue
    });
  }

  // Modo Meus Bancos (Relatório Pessoal de Dívidas Bancárias)
  if (portfolio.peopleSummaries.length === 0) return null;
  const targetCredId = UI.reportCreditorId || 'all';
  const selectedBank = targetCredId === 'all'
    ? null
    : (portfolio.peopleSummaries.find((c) => c.id === targetCredId) || null);

  const virtualEntity = selectedBank || {
    id: 'all',
    name: `Consolidado (${portfolio.peopleSummaries.length} Banco${portfolio.peopleSummaries.length === 1 ? '' : 's'})`,
    phone: ''
  };

  let baseLoans = selectedBank ? selectedBank.loans : portfolio.allLoans;
  let selectedLoans = baseLoans;
  if (UI.reportLoanScope === 'open') {
    selectedLoans = baseLoans.filter((l) => l.remainingCount > 0);
  } else if (UI.reportLoanScope !== 'all') {
    selectedLoans = baseLoans.filter((l) => l.id === UI.reportLoanScope);
  }

  const allInsts = selectedLoans.flatMap((l) => l.installments).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const paidInsts = allInsts.filter((i) => i.paid).sort((a, b) => (a.receivedDate || a.dueDate).localeCompare(b.receivedDate || b.dueDate));
  const pendingInsts = allInsts.filter((i) => !i.paid).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const totalPrincipal = selectedLoans.reduce((s, l) => s + l.principal, 0);
  const totalContracted = selectedLoans.reduce((s, l) => s + l.contractedTotal, 0);
  const totalPaid = selectedLoans.reduce((s, l) => s + l.paidAmount, 0);
  const totalPaidAmortization = selectedLoans.reduce((s, l) => s + l.paidAmortization, 0);
  const totalPaidInterest = selectedLoans.reduce((s, l) => s + l.paidInterest, 0);
  const totalRemaining = Math.max(0, totalContracted - totalPaid);
  const totalRemainingPrincipal = selectedLoans.reduce((s, l) => s + l.remainingPrincipal, 0);
  const pct = totalContracted > 0 ? (totalPaid / totalContracted) * 100 : 0;

  let nextDue = null;
  if (pendingInsts.length > 0) {
    const firstDate = pendingInsts[0].dueDate;
    const sameDay = pendingInsts.filter((i) => i.dueDate === firstDate);
    nextDue = {
      dueDate: firstDate,
      total: sameDay.reduce((s, i) => s + i.amount, 0),
      items: sameDay
    };
  }

  return buildGroupedReportPayload({
    isPay: true,
    person: virtualEntity,
    baseLoansForScopeSelect: baseLoans,
    selectedLoans,
    allInsts,
    paidInsts,
    pendingInsts,
    totalPrincipal,
    totalContracted,
    totalPaid,
    totalPaidAmortization,
    totalPaidInterest,
    totalRemaining,
    totalRemainingPrincipal,
    pct,
    nextDue
  });
}

export function buildGroupedReportPayload(cfg) {
  const { paidInsts, pendingInsts } = cfg;

  const paidByDateMap = new Map();
  paidInsts.forEach((inst) => {
    const key = inst.dueDate;
    if (!paidByDateMap.has(key)) {
      paidByDateMap.set(key, { dueDate: key, totalAmount: 0, items: [] });
    }
    const grp = paidByDateMap.get(key);
    grp.totalAmount += inst.amount;
    grp.items.push(inst);
  });
  const groupedPaid = Array.from(paidByDateMap.values())
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((grp, idx) => {
      const recDates = Array.from(new Set(grp.items.map((i) => formatDateBR(i.receivedDate || i.dueDate))));
      const composition = grp.items
        .map((i) => {
          const prefix = cfg.isPay && cfg.person.id === 'all' ? `${i.personName} - ` : '';
          return grp.items.length > 1
            ? `${prefix}${i.loanName} (${i.label}): ${formatBRL(i.amount)}`
            : `${prefix}${i.loanName} (Parc. ${i.label})`;
        })
        .join(' + ');
      const notes = Array.from(new Set(grp.items.map((i) => i.note).filter(Boolean))).join(' • ');
      return {
        index: idx + 1,
        dueDate: grp.dueDate,
        totalAmount: grp.totalAmount,
        items: grp.items,
        count: grp.items.length,
        receivedDateLabel: recDates.join(', '),
        composition,
        notes
      };
    });

  const pendingByDateMap = new Map();
  pendingInsts.forEach((inst) => {
    const key = inst.dueDate;
    if (!pendingByDateMap.has(key)) {
      pendingByDateMap.set(key, { dueDate: key, totalAmount: 0, items: [] });
    }
    const grp = pendingByDateMap.get(key);
    grp.totalAmount += inst.amount;
    grp.items.push(inst);
  });
  const groupedPending = Array.from(pendingByDateMap.values())
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((grp, idx) => {
      const hasOverdue = grp.items.some((i) => i.status === 'overdue');
      const isToday = !hasOverdue && grp.dueDate === UI.todayISO;
      const maxDelay = grp.items.reduce((m, i) => Math.max(m, Number(i.punctualityDays) || 0), 0);
      const composition = grp.items
        .map((i) => {
          const prefix = cfg.isPay && cfg.person.id === 'all' ? `${i.personName} - ` : '';
          return grp.items.length > 1
            ? `${prefix}${i.loanName} (${i.label}): ${formatBRL(i.amount)}`
            : `${prefix}${i.loanName} (Parc. ${i.label})`;
        })
        .join(' + ');
      return {
        index: idx + 1,
        dueDate: grp.dueDate,
        totalAmount: grp.totalAmount,
        items: grp.items,
        count: grp.items.length,
        status: hasOverdue ? 'overdue' : isToday ? 'today' : 'upcoming',
        maxDelay,
        composition
      };
    });

  return {
    ...cfg,
    groupedPaid,
    groupedPending,
    isGrouped: UI.reportGroupingMode === 'grouped',
    issuedAt: formatDateBR(UI.todayISO)
  };
}

export function generateWhatsAppReportText(rep) {
  if (!rep) return '';
  const lines = [];
  if (rep.isPay) {
    lines.push(`🏦 *RELATÓRIO PESSOAL DE EMPRÉSTIMOS BANCÁRIOS*`);
    lines.push(`🏛️ *Escopo:* ${rep.person.name}`);
  } else {
    lines.push(`📄 *EXTRATO DE ACOMPANHAMENTO DE EMPRÉSTIMO*`);
    lines.push(`👤 *Cliente:* ${rep.person.name}`);
  }
  lines.push(`📅 *Atualizado em:* ${rep.issuedAt}`);
  if (rep.isGrouped) {
    lines.push(`🗂️ *Formato:* Visão Agrupada (Total por Data)`);
  }
  lines.push(`────────────────────`);
  if (rep.isPay) {
    lines.push(`💵 *Principal Tomado:* ${formatBRL(rep.totalPrincipal)}`);
  }
  lines.push(`💰 *Total Contratado:* ${formatBRL(rep.totalContracted)}`);
  lines.push(`✅ *Total Já Pago:* ${formatBRL(rep.totalPaid)} (${formatPct(rep.pct)})`);
  if (rep.isPay) {
    lines.push(`   ↳ _Amortizado:_ ${formatBRL(rep.totalPaidAmortization)} | _Juros Pagos:_ ${formatBRL(rep.totalPaidInterest)}`);
  }
  lines.push(`⏳ *Saldo Restante (Parcelas):* ${formatBRL(rep.totalRemaining)}`);
  if (rep.isPay) {
    lines.push(`📉 *Principal Restante p/ Quitação:* ${formatBRL(rep.totalRemainingPrincipal)}`);
  }
  if (rep.nextDue) {
    lines.push(`📌 *Próximo Vencimento:* ${formatDateBR(rep.nextDue.dueDate)} — *${formatBRL(rep.nextDue.total)}*`);
  } else {
    lines.push(`🎉 *Situação:* Todos os contratos selecionados estão quitados!`);
  }

  if (rep.selectedLoans.length > 0) {
    lines.push(``);
    lines.push(`📊 *RESUMO POR CONTRATO:*`);
    rep.selectedLoans.forEach((l) => {
      const st = l.remainingCount === 0 ? '✅ Quitado' : `${l.paidCount}/${l.installmentsCount} pagas`;
      lines.push(`• *${l.name}:* ${st} | Pago: ${formatBRL(l.paidAmount)} | Falta: ${formatBRL(l.remainingAmount)}`);
    });
  }

  if (UI.reportDetailMode !== 'compact' && rep.paidInsts.length > 0) {
    lines.push(``);
    if (rep.isGrouped) {
      lines.push(`✅ *PAGAMENTOS CONFIRMADOS POR DATA (${rep.groupedPaid.length} datas):*`);
      rep.groupedPaid.forEach((g) => {
        if (g.count > 1) {
          lines.push(`✓ Venc. ${formatDateBR(g.dueDate)} — Total: *${formatBRL(g.totalAmount)}* (pago em ${g.receivedDateLabel})`);
          lines.push(`   ↳ _${g.composition}_`);
        } else {
          lines.push(`✓ Venc. ${formatDateBR(g.dueDate)} — *${formatBRL(g.totalAmount)}* [${g.composition}] (pago em ${g.receivedDateLabel})`);
        }
      });
    } else {
      lines.push(`✅ *PAGAMENTOS CONFIRMADOS (${rep.paidInsts.length}):*`);
      rep.paidInsts.forEach((i) => {
        const paidOn = i.receivedDate ? `pago em ${formatDateBR(i.receivedDate)}` : 'confirmado';
        lines.push(`✓ Parc. ${i.label} (${i.loanName}) — *${formatBRL(i.amount)}* (${paidOn})`);
      });
    }
  }

  if (UI.reportDetailMode === 'full' && rep.pendingInsts.length > 0) {
    lines.push(``);
    const maxPreview = 18;
    if (rep.isGrouped) {
      lines.push(`🗓️ *PRÓXIMOS VENCIMENTOS — TOTAL POR DIA (${rep.groupedPending.length} datas):*`);
      rep.groupedPending.slice(0, maxPreview).forEach((g) => {
        const tag = g.status === 'overdue' ? '⚠️ ATRASADO' : g.status === 'today' ? '🔔 HOJE' : '⏳ Aberto';
        if (g.count > 1) {
          lines.push(`• *${formatDateBR(g.dueDate)}* — Total do dia: *${formatBRL(g.totalAmount)}* [${tag}]`);
          lines.push(`   ↳ _${g.composition}_`);
        } else {
          lines.push(`• *${formatDateBR(g.dueDate)}* — *${formatBRL(g.totalAmount)}* (${g.composition}) [${tag}]`);
        }
      });
      if (rep.groupedPending.length > maxPreview) {
        lines.push(`... e mais ${rep.groupedPending.length - maxPreview} data(s) futura(s).`);
      }
    } else {
      lines.push(`🗓️ *PRÓXIMAS PARCELAS A VENCER (${rep.pendingInsts.length}):*`);
      rep.pendingInsts.slice(0, maxPreview).forEach((i) => {
        const tag = i.status === 'overdue' ? '⚠️ ATRASADA' : '⏳ Aberta';
        lines.push(`• ${formatDateBR(i.dueDate)} — Parc. ${i.label} (${i.loanName}): *${formatBRL(i.amount)}* [${tag}]`);
      });
      if (rep.pendingInsts.length > maxPreview) {
        lines.push(`... e mais ${rep.pendingInsts.length - maxPreview} parcela(s) futura(s).`);
      }
    }
  }

  lines.push(`────────────────────`);
  lines.push(`_Qualquer dúvida sobre o extrato, estou à disposição!_`);
  return lines.join('\n');
}

export function renderStatementDocumentHTML(rep, forStandaloneFile = false) {
  if (!rep) return `<div class="p-8 text-center text-slate-500">Nenhum cliente selecionado.</div>`;

  return `
    <div class="${forStandaloneFile ? 'max-w-4xl mx-auto my-6 bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 shadow-sm' : 'bg-white text-slate-900 rounded-2xl border border-slate-200/90 p-6 sm:p-8 shadow-sm'}">
      <!-- Cabeçalho do Extrato -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b-2 border-slate-900">
        <div>
          <div class="flex flex-wrap items-center gap-1.5 mb-2">
            <span class="inline-block text-[11px] font-extrabold uppercase tracking-widest text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
              Demonstrativo Oficial para Acompanhamento
            </span>
            <span class="inline-block text-[11px] font-extrabold uppercase tracking-wider ${rep.isGrouped ? 'text-indigo-700 bg-indigo-50 border-indigo-200' : 'text-slate-600 bg-slate-100 border-slate-200'} border px-2.5 py-0.5 rounded-full">
              ${rep.isGrouped ? 'Visão Agrupada por Dia' : 'Visão Detalhada'}
            </span>
          </div>
          <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">Extrato de Empréstimos & Pagamentos</h2>
          <p class="text-xs text-slate-500 mt-0.5">Histórico transparente de parcelas quitadas e saldo atualizado</p>
        </div>
        <div class="sm:text-right bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <div class="text-xs text-slate-500">${rep.isPay ? 'Instituição / Escopo' : 'Cliente'}</div>
          <div class="text-base font-extrabold text-slate-900">${escapeHTML(rep.person.name)}</div>
          <div class="text-[11px] text-slate-500 tabular-nums mt-0.5">Emitido em: <strong>${rep.issuedAt}</strong></div>
        </div>
      </div>

      <!-- Resumo Financeiro do Cliente -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 my-6 print-break-avoid">
        <div class="p-4 rounded-xl bg-slate-50 border border-slate-200">
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">Total Contratado</span>
          <span class="text-lg font-extrabold text-slate-900 tabular-nums mt-1 block">${formatBRL(rep.totalContracted)}</span>
        </div>
        <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
          <span class="text-[11px] font-bold uppercase tracking-wider text-emerald-800 block">Total Já Pago</span>
          <span class="text-lg font-extrabold text-emerald-700 tabular-nums mt-1 block">${formatBRL(rep.totalPaid)}</span>
          ${rep.isPay ? `<span class="text-[10px] font-semibold text-emerald-800/90 tabular-nums block mt-0.5">Amort.: ${formatBRL(rep.totalPaidAmortization)} • Juros: ${formatBRL(rep.totalPaidInterest)}</span>` : ''}
        </div>
        <div class="p-4 rounded-xl bg-amber-50 border border-amber-200">
          <span class="text-[11px] font-bold uppercase tracking-wider text-amber-800 block">Saldo Restante</span>
          <span class="text-lg font-extrabold text-amber-800 tabular-nums mt-1 block">${formatBRL(rep.totalRemaining)}</span>
          ${rep.isPay ? `<span class="text-[10px] font-semibold text-amber-900/90 tabular-nums block mt-0.5">Principal p/ Quitar: ${formatBRL(rep.totalRemainingPrincipal)}</span>` : ''}
        </div>
        <div class="p-4 rounded-xl bg-slate-900 text-white">
          <span class="text-[11px] font-bold uppercase tracking-wider text-slate-300 block">Próximo Vencimento</span>
          ${rep.nextDue ? `
            <span class="text-base font-extrabold text-teal-300 tabular-nums mt-1 block">${formatBRL(rep.nextDue.total)}</span>
            <span class="text-[11px] text-slate-300 tabular-nums">em ${formatDateBR(rep.nextDue.dueDate)}</span>
          ` : `
            <span class="text-sm font-extrabold text-emerald-400 mt-1 block">100% Quitado</span>
          `}
        </div>
      </div>

      <!-- Barra Visual de Progresso -->
      <div class="mb-6 p-4 rounded-xl bg-slate-50 border border-slate-200 print-break-avoid">
        <div class="flex items-center justify-between text-xs font-bold mb-1.5">
          <span class="text-slate-700">Progresso Geral de Quitação</span>
          <span class="text-emerald-700 tabular-nums">${formatPct(rep.pct)} concluído (${rep.paidInsts.length} de ${rep.allInsts.length} parcelas pagas)</span>
        </div>
        <div class="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
          <div style="width:${Math.min(100, rep.pct)}%" class="h-full bg-emerald-600 rounded-full"></div>
        </div>
      </div>

      <!-- Resumo Individual por Contrato -->
      <div class="mb-6 print-break-avoid">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2.5">Resumo por Contrato</h3>
        <div class="overflow-x-auto border border-slate-200 rounded-xl">
          <table class="w-full text-left border-collapse text-xs tabular-nums">
            <thead>
              <tr class="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                <th class="py-2.5 px-3.5">Contrato</th>
                <th class="py-2.5 px-3">Vigência</th>
                <th class="py-2.5 px-3 text-center">Progresso</th>
                <th class="py-2.5 px-3 text-right">Contratado</th>
                <th class="py-2.5 px-3 text-right">Valor Pago</th>
                <th class="py-2.5 px-3.5 text-right">Saldo Restante</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${rep.selectedLoans.map((l) => `
                <tr>
                  <td class="py-2.5 px-3.5 font-extrabold text-slate-900">${escapeHTML(l.name)}</td>
                  <td class="py-2.5 px-3 text-slate-600">${formatYMShort(l.startYM)} a ${formatYMShort(l.endYM)}</td>
                  <td class="py-2.5 px-3 text-center font-bold">${l.paidCount}/${l.installmentsCount} (${l.lifecycleStatus})</td>
                  <td class="py-2.5 px-3 text-right font-semibold">${formatBRL(l.contractedTotal)}</td>
                  <td class="py-2.5 px-3 text-right font-bold text-emerald-700">${formatBRL(l.paidAmount)}</td>
                  <td class="py-2.5 px-3.5 text-right font-bold text-amber-700">${formatBRL(l.remainingAmount)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Histórico de Pagamentos Confirmados -->
      ${UI.reportDetailMode !== 'compact' ? `
        <div class="mb-6">
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-emerald-800 mb-2.5">
            ✓ ${rep.isGrouped
              ? `Comprovante de Pagamentos Agrupados por Data (${rep.groupedPaid.length} datas • ${rep.paidInsts.length} parcelas)`
              : `Comprovante de Parcelas Já Pagas (${rep.paidInsts.length})`}
          </h3>
          ${rep.paidInsts.length === 0 ? `
            <p class="text-xs text-slate-500 bg-slate-50 p-3.5 rounded-xl border border-slate-200">Nenhum pagamento registrado até o momento para este filtro.</p>
          ` : rep.isGrouped ? `
            <div class="overflow-x-auto border border-emerald-200 rounded-xl">
              <table class="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr class="bg-emerald-50 text-emerald-900 font-bold border-b border-emerald-200">
                    <th class="py-2 px-3.5">Vencimento</th>
                    <th class="py-2 px-3">Composição no Dia</th>
                    <th class="py-2 px-3">Pago em</th>
                    <th class="py-2 px-3.5 text-right">Total Pago no Dia</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-emerald-100">
                  ${rep.groupedPaid.map((g) => `
                    <tr>
                      <td class="py-2.5 px-3.5 font-extrabold text-slate-800 whitespace-nowrap">${formatDateBR(g.dueDate)}</td>
                      <td class="py-2.5 px-3 text-slate-700">
                        ${g.count > 1 ? `<span class="inline-block text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 mr-1">${g.count} parcelas</span>` : ''}
                        <span>${escapeHTML(g.composition)}</span>
                        ${g.notes ? `<span class="block text-[11px] text-slate-400 italic mt-0.5">${escapeHTML(g.notes)}</span>` : ''}
                      </td>
                      <td class="py-2.5 px-3 font-bold text-emerald-700 whitespace-nowrap">${escapeHTML(g.receivedDateLabel)}</td>
                      <td class="py-2.5 px-3.5 text-right font-extrabold text-emerald-700 whitespace-nowrap">${formatBRL(g.totalAmount)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="overflow-x-auto border border-emerald-200 rounded-xl">
              <table class="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr class="bg-emerald-50 text-emerald-900 font-bold border-b border-emerald-200">
                    <th class="py-2 px-3.5">Parcela</th>
                    <th class="py-2 px-3">Contrato</th>
                    <th class="py-2 px-3">Vencimento</th>
                    <th class="py-2 px-3">Pago em</th>
                    <th class="py-2 px-3">Observação</th>
                    <th class="py-2 px-3.5 text-right">Valor Pago</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-emerald-100">
                  ${rep.paidInsts.map((i) => `
                    <tr>
                      <td class="py-2 px-3.5 font-extrabold text-slate-800">${i.label}</td>
                      <td class="py-2 px-3 font-semibold text-slate-700">${escapeHTML(i.loanName)}</td>
                      <td class="py-2 px-3 text-slate-600">${formatDateBR(i.dueDate)}</td>
                      <td class="py-2 px-3 font-bold text-emerald-700">${formatDateBR(i.receivedDate || i.dueDate)}</td>
                      <td class="py-2 px-3 text-slate-500">${escapeHTML(i.note || 'Confirmado')}</td>
                      <td class="py-2 px-3.5 text-right font-extrabold text-emerald-700">${formatBRL(i.amount)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      ` : ''}

      <!-- Cronograma de Parcelas Restantes -->
      ${UI.reportDetailMode === 'full' && rep.pendingInsts.length > 0 ? `
        <div class="mb-2">
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2.5">
            ${rep.isGrouped
              ? `Cronograma de Vencimentos Agrupado por Dia (${rep.groupedPending.length} datas • ${rep.pendingInsts.length} parcelas)`
              : `Cronograma das Próximas Parcelas a Vencer (${rep.pendingInsts.length})`}
          </h3>
          ${rep.isGrouped ? `
            <div class="overflow-x-auto border border-slate-200 rounded-xl">
              <table class="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr class="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                    <th class="py-2 px-3.5">#</th>
                    <th class="py-2 px-3">Vencimento</th>
                    <th class="py-2 px-3">Composição no Dia</th>
                    <th class="py-2 px-3">Situação</th>
                    <th class="py-2 px-3.5 text-right">Total a Pagar no Dia</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${rep.groupedPending.map((g) => `
                    <tr class="${g.count > 1 ? 'bg-indigo-50/25' : ''}">
                      <td class="py-2.5 px-3.5 font-bold text-slate-400">${String(g.index).padStart(2, '0')}</td>
                      <td class="py-2.5 px-3 font-extrabold text-slate-900 whitespace-nowrap">${formatDateBR(g.dueDate)}</td>
                      <td class="py-2.5 px-3 text-slate-700">
                        ${g.count > 1 ? `<span class="inline-block text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 mr-1">${g.count} parcelas</span>` : ''}
                        <span>${escapeHTML(g.composition)}</span>
                      </td>
                      <td class="py-2.5 px-3 font-bold whitespace-nowrap ${g.status === 'overdue' ? 'text-rose-600' : 'text-amber-700'}">
                        ${g.status === 'overdue' ? `Em atraso (${g.maxDelay}d)` : g.status === 'today' ? 'Vence Hoje' : 'A Vencer'}
                      </td>
                      <td class="py-2.5 px-3.5 text-right font-extrabold text-slate-900 whitespace-nowrap text-sm">${formatBRL(g.totalAmount)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="overflow-x-auto border border-slate-200 rounded-xl">
              <table class="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr class="bg-slate-100 text-slate-600 font-bold border-b border-slate-200">
                    <th class="py-2 px-3.5">Parcela</th>
                    <th class="py-2 px-3">Contrato</th>
                    <th class="py-2 px-3">Vencimento</th>
                    <th class="py-2 px-3">Situação</th>
                    <th class="py-2 px-3.5 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${rep.pendingInsts.map((i) => `
                    <tr>
                      <td class="py-2 px-3.5 font-bold text-slate-800">${i.label}</td>
                      <td class="py-2 px-3 text-slate-700">${escapeHTML(i.loanName)}</td>
                      <td class="py-2 px-3 font-semibold text-slate-800">${formatDateBR(i.dueDate)}</td>
                      <td class="py-2 px-3 font-bold ${i.status === 'overdue' ? 'text-rose-600' : 'text-amber-700'}">
                        ${i.status === 'overdue' ? `Em atraso (${i.punctualityDays}d)` : i.status === 'today' ? 'Vence Hoje' : 'A Vencer'}
                      </td>
                      <td class="py-2 px-3.5 text-right font-extrabold text-slate-900">${formatBRL(i.amount)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      ` : ''}

      <div class="mt-6 pt-4 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-400">
        <span>Extrato individual gerado eletronicamente para simples conferência</span>
        <span>${escapeHTML(rep.person.name)} • ${rep.issuedAt}</span>
      </div>
    </div>
  `;
}

export function renderFinanceReportPrintFallbackHTML(rep) {
  if (!rep) return '';
  return `
    <div class="bg-white text-slate-900 p-6 space-y-5">
      <div class="flex items-start justify-between border-b-2 border-slate-900 pb-4">
        <div>
          <span class="text-[10px] font-extrabold uppercase tracking-widest text-emerald-700">AgiControl • Controle Financeiro</span>
          <h2 class="text-xl font-extrabold text-slate-900 mt-0.5">Relatório Financeiro — ${escapeHTML(rep.periodLabel)}</h2>
          <p class="text-xs text-slate-500">Escopo: ${escapeHTML(rep.scopeLabel)} • Emitido em ${formatDateBR(UI.todayISO)}</p>
        </div>
        <span class="text-[11px] font-bold text-slate-400">v${APP_VERSION}</span>
      </div>

      <div class="grid grid-cols-4 gap-3 text-xs tabular-nums print-break-avoid">
        <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
          <span class="text-[10px] font-bold uppercase text-emerald-800 block">Entradas</span>
          <strong class="text-base font-extrabold text-emerald-700 mt-0.5 block">${formatBRL(rep.totalIncome)}</strong>
        </div>
        <div class="p-3 rounded-xl bg-rose-50 border border-rose-200">
          <span class="text-[10px] font-bold uppercase text-rose-800 block">Saídas</span>
          <strong class="text-base font-extrabold text-rose-700 mt-0.5 block">${formatBRL(rep.totalExpense)}</strong>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <span class="text-[10px] font-bold uppercase text-slate-600 block">Resultado Líquido</span>
          <strong class="text-base font-extrabold ${rep.netResult >= 0 ? 'text-teal-700' : 'text-rose-700'} mt-0.5 block">${rep.netResult >= 0 ? '+' : ''}${formatBRL(rep.netResult)}</strong>
        </div>
        <div class="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
          <span class="text-[10px] font-bold uppercase text-indigo-800 block">Gastos Fixos (Base)</span>
          <strong class="text-base font-extrabold text-indigo-700 mt-0.5 block">${formatBRL(rep.totalFixedCommitted)}</strong>
        </div>
      </div>

      <div class="print-break-avoid">
        <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">1. Posição Consolidada por Conta</h3>
        <table class="w-full text-left border-collapse text-xs tabular-nums border border-slate-200">
          <thead>
            <tr class="bg-slate-100 border-b border-slate-200">
              <th class="py-2 px-2.5">Conta</th>
              <th class="py-2 px-2.5">Data Saldo Inicial</th>
              <th class="py-2 px-2.5 text-right">Abertura</th>
              <th class="py-2 px-2.5 text-right">Entradas</th>
              <th class="py-2 px-2.5 text-right">Saídas</th>
              <th class="py-2 px-2.5 text-right">Transf. Líq.</th>
              <th class="py-2 px-2.5 text-right">Saldo Final</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-200">
            ${rep.accountPositionRows.map((a) => `
              <tr>
                <td class="py-1.5 px-2.5 font-bold">${escapeHTML(a.name)}${a.excludeFromBudget ? ' [Fora Orç.]' : ''}</td>
                <td class="py-1.5 px-2.5">${formatDateBR(a.initialBalanceDate)}</td>
                <td class="py-1.5 px-2.5 text-right">${formatBRL(a.openingBalance)}</td>
                <td class="py-1.5 px-2.5 text-right text-emerald-700">${formatBRL(a.inflows)}</td>
                <td class="py-1.5 px-2.5 text-right text-rose-700">${formatBRL(a.outflows)}</td>
                <td class="py-1.5 px-2.5 text-right">${formatBRL(a.netTransfers)}</td>
                <td class="py-1.5 px-2.5 text-right font-extrabold">${formatBRL(a.closingBalance)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      ${rep.periodTxs.length > 0 ? `
        <div>
          <h3 class="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">2. Extrato de Lançamentos (${rep.periodTxs.length})</h3>
          <table class="w-full text-left border-collapse text-[11px] tabular-nums border border-slate-200">
            <thead>
              <tr class="bg-slate-100 border-b border-slate-200">
                <th class="py-1.5 px-2">Data</th>
                <th class="py-1.5 px-2">Descrição</th>
                <th class="py-1.5 px-2">Conta</th>
                <th class="py-1.5 px-2">Categoria</th>
                <th class="py-1.5 px-2">Status</th>
                <th class="py-1.5 px-2 text-right">Valor</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${rep.periodTxs.map((t) => `
                <tr>
                  <td class="py-1.5 px-2 whitespace-nowrap">${formatDateBR(t.date)}</td>
                  <td class="py-1.5 px-2 font-semibold">${escapeHTML(t.description)}</td>
                  <td class="py-1.5 px-2">${t.kind === 'transfer' ? `${escapeHTML(t.accountName)} -> ${escapeHTML(t.toAccountName)}` : escapeHTML(t.accountName)}</td>
                  <td class="py-1.5 px-2">${escapeHTML(t.categoryName)}</td>
                  <td class="py-1.5 px-2">${t.status === 'paid' ? 'Conciliado' : 'Não conciliado'}</td>
                  <td class="py-1.5 px-2 text-right font-bold">${t.kind === 'income' ? '+' : t.kind === 'expense' ? '-' : ''}${formatBRL(t.amount)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    </div>
  `;
}

// Constrói um documento PDF A4 vetorial oficial (independe de window.print() bloqueado em iframes)
export function generateVectorClientPDF(rep) {
  if (!window.jspdf || !window.jspdf.jsPDF) return null;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const margin = 14;
  const pageW = 210;
  const contentW = pageW - margin * 2; // 182mm

  // 1. Selo Superior
  doc.setFillColor(240, 253, 250);
  doc.setDrawColor(153, 246, 228);
  doc.roundedRect(margin, 14, 86, 6, 3, 3, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(15, 118, 110);
  doc.text('DEMONSTRATIVO OFICIAL PARA ACOMPANHAMENTO', margin + 3, 18.1);

  // Título e Subtítulo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafeText('Extrato de Empréstimos & Pagamentos'), margin, 26.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(pdfSafeText('Histórico transparente de parcelas quitadas e saldo atualizado'), margin, 31.8);

  // Quadro do Cliente à Direita
  const boxW = 62;
  const boxX = pageW - margin - boxW;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(boxX, 14, boxW, 20, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(rep.isPay ? 'Banco / Escopo' : 'Cliente', boxX + boxW - 3.5, 19, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  const clientNameSafe = pdfSafeText(rep.person.name).slice(0, 28);
  doc.text(clientNameSafe, boxX + boxW - 3.5, 25, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(pdfSafeText(`Emitido em: ${rep.issuedAt}`), boxX + boxW - 3.5, 30.5, { align: 'right' });

  // Linha divisória executiva
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(margin, 37.5, pageW - margin, 37.5);
  doc.setLineWidth(0.2);

  // 2. Quatro Cartões de Resumo Financeiro
  const gap = 3;
  const cardW = (contentW - gap * 3) / 4;
  const cardY = 42;
  const cardH = 19;

  const cards = [
    {
      label: 'TOTAL CONTRATADO',
      val: pdfSafeText(formatBRL(rep.totalContracted)),
      sub: '',
      fill: [248, 250, 252],
      border: [226, 232, 240],
      lblColor: [100, 116, 139],
      valColor: [15, 23, 42]
    },
    {
      label: 'TOTAL JÁ PAGO',
      val: pdfSafeText(formatBRL(rep.totalPaid)),
      sub: '',
      fill: [236, 253, 245],
      border: [167, 243, 208],
      lblColor: [6, 95, 70],
      valColor: [4, 120, 87]
    },
    {
      label: 'SALDO RESTANTE',
      val: pdfSafeText(formatBRL(rep.totalRemaining)),
      sub: '',
      fill: [255, 251, 235],
      border: [253, 230, 138],
      lblColor: [146, 64, 14],
      valColor: [146, 64, 14]
    },
    {
      label: 'PRÓXIMO VENCIMENTO',
      val: rep.nextDue ? pdfSafeText(formatBRL(rep.nextDue.total)) : '100% Quitado',
      sub: rep.nextDue ? pdfSafeText(`em ${formatDateBR(rep.nextDue.dueDate)}`) : 'Sem pendências',
      fill: [15, 23, 42],
      border: [15, 23, 42],
      lblColor: [203, 213, 225],
      valColor: [94, 234, 212],
      subColor: [203, 213, 225]
    }
  ];

  cards.forEach((c, idx) => {
    const cx = margin + idx * (cardW + gap);
    doc.setFillColor(...c.fill);
    doc.setDrawColor(...c.border);
    doc.roundedRect(cx, cardY, cardW, cardH, 2.2, 2.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...c.lblColor);
    doc.text(pdfSafeText(c.label), cx + 3, cardY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...c.valColor);
    doc.text(c.val, cx + 3, cardY + 12.2);

    if (c.sub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...(c.subColor || c.lblColor));
      doc.text(c.sub, cx + 3, cardY + 16.6);
    }
  });

  // 3. Barra Visual de Progresso
  const progY = 65;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, progY, contentW, 13.5, 2.2, 2.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  doc.text(pdfSafeText('Progresso Geral de Quitação'), margin + 3.5, progY + 5.2);

  doc.setTextColor(4, 120, 87);
  doc.text(
    pdfSafeText(`${formatPct(rep.pct)} concluído (${rep.paidInsts.length} de ${rep.allInsts.length} parcelas pagas)`),
    pageW - margin - 3.5,
    progY + 5.2,
    { align: 'right' }
  );

  const barX = margin + 3.5;
  const barW = contentW - 7;
  doc.setFillColor(226, 232, 240);
  doc.roundedRect(barX, progY + 8, barW, 2.8, 1.4, 1.4, 'F');
  if (rep.pct > 0) {
    const filledW = Math.max(2.5, Math.min(barW, (rep.pct / 100) * barW));
    doc.setFillColor(5, 150, 105);
    doc.roundedRect(barX, progY + 8, filledW, 2.8, 1.4, 1.4, 'F');
  }

  let curY = 84.5;

  // 4. Tabela: Resumo por Contrato
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('RESUMO POR CONTRATO', margin, curY);

  doc.autoTable({
    startY: curY + 2,
    margin: { left: margin, right: margin },
    head: [['Contrato', 'Vigência', 'Progresso', 'Contratado', 'Valor Pago', 'Saldo Restante']],
    body: rep.selectedLoans.map((l) => [
      pdfSafeText(l.name),
      pdfSafeText(`${formatYMShort(l.startYM)} a ${formatYMShort(l.endYM)}`),
      pdfSafeText(`${l.paidCount}/${l.installmentsCount} (${l.lifecycleStatus})`),
      pdfSafeText(formatBRL(l.contractedTotal)),
      pdfSafeText(formatBRL(l.paidAmount)),
      pdfSafeText(formatBRL(l.remainingAmount))
    ]),
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.4, textColor: [30, 41, 59] },
    headStyles: { fillColor: [241, 245, 249], textColor: [71, 85, 105], fontStyle: 'bold', lineWidth: 0.1, lineColor: [226, 232, 240] },
    columnStyles: {
      0: { fontStyle: 'bold' },
      2: { halign: 'center' },
      3: { halign: 'right' },
      4: { halign: 'right', textColor: [4, 120, 87], fontStyle: 'bold' },
      5: { halign: 'right', textColor: [180, 83, 9], fontStyle: 'bold' }
    },
    alternateRowStyles: { fillColor: [252, 253, 255] }
  });

  curY = (doc.lastAutoTable?.finalY || curY + 18) + 8;

  // 5. Tabela: Comprovante de Parcelas Já Pagas
  if (UI.reportDetailMode !== 'compact') {
    if (curY > 255) {
      doc.addPage();
      curY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(6, 95, 70);
    doc.text(
      pdfSafeText(
        rep.isGrouped
          ? `COMPROVANTE DE PAGAMENTOS AGRUPADOS POR DATA (${rep.groupedPaid.length} DATAS)`
          : `COMPROVANTE DE PARCELAS JÁ PAGAS (${rep.paidInsts.length})`
      ),
      margin,
      curY
    );

    if (rep.paidInsts.length === 0) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(margin, curY + 2.5, contentW, 9, 2, 2, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('Nenhum pagamento registrado até o momento para este filtro.', margin + 3.5, curY + 8.2);
      curY += 17;
    } else if (rep.isGrouped) {
      doc.autoTable({
        startY: curY + 2,
        margin: { left: margin, right: margin },
        head: [['Vencimento', 'Composição dos Contratos no Dia', 'Pago em', 'Total Pago no Dia']],
        body: rep.groupedPaid.map((g) => [
          pdfSafeText(formatDateBR(g.dueDate)),
          pdfSafeText(g.composition + (g.notes ? ` (${g.notes})` : '')),
          pdfSafeText(g.receivedDateLabel),
          pdfSafeText(formatBRL(g.totalAmount))
        ]),
        styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2.3, textColor: [30, 41, 59] },
        headStyles: { fillColor: [236, 253, 245], textColor: [6, 95, 70], fontStyle: 'bold', lineWidth: 0.1, lineColor: [167, 243, 208] },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 25 },
          2: { textColor: [4, 120, 87], fontStyle: 'bold', cellWidth: 26 },
          3: { halign: 'right', textColor: [4, 120, 87], fontStyle: 'bold', cellWidth: 32 }
        },
        alternateRowStyles: { fillColor: [247, 254, 250] }
      });
      curY = (doc.lastAutoTable?.finalY || curY + 18) + 8;
    } else {
      doc.autoTable({
        startY: curY + 2,
        margin: { left: margin, right: margin },
        head: [['Parcela', 'Contrato', 'Vencimento', 'Pago em', 'Observação', 'Valor Pago']],
        body: rep.paidInsts.map((i) => [
          pdfSafeText(i.label),
          pdfSafeText(i.loanName),
          pdfSafeText(formatDateBR(i.dueDate)),
          pdfSafeText(formatDateBR(i.receivedDate || i.dueDate)),
          pdfSafeText(i.note || 'Confirmado'),
          pdfSafeText(formatBRL(i.amount))
        ]),
        styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2.2, textColor: [30, 41, 59] },
        headStyles: { fillColor: [236, 253, 245], textColor: [6, 95, 70], fontStyle: 'bold', lineWidth: 0.1, lineColor: [167, 243, 208] },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 18 },
          3: { textColor: [4, 120, 87], fontStyle: 'bold' },
          5: { halign: 'right', textColor: [4, 120, 87], fontStyle: 'bold' }
        },
        alternateRowStyles: { fillColor: [247, 254, 250] }
      });
      curY = (doc.lastAutoTable?.finalY || curY + 18) + 8;
    }
  }

  // 6. Tabela: Cronograma das Próximas Parcelas a Vencer
  if (UI.reportDetailMode === 'full' && rep.pendingInsts.length > 0) {
    if (curY > 252) {
      doc.addPage();
      curY = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(
      pdfSafeText(
        rep.isGrouped
          ? `CRONOGRAMA DE VENCIMENTOS AGRUPADO POR DIA (${rep.groupedPending.length} DATAS)`
          : `CRONOGRAMA DAS PRÓXIMAS PARCELAS A VENCER (${rep.pendingInsts.length})`
      ),
      margin,
      curY
    );

    if (rep.isGrouped) {
      doc.autoTable({
        startY: curY + 2,
        margin: { left: margin, right: margin },
        head: [['#', 'Vencimento', 'Composição no Dia', 'Situação', 'Total no Dia']],
        body: rep.groupedPending.map((g) => [
          String(g.index).padStart(2, '0'),
          pdfSafeText(formatDateBR(g.dueDate)),
          pdfSafeText(g.composition),
          pdfSafeText(
            g.status === 'overdue'
              ? `Em atraso (${g.maxDelay}d)`
              : g.status === 'today'
              ? 'Vence Hoje'
              : 'A Vencer'
          ),
          pdfSafeText(formatBRL(g.totalAmount))
        ]),
        styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2.3, textColor: [30, 41, 59] },
        headStyles: { fillColor: [241, 245, 249], textColor: [71, 85, 105], fontStyle: 'bold', lineWidth: 0.1, lineColor: [226, 232, 240] },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 11 },
          1: { fontStyle: 'bold', cellWidth: 25 },
          3: { fontStyle: 'bold', cellWidth: 27 },
          4: { halign: 'right', fontStyle: 'bold', cellWidth: 30 }
        },
        didParseCell(data) {
          if (data.section === 'body' && data.column.index === 3) {
            const txt = String(data.cell.raw || '');
            if (txt.includes('atraso')) data.cell.styles.textColor = [225, 29, 72];
            else data.cell.styles.textColor = [180, 83, 9];
          }
        },
        alternateRowStyles: { fillColor: [252, 253, 255] }
      });
    } else {
      doc.autoTable({
        startY: curY + 2,
        margin: { left: margin, right: margin },
        head: [['Parcela', 'Contrato', 'Vencimento', 'Situação', 'Valor']],
        body: rep.pendingInsts.map((i) => [
          pdfSafeText(i.label),
          pdfSafeText(i.loanName),
          pdfSafeText(formatDateBR(i.dueDate)),
          pdfSafeText(
            i.status === 'overdue'
              ? `Em atraso (${i.punctualityDays}d)`
              : i.status === 'today'
              ? 'Vence Hoje'
              : 'A Vencer'
          ),
          pdfSafeText(formatBRL(i.amount))
        ]),
        styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2.2, textColor: [30, 41, 59] },
        headStyles: { fillColor: [241, 245, 249], textColor: [71, 85, 105], fontStyle: 'bold', lineWidth: 0.1, lineColor: [226, 232, 240] },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 20 },
          3: { fontStyle: 'bold' },
          4: { halign: 'right', fontStyle: 'bold' }
        },
        didParseCell(data) {
          if (data.section === 'body' && data.column.index === 3) {
            const txt = String(data.cell.raw || '');
            if (txt.includes('atraso')) data.cell.styles.textColor = [225, 29, 72];
            else data.cell.styles.textColor = [180, 83, 9];
          }
        },
        alternateRowStyles: { fillColor: [252, 253, 255] }
      });
    }
  }

  // 7. Rodapé numerado em todas as páginas
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, 285, pageW - margin, 285);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(148, 163, 184);
    doc.text(pdfSafeText('Extrato individual gerado eletronicamente para simples conferência'), margin, 289.5);
    doc.text(
      pdfSafeText(`${rep.person.name} | Emitido em ${rep.issuedAt} | Página ${p} de ${totalPages}`),
      pageW - margin,
      289.5,
      { align: 'right' }
    );
  }

  return doc;
}
