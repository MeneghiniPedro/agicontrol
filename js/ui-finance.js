// ============================================================================
// AgiControl v1.2.0 — Interface do Módulo Controle Financeiro & Gráficos SVG
// ============================================================================
import { COLOR_THEMES, DEFAULT_PAGE_LIMIT } from './config.js?v=1.2.0';
import {
  round2,
  escapeHTML,
  formatBRL,
  formatPct,
  formatDateBR,
  formatYMShort,
  formatYMCompact,
  addMonthsToYM,
  getInitials
} from './utils.js?v=1.2.0';
import { UI } from './state.js?v=1.2.0';
import {
  computeFinanceOverview,
  evaluateTransferPairCandidate,
  getAccountTypeLabel,
  getTxSubTypeLabel
} from './engine-finance.js?v=1.2.0';
import { buildFinanceReportPayload } from './pdf-reports.js?v=1.2.0';

export function renderFinancePieChartSVG(slices, kind = 'income') {
  const palette = kind === 'income'
    ? ['#059669', '#0d9488', '#2563eb', '#4f46e5', '#16a34a', '#0284c7', '#65a30d']
    : ['#e11d48', '#d97706', '#4f46e5', '#2563eb', '#7c3aed', '#0d9488', '#475569'];

  const total = round2((slices || []).reduce((s, x) => s + x.total, 0));
  if (!slices || slices.length === 0 || total <= 0) {
    return `
      <div class="h-44 flex flex-col items-center justify-center text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700 p-4">
        <i data-lucide="pie-chart" class="w-6 h-6 text-slate-400 mb-1.5"></i>
        <p class="text-xs font-bold text-slate-500 dark:text-slate-400">
          Nenhuma ${kind === 'income' ? 'receita lançada' : 'despesa lançada'} neste mês
        </p>
        <button
          type="button"
          onclick="AppActions.openFinTxModal(null, '${kind}')"
          class="mt-2 px-3 py-1.5 rounded-lg text-[11px] font-extrabold ${kind === 'income' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'} cursor-pointer"
        >
          + Lançar ${kind === 'income' ? 'Receita' : 'Despesa'}
        </button>
      </div>
    `;
  }

  const cx = 65;
  const cy = 65;
  const r = 54;
  let angleDeg = -90;

  const svgPaths = slices.map((sl, idx) => {
    const sweep = (sl.total / total) * 360;
    const startRad = (angleDeg * Math.PI) / 180;
    const endRad = ((angleDeg + sweep) * Math.PI) / 180;
    angleDeg += sweep;

    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const largeArc = sweep > 180 ? 1 : 0;
    const color = palette[idx % palette.length];
    const safeKind = kind === 'income' ? 'income' : 'expense';
    const dataAttrs = `data-pie-kind="${safeKind}" data-pie-name="${escapeHTML(sl.name)}" data-pie-total="${Number(sl.total) || 0}" data-pie-pct="${(Number(sl.pct) || 0).toFixed(1)}" onclick="AppActions.inspectFinPieFromEl(this)"`;

    if (slices.length === 1 || sweep >= 359.95) {
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" class="cursor-pointer transition-opacity hover:opacity-90" ${dataAttrs}><title>${escapeHTML(sl.name)}: ${formatBRL(sl.total)} (${formatPct(sl.pct, 1)})</title></circle>`;
    }

    const pathD = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
    return `<path d="${pathD}" fill="${color}" stroke="#ffffff" stroke-width="1.4" class="cursor-pointer transition-opacity hover:opacity-85" ${dataAttrs}><title>${escapeHTML(sl.name)}: ${formatBRL(sl.total)} (${formatPct(sl.pct, 1)})</title></path>`;
  });

  const inspected = UI.finHoveredPieSlice && UI.finHoveredPieSlice.kind === kind ? UI.finHoveredPieSlice : null;

  return `
    <div class="space-y-3">
      <div class="flex flex-col sm:flex-row items-center gap-4">
        <div class="relative w-36 h-36 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 130 130" class="w-36 h-36 drop-shadow-2xs">
            ${svgPaths.join('')}
            <circle cx="${cx}" cy="${cy}" r="25" fill="currentColor" class="text-white dark:text-slate-900" />
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
            <span class="text-[9px] font-extrabold uppercase text-slate-400">${kind === 'income' ? 'Receitas' : 'Despesas'}</span>
            <strong class="text-[11px] font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">${formatBRL(total)}</strong>
          </div>
        </div>

        <div class="flex-1 w-full space-y-1.5 max-h-40 overflow-y-auto pr-1 text-xs tabular-nums">
          ${slices.map((sl, idx) => `
            <div class="flex items-center justify-between gap-2 py-0.5">
              <span class="inline-flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${palette[idx % palette.length]}"></span>
                <span class="font-semibold text-slate-700 dark:text-slate-200 truncate">${escapeHTML(sl.name)}</span>
              </span>
              <span class="font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                ${formatBRL(sl.total)} <span class="text-[10px] font-bold text-slate-400">(${formatPct(sl.pct, 1)})</span>
              </span>
            </div>
          `).join('')}
        </div>
      </div>

      ${inspected ? `
        <div class="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between text-xs tabular-nums">
          <span class="font-bold text-slate-700 dark:text-slate-200">${escapeHTML(inspected.name)}</span>
          <strong class="font-extrabold ${kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
            ${formatBRL(inspected.amount)} (${formatPct(inspected.pct, 1)})
          </strong>
        </div>
      ` : ''}
    </div>
  `;
}

// ============================================================================

export function renderFinanceDashboardTab() {
  const ov = computeFinanceOverview(UI.finSelectedMonth);
  const allWidgets = [...(ov.dashboardWidgets || [])].sort((a, b) => a.order - b.order);
  const activeWidgets = allWidgets.filter((w) => w.enabled !== false);
  const hiddenCount = allWidgets.filter((w) => w.enabled === false).length;

  const isPositive = ov.monthNetResult > 0;
  const isZero = Math.abs(ov.monthNetResult) < 0.005;

  const maxBarVal = Math.max(
    ...ov.chartSeries.map((m) => Math.max(m.income, m.expense)),
    100
  );

  const nwValues = ov.chartSeries.map((m) => m.netWorth);
  const minNW = nwValues.length > 0 ? Math.min(...nwValues, 0) : 0;
  const maxNW = nwValues.length > 0 ? Math.max(...nwValues, 100) : 100;
  const spanNW = Math.max(1, maxNW - minNW);

  const renderWidgetControls = (w) => `
    <div class="inline-flex items-center gap-1 shrink-0">
      <button
        type="button"
        onclick="AppActions.toggleFinWidget('${escapeHTML(w.id)}', false)"
        title="Remover este dash do painel"
        class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer transition-colors"
      >
        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        <span class="hidden sm:inline">Remover</span>
      </button>
    </div>
  `;

  const renderDashCard = (w) => {
    if (w.type === 'monthly_forecast') {
      const projNet = ov.projectedMonthNet;
      const projZero = Math.abs(projNet) < 0.005;
      const projPos = projNet > 0;
      const projBadgeCls = projZero
        ? 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
        : projPos
        ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
        : 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800';
      const projBadgeTxt = projZero
        ? 'Projeção Equilibrada (R$ 0,00)'
        : projPos
        ? 'Tendência: Fechar no Verde'
        : 'Alerta: Tendência no Vermelho';
      const projBorder = projZero
        ? 'border-slate-200/80 dark:border-slate-800'
        : projPos
        ? 'border-emerald-300/85 dark:border-emerald-800/80'
        : 'border-rose-300/85 dark:border-rose-800/80';

      const activeFixIncCount = ov.targetMonthFixedIncomes.filter((f) => f.active !== false).length;
      const activeFixExpCount = ov.targetMonthFixedExpenses.filter((f) => f.active !== false).length;

      return `
        <div class="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border ${projBorder} shadow-sm space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2.5">
              <span class="px-3 py-1 rounded-full text-xs font-extrabold uppercase border ${projBadgeCls}">
                ${projBadgeTxt}
              </span>
              <h4 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                ${escapeHTML(w.title)} — ${formatYMShort(ov.targetYM)}
              </h4>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                onclick="AppActions.setTab('fin_budget')"
                class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold cursor-pointer"
              >
                Configurar Fixos
              </button>
              ${renderWidgetControls(w)}
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 tabular-nums">
            <div class="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/60">
              <span class="text-[11px] font-extrabold uppercase text-emerald-800 dark:text-emerald-300 block">Receitas Previstas no Mês</span>
              <strong class="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1 block">+${formatBRL(ov.projectedMonthIncome)}</strong>
              <span class="text-[11px] text-slate-500 mt-0.5 block">
                Realizado: +${formatBRL(ov.monthIncome)} • Fixas a receber: +${formatBRL(ov.targetMonthPendingFixedIncomes)}
              </span>
            </div>

            <div class="p-4 rounded-xl bg-rose-50/60 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/60">
              <span class="text-[11px] font-extrabold uppercase text-rose-800 dark:text-rose-300 block">Gastos Previstos no Mês</span>
              <strong class="text-xl font-extrabold text-rose-700 dark:text-rose-300 mt-1 block">-${formatBRL(ov.projectedMonthExpense)}</strong>
              <span class="text-[11px] text-slate-500 mt-0.5 block">
                Realizado: -${formatBRL(ov.monthExpense)} • Fixos a pagar: -${formatBRL(ov.targetMonthPendingFixedExpenses)}
              </span>
            </div>

            <div class="p-4 rounded-xl ${
              projZero
                ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                : projPos
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-rose-600 text-white border-rose-500'
            } border">
              <span class="text-[11px] font-extrabold uppercase ${projZero ? 'text-slate-500' : 'text-white/85'} block">Saldo Previsto de Fechamento</span>
              <strong class="text-xl font-extrabold mt-1 block">
                ${projNet > 0 ? '+' : ''}${formatBRL(projNet)}
              </strong>
              <span class="text-[11px] ${projZero ? 'text-slate-500' : 'text-white/85'} mt-0.5 block">
                ${activeFixIncCount} receita(s) fixa(s) • ${activeFixExpCount} gasto(s) fixo(s)
              </span>
            </div>
          </div>
        </div>
      `;
    }

    if (w.type === 'month_balance') {
      const badgeCls = isZero
        ? 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
        : isPositive
        ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
        : 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800';
      const badgeTxt = isZero ? 'Mês Equilibrado (R$ 0,00)' : isPositive ? 'Fechou no Positivo' : 'Fechou no Negativo';
      const cardBorder = isZero
        ? 'border-slate-200/80 dark:border-slate-800'
        : isPositive
        ? 'border-emerald-300/80 dark:border-emerald-800/80'
        : 'border-rose-300/80 dark:border-rose-800/80';

      return `
        <div class="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border ${cardBorder} shadow-sm space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2.5">
              <span class="px-3 py-1 rounded-full text-xs font-extrabold uppercase border ${badgeCls}">
                ${badgeTxt}
              </span>
              <h4 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                ${escapeHTML(w.title)} — ${formatYMShort(ov.targetYM)}
              </h4>
            </div>
            ${renderWidgetControls(w)}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-4 gap-3.5 tabular-nums">
            <div class="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/60">
              <span class="text-[11px] font-extrabold uppercase text-emerald-800 dark:text-emerald-300 block">Receitas do Mês</span>
              <strong class="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1 block">+${formatBRL(ov.monthIncome)}</strong>
              <span class="text-[11px] text-slate-500 mt-0.5 block">
                ${ov.monthPendingIncome > 0 ? `Não conciliado: +${formatBRL(ov.monthPendingIncome)}` : '100% conciliado no mês'}
              </span>
            </div>

            <div class="p-4 rounded-xl bg-rose-50/60 dark:bg-rose-950/25 border border-rose-200/70 dark:border-rose-900/60">
              <span class="text-[11px] font-extrabold uppercase text-rose-800 dark:text-rose-300 block">Despesas do Mês</span>
              <strong class="text-xl font-extrabold text-rose-700 dark:text-rose-300 mt-1 block">-${formatBRL(ov.monthExpense)}</strong>
              <span class="text-[11px] text-slate-500 mt-0.5 block">
                ${ov.monthPendingExpense > 0 ? `Não conciliado: -${formatBRL(ov.monthPendingExpense)}` : '100% conciliado no mês'}
              </span>
            </div>

            <div class="p-4 rounded-xl ${
              isZero
                ? 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                : isPositive
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-rose-600 text-white border-rose-500'
            } border">
              <span class="text-[11px] font-extrabold uppercase ${isZero ? 'text-slate-500' : 'text-white/85'} block">Resultado do Mês</span>
              <strong class="text-xl font-extrabold mt-1 block">
                ${ov.monthNetResult > 0 ? '+' : ''}${formatBRL(ov.monthNetResult)}
              </strong>
              <span class="text-[11px] ${isZero ? 'text-slate-500' : 'text-white/85'} mt-0.5 block">
                ${ov.monthIncome > 0 ? `Taxa líquida: ${formatPct(ov.monthSavingsRatePct, 1)}` : 'Sem entradas no mês'}
              </span>
            </div>

            <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <span class="text-[11px] font-extrabold uppercase text-slate-500 dark:text-slate-400 block">Transferências (Neutras)</span>
              <strong class="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1 block">${formatBRL(ov.monthTransfers)}</strong>
              <span class="text-[11px] text-slate-500 mt-0.5 block">Não inflam ganhos/gastos</span>
            </div>
          </div>
        </div>
      `;
    }

    if (w.type === 'income_pie') {
      return `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                ${escapeHTML(w.title)}
              </h4>
              <p class="text-[11px] text-slate-500">Distribuição das entradas em ${formatYMShort(ov.targetYM)}</p>
            </div>
            ${renderWidgetControls(w)}
          </div>
          ${renderFinancePieChartSVG(ov.incomeByCategory, 'income')}
        </div>
      `;
    }

    if (w.type === 'expense_pie') {
      return `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                ${escapeHTML(w.title)}
              </h4>
              <p class="text-[11px] text-slate-500">Distribuição das saídas em ${formatYMShort(ov.targetYM)}</p>
            </div>
            ${renderWidgetControls(w)}
          </div>
          ${renderFinancePieChartSVG(ov.expenseByCategory, 'expense')}
        </div>
      `;
    }

    if (w.type === 'cashflow_bar') {
      return `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <i data-lucide="bar-chart-3" class="w-4 h-4 text-teal-600"></i>
                ${escapeHTML(w.title)}
              </h4>
              <p class="text-[11px] text-slate-500">Entradas (verde) vs. Saídas (vermelho) — últimos meses</p>
            </div>
            ${renderWidgetControls(w)}
          </div>

          <div data-preserve-scroll-x="fin-cashflow-${escapeHTML(w.id)}" class="touch-scroll-x overflow-x-auto pb-1">
            <div class="min-w-[440px] space-y-2 tabular-nums">
              <div class="h-44 flex items-end gap-2.5 pt-4 px-2 border-b border-slate-200 dark:border-slate-800">
                ${ov.chartSeries.map((m) => {
                  const incH = m.income > 0 ? Math.max(6, (m.income / maxBarVal) * 88) : 2;
                  const expH = m.expense > 0 ? Math.max(6, (m.expense / maxBarVal) * 88) : 2;
                  const isCur = m.ym === ov.targetYM;
                  return `
                    <button
                      type="button"
                      onclick="AppActions.setUI('finSelectedMonth', '${m.ym}')"
                      title="${formatYMShort(m.ym)} — Entradas: ${formatBRL(m.income)} | Saídas: ${formatBRL(m.expense)} | Saldo: ${formatBRL(m.net)}"
                      class="flex-1 h-full flex flex-col justify-end items-center gap-1 rounded-lg px-0.5 cursor-pointer ${isCur ? 'bg-teal-50/70 dark:bg-teal-950/30 ring-1 ring-teal-400/50' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}"
                    >
                      <div class="w-full flex items-end justify-center gap-1 h-32">
                        <div style="height:${incH}%" class="w-3 rounded-t bg-emerald-500"></div>
                        <div style="height:${expH}%" class="w-3 rounded-t bg-rose-500"></div>
                      </div>
                      <span class="text-[10px] font-extrabold ${isCur ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500'}">${formatYMCompact(m.ym)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (w.type === 'networth_line') {
      const pts = ov.chartSeries.map((m, idx) => {
        const x = ov.chartSeries.length <= 1 ? 160 : 22 + (idx / (ov.chartSeries.length - 1)) * 276;
        const y = 104 - ((m.netWorth - minNW) / spanNW) * 78;
        return { x, y, ym: m.ym, val: m.netWorth };
      });
      const polyLine = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      const areaPath = pts.length > 1
        ? `M ${pts[0].x.toFixed(1)},108 L ${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${pts[pts.length - 1].x.toFixed(1)},108 Z`
        : '';
      const curMonthNW = ov.chartSeries.find((m) => m.ym === ov.targetYM)?.netWorth ?? ov.totalBudgetBalance;

      return `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <i data-lucide="trending-up" class="w-4 h-4 text-emerald-600"></i>
                ${escapeHTML(w.title)}
              </h4>
              <p class="text-[11px] text-slate-500 tabular-nums">
                Patrimônio em ${formatYMShort(ov.targetYM)}: <strong class="text-slate-900 dark:text-white">${formatBRL(curMonthNW)}</strong>
              </p>
            </div>
            ${renderWidgetControls(w)}
          </div>

          <div class="space-y-2">
            <svg viewBox="0 0 320 122" class="w-full h-40 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200/70 dark:border-slate-700/70">
              <defs>
                <linearGradient id="finNwGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#0d9488" stop-opacity="0.28" />
                  <stop offset="100%" stop-color="#0d9488" stop-opacity="0.02" />
                </linearGradient>
              </defs>
              <line x1="16" y1="108" x2="304" y2="108" stroke="currentColor" class="text-slate-200 dark:text-slate-700" stroke-width="1" />
              ${areaPath ? `<path d="${areaPath}" fill="url(#finNwGrad)" />` : ''}
              ${pts.length > 1 ? `<polyline fill="none" stroke="#0d9488" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${polyLine}" />` : ''}
              ${pts.map((pt) => `
                <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${pt.ym === ov.targetYM ? '4.5' : '3.2'}" fill="${pt.ym === ov.targetYM ? '#059669' : '#0d9488'}" stroke="#ffffff" stroke-width="1.2" class="cursor-pointer" onclick="AppActions.setUI('finSelectedMonth', '${pt.ym}')">
                  <title>${formatYMShort(pt.ym)}: ${formatBRL(pt.val)}</title>
                </circle>
              `).join('')}
            </svg>
            <div class="flex items-center justify-between text-[10px] font-bold text-slate-400 px-1 tabular-nums">
              <span>${pts[0] ? `${formatYMCompact(pts[0].ym)} (${formatBRL(pts[0].val)})` : ''}</span>
              <span>${pts[pts.length - 1] ? `${formatYMCompact(pts[pts.length - 1].ym)} (${formatBRL(pts[pts.length - 1].val)})` : ''}</span>
            </div>
          </div>
        </div>
      `;
    }

    if (w.type === 'budget_progress') {
      const limitedRows = ov.targetCategoryBudgets.filter((r) => r.limit > 0);
      return `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">${escapeHTML(w.title)}</h4>
              <p class="text-[11px] text-slate-500">Metas definidas em ${formatYMShort(ov.targetYM)}</p>
            </div>
            ${renderWidgetControls(w)}
          </div>
          ${limitedRows.length === 0 ? `
            <div class="p-5 text-center rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
              Nenhum limite definido para ${formatYMShort(ov.targetYM)}.
              <button type="button" onclick="AppActions.setTab('fin_budget')" class="block mx-auto mt-2 px-3 py-1.5 rounded-lg bg-teal-600 text-white font-extrabold cursor-pointer">Configurar Orçamento</button>
            </div>
          ` : `
            <div class="space-y-2.5 max-h-44 overflow-y-auto pr-1 text-xs tabular-nums">
              ${limitedRows.map((r) => `
                <div class="space-y-1">
                  <div class="flex items-center justify-between">
                    <span class="font-bold text-slate-700 dark:text-slate-200">${escapeHTML(r.categoryName)}</span>
                    <span class="font-extrabold ${r.overBudget ? 'text-rose-600' : 'text-slate-700 dark:text-slate-200'}">${formatBRL(r.spent)} / ${formatBRL(r.limit)}</span>
                  </div>
                  <div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div style="width:${Math.min(100, r.pct)}%" class="h-full ${r.overBudget ? 'bg-rose-500' : r.nearLimit ? 'bg-amber-500' : 'bg-teal-500'} rounded-full"></div>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      `;
    }

    if (w.type === 'fixed_commitment') {
      const commitPct = ov.monthIncome > 0 ? (ov.targetMonthFixedTotal / ov.monthIncome) * 100 : 0;
      return `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3 tabular-nums">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">${escapeHTML(w.title)}</h4>
              <p class="text-[11px] text-slate-500">O que você gasta no mês "sem fazer nada" (${formatYMShort(ov.targetYM)})</p>
            </div>
            ${renderWidgetControls(w)}
          </div>
          <div class="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
            <span class="text-[11px] font-bold uppercase text-indigo-700 dark:text-indigo-300 block">Total Fixo Recorrente</span>
            <strong class="text-2xl font-extrabold text-indigo-700 dark:text-indigo-300 mt-0.5 block">${formatBRL(ov.targetMonthFixedTotal)}</strong>
            <span class="text-xs text-slate-600 dark:text-slate-300 mt-1 block">
              ${ov.monthIncome > 0 ? `Compromete ${formatPct(commitPct, 1)} das receitas realizadas do mês` : `${ov.targetMonthFixedExpenses.length} gasto(s) fixo(s) ativo(s)`}
            </span>
          </div>
        </div>
      `;
    }

    return '';
  };

  return `
    <div class="space-y-6">
      <!-- BARRA DE COMANDO DO DASHBOARD FINANCEIRO -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Módulo Independente • Controle Financeiro</span>
          <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">Dashboard Financeiro & Acompanhamento de Saldos</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            Saldos calculados a partir da data estipulada em cada conta • Contas <strong>Fora do orçamento</strong> não inflam o resumo principal.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5">
            <button type="button" onclick="AppActions.shiftFinMonth('finSelectedMonth', -1)" class="px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 text-xs font-extrabold cursor-pointer" title="Mês anterior">◀</button>
            <select
              onchange="AppActions.setUI('finSelectedMonth', this.value)"
              class="px-2.5 py-1.5 bg-transparent text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
            >
              ${ov.availableMonthsDesc.map((ym) => `<option value="${ym}" ${ov.targetYM === ym ? 'selected' : ''}>${formatYMShort(ym)}</option>`).join('')}
            </select>
            <button type="button" onclick="AppActions.shiftFinMonth('finSelectedMonth', 1)" class="px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 text-xs font-extrabold cursor-pointer" title="Próximo mês">▶</button>
          </div>

          <button
            type="button"
            onclick="AppActions.openFinTxModal(null, 'income')"
            class="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
          >
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Receita
          </button>

          <button
            type="button"
            onclick="AppActions.openFinTxModal(null, 'expense')"
            class="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
          >
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Despesa
          </button>

          <button
            type="button"
            onclick="AppActions.openFinWidgetsModal()"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-extrabold cursor-pointer"
          >
            <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5 text-teal-400"></i>
            <span>Personalizar Dashes${hiddenCount > 0 ? ` (+${hiddenCount})` : ''}</span>
          </button>
        </div>
      </div>

      <!-- 3 KPIs FIXOS DE PATRIMÔNIO & SALDOS -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Saldo Disponível (No Orçamento)</span>
            <div class="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <i data-lucide="wallet" class="w-4 h-4"></i>
            </div>
          </div>
          <div class="text-2xl font-extrabold ${ov.totalBudgetBalance >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}">
            ${formatBRL(ov.totalBudgetBalance)}
          </div>
          <p class="text-xs text-slate-500 mt-1">${ov.includedAccounts.length} conta(s) ativa(s) no resumo principal</p>
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Contas Fora do Orçamento</span>
            <div class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <i data-lucide="shield-check" class="w-4 h-4"></i>
            </div>
          </div>
          <div class="text-2xl font-extrabold text-amber-600 dark:text-amber-400">${formatBRL(ov.totalExcludedBalance)}</div>
          <p class="text-xs text-slate-500 mt-1">
            ${ov.excludedAccounts.length} conta(s) isolada(s) • Total Geral: <strong>${formatBRL(ov.totalAllAccountsBalance)}</strong>
          </p>
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div class="flex items-center justify-between mb-1.5">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Gastos Fixos (${formatYMShort(ov.targetYM)})</span>
            <div class="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <i data-lucide="calendar-clock" class="w-4 h-4"></i>
            </div>
          </div>
          <div class="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">${formatBRL(ov.targetMonthFixedTotal)}</div>
          <p class="text-xs text-slate-500 mt-1">
            Custo mensal "sem fazer nada" (${ov.targetMonthFixedExpenses.filter((f) => f.active !== false).length} itens)
          </p>
        </div>
      </div>

      <!-- GRADE DE DASHBOARDS CUSTOMIZÁVEIS -->
      ${activeWidgets.length === 0 ? `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
          <p class="text-sm font-extrabold text-slate-700 dark:text-slate-200">Todos os blocos de gráfico foram ocultados.</p>
          <button type="button" onclick="AppActions.openFinWidgetsModal()" class="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold cursor-pointer">
            + Incluir / Restaurar Dashboards
          </button>
        </div>
      ` : `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          ${activeWidgets.map((w) => renderDashCard(w)).join('')}
        </div>
      `}
    </div>
  `;
}

// ============================================================================
// CONTROLE FINANCEIRO — ABA 2: LANÇAMENTOS (POR CONTA / TODAS + OFX EXCLUSIVO)
// ============================================================================
export function renderFinanceTransactionsTab() {
  const ov = computeFinanceOverview(UI.finSelectedMonth);
  const selectedAcc = UI.finAccountFilter !== 'all'
    ? ov.accounts.find((a) => a.id === UI.finAccountFilter) || null
    : null;
  const q = (UI.finSearch || '').trim().toLowerCase();

  const filtered = ov.transactions.filter((t) => {
    if (UI.finAccountFilter !== 'all' && t.accountId !== UI.finAccountFilter && t.toAccountId !== UI.finAccountFilter) {
      return false;
    }
    if (UI.finTxMonthFilter !== 'all' && t.ym !== UI.finTxMonthFilter) return false;
    if (UI.finKindFilter !== 'all') {
      if (UI.finKindFilter === 'transfer') {
        if (t.kind !== 'transfer' && !t.isPairedTransfer) return false;
      } else {
        if (t.isPairedTransfer || t.kind !== UI.finKindFilter) return false;
      }
    }
    if (UI.finStatusFilter !== 'all' && t.status !== UI.finStatusFilter) return false;
    if (UI.finCategoryFilter !== 'all' && (t.isPairedTransfer || t.categoryId !== UI.finCategoryFilter)) return false;
    if (q) {
      const hay = `${t.description} ${t.accountName} ${t.toAccountName} ${t.pairedAccountName || ''} ${t.categoryName} ${formatDateBR(t.date)} ${t.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Entradas e Saídas operacionais no filtro (Conciliados + Não conciliados, excluindo transferências na visão geral e mantendo fluxo da conta quando filtrada)
  const sumIn = round2(
    filtered
      .filter((t) =>
        !t.beforeFromInitDate &&
        ((!t.isPairedTransfer && t.kind === 'income' && t.subType !== 'adjustment') ||
          (selectedAcc && ((t.kind === 'transfer' && t.toAccountId === selectedAcc.id) || (t.isPairedTransfer && t.kind === 'income' && t.accountId === selectedAcc.id))))
      )
      .reduce((s, t) => s + t.amount, 0)
  );
  const sumOut = round2(
    filtered
      .filter((t) =>
        !t.beforeFromInitDate &&
        ((!t.isPairedTransfer && t.kind === 'expense' && t.subType !== 'adjustment') ||
          (selectedAcc && ((t.kind === 'transfer' && t.accountId === selectedAcc.id) || (t.isPairedTransfer && t.kind === 'expense' && t.accountId === selectedAcc.id))))
      )
      .reduce((s, t) => s + t.amount, 0)
  );
  const unreconciledInFilter = filtered.filter((t) => t.status === 'pending').length;

  return `
    <div class="space-y-5">
      <!-- SELETOR RÁPIDO DE CONTA CORRENTE ("TODAS AS CONTAS" OU CONTA ESPECÍFICA) -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onclick="AppActions.setUI('finAccountFilter', 'all')"
              class="px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                UI.finAccountFilter === 'all'
                  ? 'bg-slate-900 text-white dark:bg-teal-600 shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }"
            >
              Todas as Contas (${ov.accounts.length})
            </button>
            ${ov.accounts.map((acc) => {
              const isSel = UI.finAccountFilter === acc.id;
              const th = COLOR_THEMES[acc.color] || COLOR_THEMES.teal;
              return `
                <button
                  type="button"
                  onclick="AppActions.setUI('finAccountFilter', '${acc.id}')"
                  class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                    isSel
                      ? 'bg-slate-900 text-white dark:bg-teal-600 shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }"
                >
                  <span class="w-2 h-2 rounded-full ${th.dot}"></span>
                  ${acc.accountType === 'credit_card' ? `<i data-lucide="credit-card" class="w-3.5 h-3.5 opacity-85 shrink-0"></i>` : ''}
                  <span>${escapeHTML(acc.name)}</span>
                  ${acc.excludeFromBudget ? `<span class="text-[10px] opacity-80">[Fora Orç.]</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onclick="AppActions.triggerFinOfxImport()"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-extrabold cursor-pointer"
            >
              <i data-lucide="upload-cloud" class="w-3.5 h-3.5 text-teal-600"></i>
              Importar Extrato OFX
            </button>
            <button
              type="button"
              onclick="AppActions.openFinTransferModal(${selectedAcc ? `'${selectedAcc.id}'` : 'null'})"
              class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <i data-lucide="layers" class="w-3.5 h-3.5"></i>
              Transferência
            </button>
            <button
              type="button"
              onclick="AppActions.openFinTxModal(null, 'income')"
              class="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              Entrada
            </button>
            <button
              type="button"
              onclick="AppActions.openFinTxModal(null, 'expense')"
              class="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              Saída
            </button>
          </div>
        </div>

        ${selectedAcc ? `
          <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
            <div class="flex flex-wrap items-center gap-3">
              <strong class="text-sm font-extrabold text-slate-900 dark:text-white">${escapeHTML(selectedAcc.name)}</strong>
              <span class="text-slate-500">Saldo inicial: <strong>${formatBRL(selectedAcc.initialBalance)}</strong> em <strong>${formatDateBR(selectedAcc.initialBalanceDate)}</strong></span>
              ${selectedAcc.excludeFromBudget ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-extrabold text-[10px]">FORA DO ORÇAMENTO</span>` : ''}
            </div>
            <div class="text-sm font-extrabold">
              Saldo Atual: <span class="${selectedAcc.currentBalance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${formatBRL(selectedAcc.currentBalance)}</span>
            </div>
          </div>
        ` : ''}

        <!-- Filtros Detalhados -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <select onchange="AppActions.setUI('finTxMonthFilter', this.value)" class="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <option value="all" ${UI.finTxMonthFilter === 'all' ? 'selected' : ''}>Todas as Competências</option>
            ${ov.availableMonthsDesc.map((ym) => `<option value="${ym}" ${UI.finTxMonthFilter === ym ? 'selected' : ''}>Mês: ${formatYMShort(ym)}</option>`).join('')}
          </select>

          <select onchange="AppActions.setUI('finKindFilter', this.value)" class="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <option value="all" ${UI.finKindFilter === 'all' ? 'selected' : ''}>Todos os Tipos</option>
            <option value="income" ${UI.finKindFilter === 'income' ? 'selected' : ''}>Somente Entradas</option>
            <option value="expense" ${UI.finKindFilter === 'expense' ? 'selected' : ''}>Somente Saídas</option>
            <option value="transfer" ${UI.finKindFilter === 'transfer' ? 'selected' : ''}>Somente Transferências</option>
          </select>

          <select onchange="AppActions.setUI('finCategoryFilter', this.value)" class="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <option value="all" ${UI.finCategoryFilter === 'all' ? 'selected' : ''}>Todas as Categorias</option>
            <optgroup label="Receitas (Entradas)">
              ${ov.incomeCategories.map((c) => `<option value="${c.id}" ${UI.finCategoryFilter === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}
            </optgroup>
            <optgroup label="Despesas (Saídas)">
              ${ov.expenseCategories.map((c) => `<option value="${c.id}" ${UI.finCategoryFilter === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}
            </optgroup>
          </select>

          <select onchange="AppActions.setUI('finStatusFilter', this.value)" class="px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <option value="all" ${UI.finStatusFilter === 'all' ? 'selected' : ''}>Conciliação: Todos</option>
            <option value="paid" ${UI.finStatusFilter === 'paid' ? 'selected' : ''}>✓ Conciliados</option>
            <option value="pending" ${UI.finStatusFilter === 'pending' ? 'selected' : ''}>⏳ Não conciliados</option>
          </select>

          <input
            id="fin-search-input"
            type="text"
            value="${escapeHTML(UI.finSearch)}"
            oninput="AppActions.setSearchUI('finSearch', this.value)"
            placeholder="Buscar descrição, data, obs..."
            class="px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          />
        </div>

        <div class="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
          <span>
            Exibindo <strong>${filtered.length > (Number(UI.finTxRenderLimit) || DEFAULT_PAGE_LIMIT) ? `${Math.min(filtered.length, Number(UI.finTxRenderLimit) || DEFAULT_PAGE_LIMIT)} de ${filtered.length}` : filtered.length}</strong> lançamento(s)
            ${unreconciledInFilter > 0 ? `<span class="ml-1.5 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold text-[11px]">${unreconciledInFilter} não conciliado(s)</span>` : ''}
          </span>
          <div class="flex flex-wrap items-center gap-4">
            <span>Entradas no filtro: <strong class="text-emerald-600 dark:text-emerald-400">+${formatBRL(sumIn)}</strong></span>
            <span>Saídas no filtro: <strong class="text-rose-600 dark:text-rose-400">-${formatBRL(sumOut)}</strong></span>
          </div>
        </div>
      </div>

      ${filtered.length === 0 ? `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800 space-y-3">
          <p class="text-sm font-bold text-slate-600 dark:text-slate-300">Nenhum lançamento registrado para este filtro.</p>
          <div class="flex flex-wrap items-center justify-center gap-2">
            <button type="button" onclick="AppActions.openFinTxModal(null, 'income')" class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer">+ Lançar Entrada</button>
            <button type="button" onclick="AppActions.openFinTxModal(null, 'expense')" class="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer">+ Lançar Saída</button>
            <button type="button" onclick="AppActions.triggerFinOfxImport()" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-extrabold cursor-pointer">Importar Extrato OFX</button>
          </div>
        </div>
      ` : (() => {
        const finLimit = Math.max(DEFAULT_PAGE_LIMIT, Number(UI.finTxRenderLimit) || DEFAULT_PAGE_LIMIT);
        const renderedTxs = filtered.slice(0, finLimit);
        const hasMoreFinTxs = filtered.length > renderedTxs.length;
        const renderedIds = renderedTxs.map((x) => x.id);
        const selSet = new Set(Array.isArray(UI.finSelectedTxIds) ? UI.finSelectedTxIds : []);
        const selectedVisible = filtered.filter((x) => selSet.has(x.id));
        const selectedRenderedCount = renderedTxs.filter((x) => selSet.has(x.id)).length;
        const selCount = selectedVisible.length;
        const allVisibleChecked = renderedIds.length > 0 && selectedRenderedCount === renderedIds.length;
        const someVisibleChecked = selCount > 0 && !allVisibleChecked;
        const selTotalAmount = round2(selectedVisible.reduce((s, x) => s + x.amount, 0));
        const pairCheck = selCount === 2 ? evaluateTransferPairCandidate(selectedVisible) : null;

        return `
          <!-- BARRA DE SELEÇÃO MÚLTIPLA: AMARRAR TRANSFERÊNCIA (QUANDO 2 SELECIONADOS) & EXCLUSÃO EM MASSA -->
          ${selCount > 0 ? `
            <div class="${pairCheck && pairCheck.canPair ? 'bg-indigo-50/95 dark:bg-indigo-950/45 border-indigo-300 dark:border-indigo-800/80' : 'bg-rose-50/95 dark:bg-rose-950/45 border-rose-200 dark:border-rose-800/80'} border rounded-2xl px-4 py-3 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3 tabular-nums transition-colors">
              <div class="flex flex-wrap items-center gap-2.5 text-xs">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full ${pairCheck && pairCheck.canPair ? 'bg-indigo-600' : 'bg-rose-600'} text-white font-extrabold">
                  <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i>
                  ${selCount} selecionado(s)
                </span>
                ${pairCheck && pairCheck.canPair ? `
                  <span class="font-bold text-indigo-950 dark:text-indigo-100">
                    Par compatível: <strong>${escapeHTML(pairCheck.outTx.accountName)} → ${escapeHTML(pairCheck.inTx.accountName)} (${formatBRL(pairCheck.outTx.amount)})</strong>
                  </span>
                ` : `
                  <span class="font-bold text-rose-950 dark:text-rose-100">
                    Soma marcada: <strong>${formatBRL(selTotalAmount)}</strong>
                  </span>
                  ${pairCheck && !pairCheck.canPair ? `
                    <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-amber-300 dark:border-amber-800 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <i data-lucide="info" class="w-3.5 h-3.5 shrink-0"></i>
                      ${escapeHTML(pairCheck.reason)}
                    </span>
                  ` : `
                    <span class="text-[11px] text-rose-800/80 dark:text-rose-300/80">
                      (somente itens visíveis no filtro atual)
                    </span>
                  `}
                `}
              </div>

              <div class="flex flex-wrap items-center gap-2">
                ${selCount === 2 ? (
                  pairCheck && pairCheck.canPair ? `
                    <button
                      type="button"
                      onclick="AppActions.pairSelectedFinTxsAsTransfer()"
                      title="Amarrar estes 2 lançamentos como Transferência entre ${escapeHTML(pairCheck.outTx.accountName)} e ${escapeHTML(pairCheck.inTx.accountName)}"
                      class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                    >
                      <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i>
                      Fazer transferência
                    </button>
                  ` : `
                    <span title="${escapeHTML(pairCheck?.reason || 'Selecione 1 entrada e 1 saída de mesmo valor em contas diferentes')}" class="inline-flex">
                      <button
                        type="button"
                        disabled
                        class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-200/90 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-300 dark:border-slate-700 text-xs font-extrabold cursor-not-allowed"
                      >
                        <i data-lucide="arrow-left-right" class="w-3.5 h-3.5"></i>
                        Fazer transferência
                      </button>
                    </span>
                  `
                ) : ''}

                <button
                  type="button"
                  onclick="AppActions.clearFinTxSelection()"
                  class="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Limpar seleção
                </button>
                <button
                  type="button"
                  onclick="AppActions.confirmBulkDeleteFinTxs()"
                  class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                >
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                  Excluir selecionados (${selCount})
                </button>
              </div>
            </div>
          ` : ''}

          <!-- CONTROLE RÁPIDO MOBILE (< lg): MARCAR TODOS VISÍVEIS + CARÕES RESPONSIVOS -->
          <div class="lg:hidden space-y-3">
            <div class="bg-white dark:bg-slate-900 rounded-2xl px-4 py-3 border border-slate-200/80 dark:border-slate-800 shadow-sm flex items-center justify-between gap-2 text-xs tabular-nums">
              <label class="inline-flex items-center gap-2.5 font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-indeterminate="${someVisibleChecked ? 'true' : 'false'}"
                  ${allVisibleChecked ? 'checked' : ''}
                  onchange="AppActions.toggleSelectAllVisibleFinTxs()"
                  class="w-4 h-4 rounded accent-rose-600 cursor-pointer shrink-0"
                />
                <span>${allVisibleChecked ? 'Desmarcar todos' : `Marcar exibidos (${renderedTxs.length})`}</span>
              </label>
              ${selCount > 0 ? `
                <button
                  type="button"
                  onclick="AppActions.confirmBulkDeleteFinTxs()"
                  class="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                >
                  Excluir (${selCount})
                </button>
              ` : ''}
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 tabular-nums">
              ${renderedTxs.map((t) => {
                const isChecked = selSet.has(t.id);
                const isInc = t.kind === 'income';
                const isTr = t.kind === 'transfer';
                const amtCls = isInc
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isTr
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-rose-600 dark:text-rose-400';
                const prefix = isInc ? '+' : isTr ? '⇄ ' : '-';
                const subLbl = getTxSubTypeLabel(t.subType);
                const catTh = COLOR_THEMES[t.categoryColor] || COLOR_THEMES.slate;

                return `
                  <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border transition-all ${
                    isChecked
                      ? 'border-rose-400 dark:border-rose-700 bg-rose-50/30 dark:bg-rose-950/15 ring-1 ring-rose-500/30'
                      : 'border-slate-200/80 dark:border-slate-800'
                  } shadow-sm space-y-2.5 ${t.beforeFromInitDate ? 'opacity-75' : ''}">
                    <div class="flex items-start justify-between gap-2.5">
                      <label class="inline-flex items-start gap-2.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          ${isChecked ? 'checked' : ''}
                          onchange="AppActions.toggleFinTxSelection('${t.id}')"
                          class="w-4 h-4 mt-0.5 rounded accent-rose-600 cursor-pointer shrink-0"
                        />
                        <div class="min-w-0">
                          <span class="text-[11px] font-bold text-slate-400 block">${formatDateBR(t.date)} • ${isTr ? `${escapeHTML(t.accountName)} → ${escapeHTML(t.toAccountName)}` : escapeHTML(t.accountName)}</span>
                          <strong class="text-sm font-extrabold text-slate-900 dark:text-white break-words block mt-0.5">${escapeHTML(t.description)}</strong>
                        </div>
                      </label>
                      <strong class="text-sm font-extrabold ${amtCls} whitespace-nowrap shrink-0">${prefix}${formatBRL(t.amount)}</strong>
                    </div>

                    <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span class="inline-flex items-center px-2 py-0.5 rounded-md font-semibold border ${catTh.badge}">
                        ${escapeHTML(t.categoryName)}
                      </span>
                      ${subLbl ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">${escapeHTML(subLbl)}</span>` : ''}
                      ${t.source === 'ofx' ? `<span class="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300 text-[10px] font-extrabold">OFX</span>` : ''}
                      ${t.source === 'fixed_expense' ? `<span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[10px] font-extrabold">Fixo</span>` : ''}
                      ${t.accountExcluded ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[9px] font-extrabold">Fora Orç.</span>` : ''}
                    </div>

                    ${t.notes ? `<p class="text-[11px] text-slate-400 truncate">${escapeHTML(t.notes)}</p>` : ''}

                    <div class="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onclick="AppActions.toggleFinTxStatus('${t.id}')"
                        title="Clique para alternar entre Conciliado e Não conciliado"
                        class="px-2.5 py-1 rounded-full text-[11px] font-extrabold cursor-pointer ${
                          t.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800'
                        }"
                      >
                        ${t.status === 'paid' ? '✓ Conciliado' : '⏳ Não conciliado'}
                      </button>

                      <div class="inline-flex items-center gap-1.5">
                        ${t.isPairedTransfer ? `
                          <button
                            type="button"
                            onclick="AppActions.unlinkFinTxTransferPair('${t.id}')"
                            class="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-extrabold cursor-pointer"
                            title="Desvincular transferência (voltar a Entrada/Saída normal)"
                          >
                            <i data-lucide="unlink" class="w-3.5 h-3.5"></i>
                            <span>Desvincular</span>
                          </button>
                        ` : ''}
                        <button type="button" onclick="AppActions.openFinTxModal('${t.id}')" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer" title="Editar">
                          <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" onclick="AppActions.confirmDeleteFinTx('${t.id}')" class="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer" title="Excluir">
                          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- TABELA DESKTOP (lg+): CAIXA GERAL NO CABEÇALHO + CAIXA POR LINHA -->
          <div class="hidden lg:block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-xs tabular-nums">
                <thead>
                  <tr class="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                    <th class="py-3 pl-4 pr-2 w-10 text-center">
                      <input
                        id="fin-tx-select-all-desktop"
                        type="checkbox"
                        data-indeterminate="${someVisibleChecked ? 'true' : 'false'}"
                        ${allVisibleChecked ? 'checked' : ''}
                        title="${allVisibleChecked ? 'Desmarcar todos os lançamentos visíveis' : 'Selecionar todos os lançamentos visíveis no filtro atual'}"
                        onchange="AppActions.toggleSelectAllVisibleFinTxs()"
                        class="w-4 h-4 rounded accent-rose-600 cursor-pointer"
                      />
                    </th>
                    <th class="py-3 px-3">Data</th>
                    <th class="py-3 px-4">Descrição</th>
                    <th class="py-3 px-4">Conta</th>
                    <th class="py-3 px-4">Categoria</th>
                    <th class="py-3 px-4 text-center">Status</th>
                    <th class="py-3 px-4 text-right">Valor</th>
                    <th class="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  ${renderedTxs.map((t) => {
                    const isChecked = selSet.has(t.id);
                    const isInc = t.kind === 'income';
                    const isTr = t.kind === 'transfer';
                    const amtCls = isInc
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : isTr
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-rose-600 dark:text-rose-400';
                    const prefix = isInc ? '+' : isTr ? '⇄ ' : '-';
                    const subLbl = getTxSubTypeLabel(t.subType);
                    const catTh = COLOR_THEMES[t.categoryColor] || COLOR_THEMES.slate;

                    return `
                      <tr class="transition-colors ${
                        isChecked
                          ? 'bg-rose-50/55 dark:bg-rose-950/25'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      } ${t.beforeFromInitDate ? 'opacity-70' : ''}">
                        <td class="py-3 pl-4 pr-2 text-center">
                          <input
                            type="checkbox"
                            ${isChecked ? 'checked' : ''}
                            onchange="AppActions.toggleFinTxSelection('${t.id}')"
                            class="w-4 h-4 rounded accent-rose-600 cursor-pointer"
                          />
                        </td>
                        <td class="py-3 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">${formatDateBR(t.date)}</td>
                        <td class="py-3 px-4">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <strong class="text-slate-900 dark:text-white">${escapeHTML(t.description)}</strong>
                            ${subLbl ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">${escapeHTML(subLbl)}</span>` : ''}
                            ${t.source === 'ofx' ? `<span class="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300 text-[10px] font-extrabold">OFX</span>` : ''}
                            ${t.source === 'fixed_expense' ? `<span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[10px] font-extrabold">Fixo</span>` : ''}
                            ${t.beforeFromInitDate ? `<span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-bold" title="Data anterior ao saldo inicial estipulado (${formatDateBR(t.accountInitDate)}): mantido apenas para histórico sem alterar o saldo base">Ant. Saldo Inicial</span>` : ''}
                          </div>
                          ${t.notes ? `<span class="text-[11px] text-slate-400 block mt-0.5">${escapeHTML(t.notes)}</span>` : ''}
                        </td>
                        <td class="py-3 px-4 font-semibold text-slate-700 dark:text-slate-200">
                          ${isTr ? `${escapeHTML(t.accountName)} → ${escapeHTML(t.toAccountName)}` : escapeHTML(t.accountName)}
                          ${t.accountExcluded ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[9px] font-extrabold">Fora Orç.</span>` : ''}
                        </td>
                        <td class="py-3 px-4">
                          <span
                            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${catTh.badge}"
                            ${t.isPairedTransfer && t.pairedDate ? `title="Transferência vinculada com ${escapeHTML(t.pairedAccountName)} (${formatDateBR(t.pairedDate)})"` : ''}
                          >
                            ${escapeHTML(t.categoryName)}
                          </span>
                        </td>
                        <td class="py-3 px-4 text-center">
                          <button
                            type="button"
                            onclick="AppActions.toggleFinTxStatus('${t.id}')"
                            title="Clique para alternar entre Conciliado e Não conciliado"
                            class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${
                              t.status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800'
                            }"
                          >
                            ${t.status === 'paid' ? '✓ Conciliado' : '⏳ Não conciliado'}
                          </button>
                        </td>
                        <td class="py-3 px-4 text-right font-extrabold ${amtCls} whitespace-nowrap text-sm">${prefix}${formatBRL(t.amount)}</td>
                        <td class="py-3 px-4 text-right whitespace-nowrap">
                          <div class="inline-flex items-center gap-1">
                            ${t.isPairedTransfer ? `
                              <button
                                type="button"
                                onclick="AppActions.unlinkFinTxTransferPair('${t.id}')"
                                class="p-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 cursor-pointer"
                                title="Desvincular transferência"
                              >
                                <i data-lucide="unlink" class="w-3.5 h-3.5"></i>
                              </button>
                            ` : ''}
                            <button type="button" onclick="AppActions.openFinTxModal('${t.id}')" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer" title="Editar">
                              <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                            </button>
                            <button type="button" onclick="AppActions.confirmDeleteFinTx('${t.id}')" class="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer" title="Excluir">
                              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          ${hasMoreFinTxs ? `
            <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs tabular-nums">
              <span class="text-slate-500 dark:text-slate-400">
                Exibindo <strong>${renderedTxs.length}</strong> de <strong>${filtered.length}</strong> lançamentos filtrados (os totais acima consideram todos os ${filtered.length})
              </span>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onclick="AppActions.showMoreFinTxRows(100)"
                  class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-extrabold cursor-pointer"
                >
                  + Mostrar mais 100
                </button>
                <button
                  type="button"
                  onclick="AppActions.showMoreFinTxRows('all')"
                  class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold cursor-pointer"
                >
                  Mostrar todos (${filtered.length})
                </button>
              </div>
            </div>
          ` : ''}

        `;
      })()}
    </div>
  `;
}

// ============================================================================
// CONTROLE FINANCEIRO — ABA 3: CONTAS BANCÁRIAS (SALDO INICIAL DATADO + FORA ORÇ.)
// ============================================================================
export function renderFinanceAccountsTab() {
  const ov = computeFinanceOverview(UI.finSelectedMonth);

  return `
    <div class="space-y-6">
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Contas Bancárias & Carteiras (${ov.accounts.length})</h3>
          <p class="text-xs text-slate-500">
            Defina o <strong>saldo inicial na data estipulada</strong> por conta e marque <strong>Fora do orçamento</strong> nas contas que não devem entrar no resumo principal.
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="AppActions.openFinTransferModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer">
            <i data-lucide="layers" class="w-3.5 h-3.5"></i> Transferência entre Contas
          </button>
          <button type="button" onclick="AppActions.openFinAccountModal()" class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold cursor-pointer">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Nova Conta Bancária
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 tabular-nums">
        ${ov.accounts.map((acc) => {
          const th = COLOR_THEMES[acc.color] || COLOR_THEMES.teal;
          return `
            <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border ${
              acc.excludeFromBudget
                ? 'border-amber-300/90 dark:border-amber-800/80'
                : 'border-slate-200/80 dark:border-slate-800'
            } shadow-sm flex flex-col justify-between space-y-4">
              <div class="space-y-3.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-3 min-w-0">
                    <div class="w-11 h-11 rounded-2xl bg-gradient-to-br ${th.avatar} text-white flex items-center justify-center font-extrabold text-sm shrink-0">
                      ${escapeHTML(getInitials(acc.name))}
                    </div>
                    <div class="min-w-0">
                      <h4 class="text-base font-extrabold text-slate-900 dark:text-white truncate">${escapeHTML(acc.name)}</h4>
                      <span class="text-xs text-slate-500 block truncate">
                        ${escapeHTML(acc.institution ? `${acc.institution} • ` : '')}${escapeHTML(getAccountTypeLabel(acc.accountType))}
                      </span>
                    </div>
                  </div>

                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 border ${
                    acc.excludeFromBudget
                      ? 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                  }">
                    ${acc.excludeFromBudget ? 'Fora do orçamento' : 'No orçamento'}
                  </span>
                </div>

                <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700">
                  <span class="text-[11px] font-bold uppercase text-slate-400 block">
                    ${acc.accountType === 'credit_card' ? 'Saldo / Fatura Atual do Cartão' : 'Saldo Atual Calculado'}
                  </span>
                  <strong class="text-2xl font-extrabold ${acc.currentBalance >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'} mt-0.5 block">
                    ${formatBRL(acc.currentBalance)}
                  </strong>
                  <span class="text-[11px] text-slate-500 mt-1 block">
                    Saldo inicial: <strong>${formatBRL(acc.initialBalance)}</strong> em <strong>${formatDateBR(acc.initialBalanceDate)}</strong>
                  </span>
                  ${acc.unreconciledCount > 0 ? `
                    <span class="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                      ⏳ ${acc.unreconciledCount} lançamento(s) não conciliado(s)
                    </span>
                  ` : `
                    <span class="inline-flex items-center gap-1 mt-1.5 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold">
                      ✓ Extrato conciliado
                    </span>
                  `}
                </div>

                <div class="grid grid-cols-3 gap-2 text-xs">
                  <div class="p-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20">
                    <span class="text-[10px] text-slate-400 block">Entradas</span>
                    <strong class="text-emerald-600 dark:text-emerald-400">+${formatBRL(acc.inflows)}</strong>
                  </div>
                  <div class="p-2.5 rounded-lg bg-rose-50/50 dark:bg-rose-950/20">
                    <span class="text-[10px] text-slate-400 block">Saídas</span>
                    <strong class="text-rose-600 dark:text-rose-400">-${formatBRL(acc.outflows)}</strong>
                  </div>
                  <div class="p-2.5 rounded-lg bg-indigo-50/50 dark:bg-indigo-950/20">
                    <span class="text-[10px] text-slate-400 block">Transf. Líq.</span>
                    <strong class="text-indigo-600 dark:text-indigo-400">${formatBRL(acc.netTransfers || 0)}</strong>
                  </div>
                </div>

                ${acc.notes ? `<p class="text-xs text-slate-500 italic">“${escapeHTML(acc.notes)}”</p>` : ''}
              </div>

              <div class="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div class="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onclick="AppActions.openAccountTransactionsView('${acc.id}')"
                    class="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
                  >
                    Ver Extrato
                  </button>
                  <button
                    type="button"
                    onclick="AppActions.toggleFinAccountExcluded('${acc.id}')"
                    class="py-2 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-extrabold cursor-pointer"
                  >
                    ${acc.excludeFromBudget ? 'Incluir no Orç.' : 'Fora do Orç.'}
                  </button>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onclick="AppActions.openFinTxModal(null, 'adjustment' === 'x' ? 'income' : 'income', 'adjustment')"
                    class="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    + Lançar Ajuste / Movimento
                  </button>
                  <div class="flex items-center gap-1.5">
                    <button type="button" onclick="AppActions.openFinAccountModal('${acc.id}')" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer" title="Editar Conta e Saldo Inicial">
                      <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                    </button>
                    ${ov.accounts.length > 1 ? `
                      <button type="button" onclick="AppActions.confirmDeleteFinAccount('${acc.id}')" class="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer" title="Excluir Conta">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                      </button>
                    ` : ''}
                  </div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

// ============================================================================
// CONTROLE FINANCEIRO — ABA 4: ORÇAMENTO MENSAL & GASTOS FIXOS
// ============================================================================
export function renderFinanceBudgetTab() {
  const ov = computeFinanceOverview(UI.finBudgetMonth || UI.finSelectedMonth);
  const prevYM = addMonthsToYM(ov.budgetYM, -1);

  return `
    <div class="space-y-6">
      <!-- TOPO E SELETOR DE MÊS DO ORÇAMENTO -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Planejamento Mensal</span>
          <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">Orçamento, Receitas Fixas & Gastos Fixos — ${formatYMShort(ov.budgetYM)}</h3>
          <p class="text-xs text-slate-500">Cadastre suas receitas e despesas recorrentes para projetar o fechamento do mês e controlar tetos por categoria</p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-0.5">
            <button type="button" onclick="AppActions.shiftFinMonth('finBudgetMonth', -1)" class="px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 text-xs font-extrabold cursor-pointer">◀</button>
            <select
              onchange="AppActions.setUI('finBudgetMonth', this.value)"
              class="px-2.5 py-1.5 bg-transparent text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
            >
              ${ov.availableMonthsDesc.map((ym) => `<option value="${ym}" ${ov.budgetYM === ym ? 'selected' : ''}>${formatYMShort(ym)}</option>`).join('')}
            </select>
            <button type="button" onclick="AppActions.shiftFinMonth('finBudgetMonth', 1)" class="px-2.5 py-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-900 text-xs font-extrabold cursor-pointer">▶</button>
          </div>
          <button
            type="button"
            onclick="AppActions.copyPreviousMonthFixedExpenses()"
            class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
            title="Copiar receitas fixas, gastos fixos e limites definidos em ${formatYMShort(prevYM)}"
          >
            Copiar de ${formatYMShort(prevYM)}
          </button>
        </div>
      </div>

      <!-- RESUMO RÁPIDO DA BASE FIXA DO MÊS -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-emerald-200/80 dark:border-emerald-900/60 shadow-sm">
          <span class="text-[11px] font-extrabold uppercase text-emerald-700 dark:text-emerald-400 block">Receitas Fixas (${formatYMShort(ov.budgetYM)})</span>
          <strong class="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 block">+${formatBRL(ov.budgetTabFixedIncomeTotal)}</strong>
          <span class="text-[11px] text-slate-500 mt-0.5 block">${ov.budgetTabFixedIncomes.filter((f) => f.active !== false).length} receita(s) recorrente(s) ativa(s)</span>
        </div>
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-indigo-200/80 dark:border-indigo-900/60 shadow-sm">
          <span class="text-[11px] font-extrabold uppercase text-indigo-700 dark:text-indigo-400 block">Gastos Fixos (${formatYMShort(ov.budgetYM)})</span>
          <strong class="text-xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1 block">-${formatBRL(ov.budgetTabFixedTotal)}</strong>
          <span class="text-[11px] text-slate-500 mt-0.5 block">${ov.budgetTabFixedExpenses.filter((f) => f.active !== false).length} gasto(s) recorrente(s) ativo(s)</span>
        </div>
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <span class="text-[11px] font-extrabold uppercase text-slate-500 dark:text-slate-400 block">Saldo Base Fixo (Receitas - Gastos)</span>
          <strong class="text-xl font-extrabold ${(ov.budgetTabFixedIncomeTotal - ov.budgetTabFixedTotal) >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'} mt-1 block">
            ${(ov.budgetTabFixedIncomeTotal - ov.budgetTabFixedTotal) > 0 ? '+' : ''}${formatBRL(round2(ov.budgetTabFixedIncomeTotal - ov.budgetTabFixedTotal))}
          </strong>
          <span class="text-[11px] text-slate-500 mt-0.5 block">Margem livre antes dos gastos variáveis</span>
        </div>
      </div>

      <!-- SEÇÃO 0: RECEITAS FIXAS MENSAIS (SALÁRIO, PRÓ-LABORE, ALUGUÉIS, ETC.) -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Entradas Recorrentes</span>
            <h4 class="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              Receitas Fixas do Mês: <span class="text-emerald-600 dark:text-emerald-400">+${formatBRL(ov.budgetTabFixedIncomeTotal)}</span>
            </h4>
            <p class="text-xs text-slate-500">Cadastre salário, pró-labore, contratos mensais ou qualquer categoria de receita e lance no extrato com 1 clique ao receber.</p>
          </div>
          <button
            type="button"
            onclick="AppActions.openFinFixedModal(null, 'income')"
            class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs cursor-pointer shrink-0"
          >
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Nova Receita Fixa
          </button>
        </div>

        ${ov.budgetTabFixedIncomes.length === 0 ? `
          <div class="p-7 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <p class="text-xs font-bold text-slate-600 dark:text-slate-300">Nenhuma receita fixa cadastrada em ${formatYMShort(ov.budgetYM)}.</p>
            <p class="text-[11px] text-slate-500">Adicione suas entradas previstas (como Salário ou Pró-labore) para alimentar o dash de Previsão do Mês.</p>
          </div>
        ` : `
          <div data-preserve-scroll-x="fin-fixed-incomes-table" class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table class="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr class="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                  <th class="py-2.5 px-4">Descrição da Receita Fixa</th>
                  <th class="py-2.5 px-3">Categoria & Conta Padrão</th>
                  <th class="py-2.5 px-3 text-center">Dia Previsto</th>
                  <th class="py-2.5 px-3 text-center">Status no Mês</th>
                  <th class="py-2.5 px-3 text-right">Valor Mensal</th>
                  <th class="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                ${ov.budgetTabFixedIncomes.map((fi) => `
                  <tr class="${fi.active === false ? 'opacity-55' : ''}">
                    <td class="py-3 px-4 font-extrabold text-slate-900 dark:text-white">
                      ${escapeHTML(fi.name)}
                      ${fi.active === false ? `<span class="ml-1.5 px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold">Pausada</span>` : ''}
                    </td>
                    <td class="py-3 px-3 text-slate-600 dark:text-slate-300">${escapeHTML(fi.categoryName)} • ${escapeHTML(fi.accountName)}</td>
                    <td class="py-3 px-3 text-center font-bold">Dia ${String(fi.dueDay).padStart(2, '0')}</td>
                    <td class="py-3 px-3 text-center">
                      ${fi.isLaunched
                        ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-extrabold text-[10px]">✓ Já Lançada</span>`
                        : `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 font-bold text-[10px]">Prevista</span>`}
                    </td>
                    <td class="py-3 px-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400 text-sm">+${formatBRL(fi.amount)}</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onclick="AppActions.launchFinFixedAsTransaction('${fi.id}', 'income')"
                        class="px-2.5 py-1.5 rounded-lg ${fi.isLaunched ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300' : 'bg-emerald-600 hover:bg-emerald-500 text-white'} text-[11px] font-extrabold cursor-pointer mr-1"
                      >
                        ${fi.isLaunched ? 'Relançar' : 'Lançar Recebido'}
                      </button>
                      <button type="button" onclick="AppActions.openFinFixedModal('${fi.id}', 'income')" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer" title="Editar">
                        <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                      </button>
                      <button type="button" onclick="AppActions.confirmDeleteFinFixed('${fi.id}', 'income')" class="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer" title="Remover">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <!-- SEÇÃO 1: GASTOS FIXOS MENSAIS ("O QUE VOCÊ GASTA SEM FAZER NADA") -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Compromissos Recorrentes</span>
            <h4 class="text-base font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums">
              Gastos Fixos do Mês ("Sem Fazer Nada"): <span class="text-indigo-600 dark:text-indigo-400">${formatBRL(ov.budgetTabFixedTotal)}</span>
            </h4>
            <p class="text-xs text-slate-500">Cadastre aluguel, energia, água, condomínio, internet, assinaturas e lance no mês com 1 clique quando pagar.</p>
          </div>
          <button
            type="button"
            onclick="AppActions.openFinFixedModal(null, 'expense')"
            class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold shadow-xs cursor-pointer shrink-0"
          >
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Novo Gasto Fixo
          </button>
        </div>

        ${ov.budgetTabFixedExpenses.length === 0 ? `
          <div class="p-7 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <p class="text-xs font-bold text-slate-600 dark:text-slate-300">Nenhum gasto fixo cadastrado em ${formatYMShort(ov.budgetYM)}.</p>
            <p class="text-[11px] text-slate-500">Adicione seus gastos fixos para enxergar nos relatórios quanto do seu mês já nasce comprometido.</p>
          </div>
        ` : `
          <div data-preserve-scroll-x="fin-fixed-expenses-table" class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table class="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr class="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                  <th class="py-2.5 px-4">Descrição do Gasto Fixo</th>
                  <th class="py-2.5 px-3">Categoria & Conta Padrão</th>
                  <th class="py-2.5 px-3 text-center">Vencimento</th>
                  <th class="py-2.5 px-3 text-center">Status no Mês</th>
                  <th class="py-2.5 px-3 text-right">Valor Mensal</th>
                  <th class="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                ${ov.budgetTabFixedExpenses.map((fe) => `
                  <tr class="${fe.active === false ? 'opacity-55' : ''}">
                    <td class="py-3 px-4 font-extrabold text-slate-900 dark:text-white">
                      ${escapeHTML(fe.name)}
                      ${fe.active === false ? `<span class="ml-1.5 px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-bold">Pausado</span>` : ''}
                    </td>
                    <td class="py-3 px-3 text-slate-600 dark:text-slate-300">${escapeHTML(fe.categoryName)} • ${escapeHTML(fe.accountName)}</td>
                    <td class="py-3 px-3 text-center font-bold">Dia ${String(fe.dueDay).padStart(2, '0')}</td>
                    <td class="py-3 px-3 text-center">
                      ${fe.isLaunched
                        ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-extrabold text-[10px]">✓ Já Lançado</span>`
                        : `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 font-bold text-[10px]">Previsto</span>`}
                    </td>
                    <td class="py-3 px-3 text-right font-extrabold text-indigo-600 dark:text-indigo-400 text-sm">${formatBRL(fe.amount)}</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onclick="AppActions.launchFinFixedAsTransaction('${fe.id}')"
                        class="px-2.5 py-1.5 rounded-lg ${fe.isLaunched ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300' : 'bg-emerald-600 hover:bg-emerald-500 text-white'} text-[11px] font-extrabold cursor-pointer mr-1"
                      >
                        ${fe.isLaunched ? 'Relançar' : 'Lançar Pago'}
                      </button>
                      <button type="button" onclick="AppActions.openFinFixedModal('${fe.id}')" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer" title="Editar">
                        <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                      </button>
                      <button type="button" onclick="AppActions.confirmDeleteFinFixed('${fe.id}')" class="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer" title="Remover">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <!-- SEÇÃO 2: ORÇAMENTO MENSAL POR CATEGORIA DE DESPESA -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 tabular-nums">
          <div>
            <h4 class="text-base font-extrabold text-slate-900 dark:text-white">Limites de Gastos por Categoria (${formatYMShort(ov.budgetYM)})</h4>
            <p class="text-xs text-slate-500">Defina quanto planeja gastar em cada categoria de despesa e acompanhe a barra de consumo</p>
          </div>
          <div class="text-xs font-extrabold text-slate-700 dark:text-slate-200">
            Total Orçado: <span class="text-teal-600 dark:text-teal-400">${formatBRL(ov.totalBudgetTabLimit)}</span> • Consumido nas metas: <span>${formatBRL(ov.totalBudgetTabSpentOnLimited)}</span>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 tabular-nums">
          ${ov.budgetTabCategoryRows.map((row) => {
            const th = COLOR_THEMES[row.color] || COLOR_THEMES.teal;
            const barCls = row.overBudget ? 'bg-rose-500' : row.nearLimit ? 'bg-amber-500' : 'bg-teal-500';
            return `
              <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border ${row.overBudget ? 'border-rose-300 dark:border-rose-800' : 'border-slate-200/80 dark:border-slate-700'} space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <span class="inline-flex items-center gap-2 font-extrabold text-sm text-slate-900 dark:text-white">
                    <span class="w-2.5 h-2.5 rounded-full ${th.dot}"></span>
                    ${escapeHTML(row.categoryName)}
                  </span>
                  ${row.limit > 0 ? `
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      row.overBudget
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300'
                    }">
                      ${formatPct(row.pct, 0)} usado
                    </span>
                  ` : `<span class="text-[11px] text-slate-400">Sem teto</span>`}
                </div>

                <div class="flex items-baseline justify-between text-xs">
                  <span class="text-slate-500">Realizado: <strong class="text-slate-900 dark:text-white">${formatBRL(row.spent)}</strong></span>
                  ${row.limit > 0 ? `
                    <span class="${row.overBudget ? 'text-rose-600 font-extrabold' : 'text-emerald-600 dark:text-emerald-400 font-bold'}">
                      ${row.overBudget ? `Excedeu ${formatBRL(Math.abs(row.remaining))}` : `Restam ${formatBRL(row.remaining)}`}
                    </span>
                  ` : ''}
                </div>

                ${row.limit > 0 ? `
                  <div class="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div style="width:${Math.min(100, row.pct)}%" class="h-full ${barCls} rounded-full transition-all"></div>
                  </div>
                ` : ''}

                <div class="flex items-center gap-2 pt-1">
                  <input
                    id="flim-inp-${row.categoryId}"
                    type="number"
                    min="0"
                    step="10"
                    value="${row.limit > 0 ? row.limit : ''}"
                    placeholder="Definir limite R$ (ex: 1500)"
                    class="flex-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onclick="AppActions.saveFinCategoryBudgetLimit('${row.categoryId}', document.getElementById('flim-inp-${row.categoryId}')?.value)"
                    class="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// CONTROLE FINANCEIRO — ABA 5: CATEGORIAS (RECEITAS E DESPESAS SEPARADAS)
// ============================================================================
export function renderFinanceCategoriesTab() {
  const ov = computeFinanceOverview(UI.finSelectedMonth);

  const renderCatList = (list, kind) => {
    const isInc = kind === 'income';
    return `
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div class="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span class="text-[11px] font-extrabold uppercase tracking-wider ${isInc ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
              ${isInc ? 'Natureza: Entradas' : 'Natureza: Saídas'}
            </span>
            <h4 class="text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
              ${isInc ? `Categorias de Receitas (${list.length})` : `Categorias de Despesas (${list.length})`}
            </h4>
          </div>
          <button
            type="button"
            onclick="AppActions.openFinCategoryModal(null, '${kind}')"
            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${isInc ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'} text-white text-xs font-extrabold cursor-pointer"
          >
            <i data-lucide="plus" class="w-3.5 h-3.5"></i>
            ${isInc ? 'Nova de Receita' : 'Nova de Despesa'}
          </button>
        </div>

        ${list.length === 0 ? `
          <p class="text-xs text-slate-500 py-4 text-center">Nenhuma categoria cadastrada nesta natureza.</p>
        ` : `
          <div class="grid grid-cols-1 2xl:grid-cols-2 gap-2.5">
            ${list.map((c) => {
              const th = COLOR_THEMES[c.color] || COLOR_THEMES.teal;
              const count = ov.txCountByCat.get(c.id) || 0;
              return `
                <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-3 h-3 rounded-full ${th.dot} shrink-0"></span>
                    <div class="min-w-0">
                      <strong class="text-sm font-extrabold text-slate-900 dark:text-white block truncate">${escapeHTML(c.name)}</strong>
                      <span class="text-[11px] text-slate-500">${count} lançamento(s) vinculado(s)</span>
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" onclick="AppActions.openFinCategoryModal('${c.id}')" class="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer" title="Editar">
                      <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
                    </button>
                    <button type="button" onclick="AppActions.confirmDeleteFinCategory('${c.id}')" class="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer" title="Excluir">
                      <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
  };

  return `
    <div class="space-y-6">
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Gestão de Categorias Financeiras</h3>
        <p class="text-xs text-slate-500 mt-0.5">
          Categorias de <strong>Receitas</strong> e de <strong>Despesas</strong> são separadas automaticamente nos formulários de lançamento, gráficos de pizza e metas de orçamento.
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        ${renderCatList(ov.incomeCategories, 'income')}
        ${renderCatList(ov.expenseCategories, 'expense')}
      </div>
    </div>
  `;
}

// ============================================================================
// CONTROLE FINANCEIRO — ABA 6: RELATÓRIOS FINANCEIROS COMPLETOS (CSV + PDF A4)
// ============================================================================
export function renderFinanceReportsTab() {
  const rep = buildFinanceReportPayload();

  return `
    <div class="space-y-6">
      <!-- BARRA DE FILTROS E EXPORTAÇÃO DOS RELATÓRIOS FINANCEIROS -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">Análise Gerencial & Patrimonial</span>
            <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">Relatórios Financeiros Completos — ${escapeHTML(rep.periodLabel)}</h3>
            <p class="text-xs text-slate-500">Balanço de resultados, Gastos Fixos vs. Variáveis, posição por conta bancária, categorias e evolução mensal</p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onclick="AppActions.exportFinanceReportCSV()"
              class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs cursor-pointer"
            >
              <i data-lucide="file-spreadsheet" class="w-4 h-4"></i>
              Exportar CSV
            </button>
            <button
              type="button"
              onclick="AppActions.printFinanceReportPDF()"
              class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
            >
              <i data-lucide="printer" class="w-4 h-4"></i>
              Baixar PDF Vetorial (A4)
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">1. Tipo de Período</label>
            <select onchange="AppActions.setUI('finReportPeriodMode', this.value)" class="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="month" ${rep.mode === 'month' ? 'selected' : ''}>Mensal (Competência)</option>
              <option value="year" ${rep.mode === 'year' ? 'selected' : ''}>Anual Consolidado</option>
              <option value="all" ${rep.mode === 'all' ? 'selected' : ''}>Todo o Histórico</option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">2. Período Selecionado</label>
            ${rep.mode === 'month' ? `
              <select onchange="AppActions.setUI('finReportMonth', this.value)" class="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                ${rep.ov.availableMonthsDesc.map((m) => `<option value="${m}" ${rep.repYM === m ? 'selected' : ''}>${formatYMShort(m)}</option>`).join('')}
              </select>
            ` : rep.mode === 'year' ? `
              <select onchange="AppActions.setUI('finReportYear', this.value)" class="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                ${rep.ov.availableYearsDesc.map((y) => `<option value="${y}" ${rep.repYear === y ? 'selected' : ''}>Ano ${y}</option>`).join('')}
              </select>
            ` : `
              <div class="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800/60 text-slate-500 border border-slate-200 dark:border-slate-700">Todos os meses registrados</div>
            `}
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">3. Escopo de Contas</label>
            <select onchange="AppActions.setUI('finReportAccountScope', this.value)" class="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="budget_only" ${rep.accScope === 'budget_only' ? 'selected' : ''}>Somente Contas no Orçamento</option>
              <option value="all_accounts" ${rep.accScope === 'all_accounts' ? 'selected' : ''}>Todas as Contas (Inclui Fora do Orçamento)</option>
              ${rep.ov.accounts.map((a) => `<option value="${a.id}" ${rep.accScope === a.id ? 'selected' : ''}>Apenas: ${escapeHTML(a.name)}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <!-- 1. BALANÇO GERAL DO PERÍODO -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <span class="text-xs font-bold uppercase text-slate-400 block">Entradas do Período</span>
          <strong class="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 block">+${formatBRL(rep.totalIncome)}</strong>
          <span class="text-[11px] text-slate-500 mt-1 block">${rep.incomeCategoriesRows.reduce((s, x) => s + x.count, 0)} lançamento(s) de receita</span>
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <span class="text-xs font-bold uppercase text-slate-400 block">Saídas do Período</span>
          <strong class="text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 block">-${formatBRL(rep.totalExpense)}</strong>
          <span class="text-[11px] text-slate-500 mt-1 block">${rep.expenseCategoriesRows.reduce((s, x) => s + x.count, 0)} lançamento(s) de despesa</span>
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <span class="text-xs font-bold uppercase text-slate-400 block">Resultado Líquido</span>
          <strong class="text-2xl font-extrabold ${rep.netResult >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'} mt-1 block">
            ${rep.netResult > 0 ? '+' : ''}${formatBRL(rep.netResult)}
          </strong>
          <span class="text-[11px] text-slate-500 mt-1 block">Margem líquida: ${formatPct(rep.savingsPct, 1)}</span>
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-indigo-200/80 dark:border-indigo-900/70 shadow-sm">
          <span class="text-xs font-bold uppercase text-indigo-600 dark:text-indigo-400 block">Base de Gastos Fixos</span>
          <strong class="text-2xl font-extrabold text-indigo-700 dark:text-indigo-300 mt-1 block">${formatBRL(rep.totalFixedCommitted)}</strong>
          <span class="text-[11px] text-slate-500 mt-1 block">Custo "sem fazer nada" (${rep.fixedItems.length} itens)</span>
        </div>
      </div>

      <!-- 2. RAIO-X: GASTOS FIXOS ("SEM FAZER NADA") VS. GASTOS VARIÁVEIS -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 tabular-nums">
        <div>
          <h4 class="text-base font-extrabold text-slate-900 dark:text-white">Raio-X de Comprometimento: Gastos Fixos vs. Variáveis</h4>
          <p class="text-xs text-slate-500">Entenda quanto do seu orçamento já está comprometido com despesas fixas recorrentes e quanto foi consumido em gastos variáveis</p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div class="p-4 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/70">
            <span class="font-extrabold uppercase text-indigo-700 dark:text-indigo-300 block">1. Custo Fixo ("Sem Fazer Nada")</span>
            <strong class="text-lg font-extrabold text-indigo-800 dark:text-indigo-200 mt-1 block">${formatBRL(rep.totalFixedCommitted)}</strong>
            <span class="text-slate-600 dark:text-slate-400 mt-0.5 block">
              ${rep.totalIncome > 0 ? `Consome ${formatPct(rep.fixedShareOfIncomePct, 1)} das entradas do período` : 'Cadastre receitas para ver o % sobre a renda'}
            </span>
          </div>

          <div class="p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/70">
            <span class="font-extrabold uppercase text-amber-800 dark:text-amber-300 block">2. Gastos Variáveis / Dia a Dia</span>
            <strong class="text-lg font-extrabold text-amber-800 dark:text-amber-200 mt-1 block">${formatBRL(rep.estimatedVariableOverCommitted)}</strong>
            <span class="text-slate-600 dark:text-slate-400 mt-0.5 block">
              Despesas realizadas além da base fixa cadastrada (lançados via fixos: ${formatBRL(rep.launchedFixedPaid)})
            </span>
          </div>

          <div class="p-4 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/70">
            <span class="font-extrabold uppercase text-emerald-800 dark:text-emerald-300 block">3. Margem Após Gastos Fixos</span>
            <strong class="text-lg font-extrabold ${rep.freeIncomeAfterFixed >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600'} mt-1 block">
              ${formatBRL(rep.freeIncomeAfterFixed)}
            </strong>
            <span class="text-slate-600 dark:text-slate-400 mt-0.5 block">
              Receitas menos a base fixa comprometida no período
            </span>
          </div>
        </div>
      </div>

      <!-- 3. EXTRATO / POSIÇÃO POR CONTA BANCÁRIA -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3 tabular-nums">
        <h4 class="text-base font-extrabold text-slate-900 dark:text-white">Posição & Movimentação por Conta Bancária</h4>
        <div class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                <th class="py-2.5 px-4">Conta</th>
                <th class="py-2.5 px-3">Data Base Saldo Inicial</th>
                <th class="py-2.5 px-3 text-right">Saldo Abertura</th>
                <th class="py-2.5 px-3 text-right">Entradas</th>
                <th class="py-2.5 px-3 text-right">Saídas</th>
                <th class="py-2.5 px-3 text-right">Transf. Líquidas</th>
                <th class="py-2.5 px-4 text-right">Saldo Final</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              ${rep.accountPositionRows.map((a) => `
                <tr>
                  <td class="py-3 px-4 font-extrabold text-slate-900 dark:text-white">
                    ${escapeHTML(a.name)}
                    ${a.excludeFromBudget ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px]">Fora Orç.</span>` : ''}
                  </td>
                  <td class="py-3 px-3 text-slate-500">${formatDateBR(a.initialBalanceDate)} (${formatBRL(a.initialBalance)})</td>
                  <td class="py-3 px-3 text-right font-semibold">${formatBRL(a.openingBalance)}</td>
                  <td class="py-3 px-3 text-right font-bold text-emerald-600 dark:text-emerald-400">+${formatBRL(a.inflows)}</td>
                  <td class="py-3 px-3 text-right font-bold text-rose-600 dark:text-rose-400">-${formatBRL(a.outflows)}</td>
                  <td class="py-3 px-3 text-right font-semibold text-indigo-600 dark:text-indigo-400">${formatBRL(a.netTransfers)}</td>
                  <td class="py-3 px-4 text-right font-extrabold ${a.closingBalance >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600'}">${formatBRL(a.closingBalance)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- 4. DEMONSTRATIVO POR CATEGORIA (RECEITAS E DESPESAS) -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 tabular-nums">
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
          <h4 class="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Receitas por Categoria</h4>
          ${rep.incomeCategoriesRows.length === 0 ? `<p class="text-xs text-slate-500">Sem receitas realizadas no período.</p>` : `
            <div class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="bg-emerald-50/60 dark:bg-emerald-950/30 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-300">
                    <th class="py-2 px-3">Categoria</th>
                    <th class="py-2 px-2 text-center">Qtd.</th>
                    <th class="py-2 px-2 text-right">%</th>
                    <th class="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  ${rep.incomeCategoriesRows.map((r) => `
                    <tr>
                      <td class="py-2.5 px-3 font-bold">${escapeHTML(r.name)}</td>
                      <td class="py-2.5 px-2 text-center text-slate-500">${r.count}</td>
                      <td class="py-2.5 px-2 text-right text-slate-500">${formatPct(r.pctOfTotal, 1)}</td>
                      <td class="py-2.5 px-3 text-right font-extrabold text-emerald-600 dark:text-emerald-400">${formatBRL(r.total)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
          <h4 class="text-sm font-extrabold text-rose-700 dark:text-rose-400 uppercase tracking-wider">Despesas por Categoria vs. Orçamento</h4>
          ${rep.expenseCategoriesRows.length === 0 ? `<p class="text-xs text-slate-500">Sem despesas realizadas no período.</p>` : `
            <div class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="bg-rose-50/60 dark:bg-rose-950/30 border-b border-slate-200 dark:border-slate-800 font-bold text-slate-600 dark:text-slate-300">
                    <th class="py-2 px-3">Categoria</th>
                    <th class="py-2 px-2 text-right">%</th>
                    <th class="py-2 px-2 text-right">Orçado</th>
                    <th class="py-2 px-3 text-right">Realizado</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  ${rep.expenseCategoriesRows.map((r) => `
                    <tr>
                      <td class="py-2.5 px-3 font-bold">${escapeHTML(r.name)}</td>
                      <td class="py-2.5 px-2 text-right text-slate-500">${formatPct(r.pctOfTotal, 1)}</td>
                      <td class="py-2.5 px-2 text-right text-slate-500">${r.budgetLimit > 0 ? formatBRL(r.budgetLimit) : '—'}</td>
                      <td class="py-2.5 px-3 text-right font-extrabold ${r.budgetLimit > 0 && r.total > r.budgetLimit ? 'text-rose-600 underline' : 'text-rose-600 dark:text-rose-400'}">${formatBRL(r.total)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>

      <!-- 5. HISTÓRICO DE EVOLUÇÃO MENSAL -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3 tabular-nums">
        <h4 class="text-base font-extrabold text-slate-900 dark:text-white">Histórico de Evolução Mensal (Fluxo & Patrimônio no Orçamento)</h4>
        <div class="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                <th class="py-2.5 px-4">Competência</th>
                <th class="py-2.5 px-3 text-right">Entradas</th>
                <th class="py-2.5 px-3 text-right">Saídas</th>
                <th class="py-2.5 px-3 text-right">Fechamento do Mês</th>
                <th class="py-2.5 px-4 text-right">Patrimônio Acumulado</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
              ${rep.monthlyHistoryRows.map((m) => `
                <tr>
                  <td class="py-2.5 px-4 font-extrabold text-slate-900 dark:text-white">${formatYMShort(m.ym)}</td>
                  <td class="py-2.5 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">+${formatBRL(m.income)}</td>
                  <td class="py-2.5 px-3 text-right font-semibold text-rose-600 dark:text-rose-400">-${formatBRL(m.expense)}</td>
                  <td class="py-2.5 px-3 text-right font-extrabold ${m.net >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
                    ${m.net > 0 ? '+' : ''}${formatBRL(m.net)}
                  </td>
                  <td class="py-2.5 px-4 text-right font-extrabold text-slate-900 dark:text-white">${formatBRL(m.netWorth)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
