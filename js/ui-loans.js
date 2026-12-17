// ============================================================================
// AgiControl v1.1.1 — Interface do Módulo Empréstimos (Clientes & Meus Bancos)
// ============================================================================
import { COLOR_THEMES, DEFAULT_PAGE_LIMIT } from './config.js?v=1.1.1';
import {
  escapeHTML,
  formatBRL,
  formatPct,
  formatDateBR,
  formatYMShort,
  formatYMCompact,
  formatDateTimeBR,
  getInitials
} from './utils.js?v=1.1.1';
import { UI, session, getActiveContextEntityId } from './state.js?v=1.1.1';
import { computeSimulator } from './engine-loans.js?v=1.1.1';
import {
  buildClientReportData,
  renderStatementDocumentHTML,
  generateWhatsAppReportText
} from './pdf-reports.js?v=1.1.1';
import { renderStatusBadge } from './ui-shared.js?v=1.1.1';

export function renderDashboardTab(portfolio) {
  const isPay = portfolio.isPay;
  const activeCtx = getActiveContextEntityId();
  const nextGrp = portfolio.nextReceivableGroup;
  const chartRows = portfolio.monthlyChart;
  const maxChartVal = Math.max(...chartRows.map((c) => c.total), 200);
  const maxAxis = Math.ceil(maxChartVal / 200) * 200;
  const inspectedMonth =
    chartRows.find((c) => c.ym === UI.hoveredChartYm) ||
    (nextGrp ? chartRows.find((c) => c.ym === nextGrp.ym) : null) ||
    chartRows[chartRows.length - 1];

  const visiblePeopleCards = activeCtx === 'all'
    ? portfolio.peopleSummaries
    : portfolio.peopleSummaries.filter((p) => p.id === activeCtx);

  const heroBg = isPay
    ? 'from-slate-900 via-indigo-950 to-slate-900 border-indigo-800/60'
    : 'from-slate-900 via-slate-800 to-teal-950 border-slate-700/70';

  return `
    <div class="space-y-6">
      <!-- BANNER HERO: PRÓXIMA COBRANÇA OU PRÓXIMO VENCIMENTO BANCÁRIO -->
      ${nextGrp ? `
        <div class="rounded-2xl bg-gradient-to-br ${heroBg} text-white p-5 sm:p-6 shadow-lg border">
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div class="space-y-2">
              <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-extrabold uppercase tracking-wider ${
                nextGrp.status === 'overdue'
                  ? 'text-rose-300'
                  : isPay
                  ? 'text-indigo-200'
                  : 'text-teal-200'
              }">
                <i data-lucide="${isPay ? 'landmark' : 'calendar-clock'}" class="w-3.5 h-3.5"></i>
                ${
                  nextGrp.status === 'overdue'
                    ? (isPay ? 'Parcela Bancária Vencida — Atenção!' : 'Parcela em Atraso — Prioridade de Cobrança')
                    : nextGrp.status === 'today'
                    ? (isPay ? 'Débito / Parcela Vence Hoje!' : 'Vence Hoje!')
                    : (isPay ? 'Próximo Compromisso a Pagar' : 'Próximo Recebimento na Agenda')
                }
              </div>
              <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span class="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums">${formatBRL(nextGrp.total)}</span>
                <span class="text-sm sm:text-base text-slate-300">
                  ${isPay ? 'para' : 'de'} <strong class="text-white">${escapeHTML(nextGrp.personName)}</strong> em <strong class="${isPay ? 'text-indigo-300' : 'text-teal-300'}">${formatDateBR(nextGrp.dueDate)}</strong>
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-2 pt-1">
                ${nextGrp.items.map((it) => `
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/10 text-xs font-semibold text-slate-100 tabular-nums">
                    ${escapeHTML(it.loanName)}: <strong>${formatBRL(it.amount)}</strong> (Parc. ${it.label})
                  </span>
                `).join('')}
                ${isPay ? `
                  <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-[11px] font-bold text-indigo-200 tabular-nums">
                    Amort.: ${formatBRL(nextGrp.amortizationTotal)} • Juros: ${formatBRL(nextGrp.interestTotal)}
                  </span>
                ` : ''}
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <button type="button" onclick="AppActions.openNextGroupPaymentModal()" class="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm shadow-md shadow-emerald-500/20 cursor-pointer">
                <i data-lucide="check-circle-2" class="w-4 h-4"></i>
                ${isPay ? 'Registrar Pagamento' : 'Dar Baixa Rápida'}
              </button>
              <button type="button" onclick="AppActions.openPersonReport('${nextGrp.personId}')" class="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs border border-white/15 cursor-pointer">
                <i data-lucide="${isPay ? 'file-bar-chart-2' : 'send'}" class="w-3.5 h-3.5"></i>
                ${isPay ? `Resumo ${escapeHTML(nextGrp.personName)}` : `Extrato p/ ${escapeHTML(nextGrp.personName)}`}
              </button>
            </div>
          </div>
        </div>
      ` : ''}

      <!-- 4 KPIS DINÂMICOS (COM AMORTIZAÇÃO VS JUROS NO MODO MEUS BANCOS) -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">${isPay ? 'Total Contratado (Bancos)' : 'Total Contratado'}</span>
            <div class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center">
              <i data-lucide="${isPay ? 'landmark' : 'briefcase'}" class="w-4 h-4"></i>
            </div>
          </div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">${formatBRL(portfolio.totalContracted)}</div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            ${isPay ? 'Tomado' : 'Principal'}: <strong>${formatBRL(portfolio.totalPrincipal)}</strong> • Juros: <strong class="${isPay ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'}">+${formatBRL(portfolio.totalProfit)}</strong>
          </p>
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">${isPay ? 'Total Já Pago' : 'Total Já Recebido'}</span>
            <span class="text-xs font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 tabular-nums">${formatPct(portfolio.progressPct)}</span>
          </div>
          <div class="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">${formatBRL(portfolio.totalReceived)}</div>
          <div class="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 mt-2 overflow-hidden">
            <div class="h-full bg-emerald-500 rounded-full transition-all duration-500" style="width:${Math.min(100, portfolio.progressPct)}%"></div>
          </div>
          ${isPay ? `
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              Amortizado: <strong class="text-emerald-600 dark:text-emerald-400">${formatBRL(portfolio.totalPaidAmortization)}</strong> • Juros: <strong class="text-amber-600 dark:text-amber-400">${formatBRL(portfolio.totalPaidInterest)}</strong>
            </p>
            ${portfolio.totalDiscountSaved > 0 ? `<p class="text-[10px] font-extrabold text-teal-600 dark:text-teal-400 mt-0.5 tabular-nums">✨ Economia c/ descontos: ${formatBRL(portfolio.totalDiscountSaved)}</p>` : ''}
          ` : `
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">${portfolio.paidInstCount} de ${portfolio.totalInstCount} parcelas quitadas</p>
          `}
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">${isPay ? 'Saldo a Pagar (Parcelas)' : 'Saldo a Receber'}</span>
            <div class="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <i data-lucide="${isPay ? 'wallet' : 'trending-up'}" class="w-4 h-4"></i>
            </div>
          </div>
          <div class="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">${formatBRL(portfolio.totalRemaining)}</div>
          ${isPay ? `
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              Principal p/ Quitação: <strong class="text-indigo-600 dark:text-indigo-400">${formatBRL(portfolio.totalRemainingPrincipal)}</strong> (${portfolio.totalInstCount - portfolio.paidInstCount} parc.)
            </p>
          ` : `
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
              ${portfolio.totalInstCount - portfolio.paidInstCount} parcelas em aberto na carteira
            </p>
          `}
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div class="flex items-center justify-between mb-2">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">${isPay ? 'Situação dos Pagamentos' : 'Inadimplência / Atrasos'}</span>
            <div class="w-8 h-8 rounded-xl ${portfolio.overdueCount > 0 ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'} flex items-center justify-center">
              <i data-lucide="${portfolio.overdueCount > 0 ? 'alert-octagon' : 'shield-check'}" class="w-4 h-4"></i>
            </div>
          </div>
          ${portfolio.overdueCount > 0 ? `
            <div class="text-2xl font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">${portfolio.overdueCount} ${portfolio.overdueCount === 1 ? 'parcela' : 'parcelas'}</div>
            <p class="text-xs font-semibold text-rose-600/90 dark:text-rose-400 mt-1.5 tabular-nums">${formatBRL(portfolio.overdueAmount)} vencido(s)</p>
          ` : `
            <div class="text-2xl font-extrabold text-slate-900 dark:text-white">Zero atrasos</div>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5">${isPay ? 'Todos os bancos em dia' : 'Todos os clientes em dia'} (${formatDateBR(UI.todayISO)})</p>
          `}
        </div>
      </div>

      <!-- LISTA DE CLIENTES OU BANCOS/CREDORES -->
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <i data-lucide="${isPay ? 'landmark' : 'users'}" class="w-4 h-4 ${isPay ? 'text-indigo-600 dark:text-indigo-400' : 'text-teal-600 dark:text-teal-400'}"></i>
              ${isPay ? `Meus Bancos & Credores (${visiblePeopleCards.length})` : `Carteira de Clientes (${visiblePeopleCards.length})`}
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400">
              ${isPay
                ? 'Controle seus empréstimos tomados por instituição, acompanhe amortização do saldo e juros pagos'
                : 'Acompanhe cada pessoa individualmente ou gere o extrato atualizado para enviar no WhatsApp'}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="AppActions.openCreatePersonModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold cursor-pointer">
              <i data-lucide="${isPay ? 'landmark' : 'user-plus'}" class="w-3.5 h-3.5"></i> ${isPay ? '+ Novo Banco' : '+ Nova Pessoa'}
            </button>
            <button type="button" onclick="AppActions.openCreateLoanModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${isPay ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-teal-600 hover:bg-teal-500'} text-white text-xs font-extrabold cursor-pointer">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> ${isPay ? '+ Nova Dívida' : '+ Novo Empréstimo'}
            </button>
          </div>
        </div>

        ${visiblePeopleCards.length === 0 ? `
          <div class="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
            <div class="w-11 h-11 mx-auto rounded-2xl ${isPay ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400' : 'bg-teal-50 dark:bg-teal-950/70 text-teal-600 dark:text-teal-400'} flex items-center justify-center">
              <i data-lucide="${isPay ? 'landmark' : 'users'}" class="w-5 h-5"></i>
            </div>
            <div>
              <p class="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                ${isPay ? 'Nenhum banco ou empréstimo tomado cadastrado ainda' : 'Nenhum cliente cadastrado ainda'}
              </p>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ${isPay
                  ? 'Cadastre um banco (ex.: Nubank, Itaú, Caixa) e registre seu primeiro contrato para acompanhar parcelas, juros e amortização.'
                  : 'Adicione sua primeira pessoa ou empréstimo para iniciar o acompanhamento da carteira.'}
              </p>
            </div>
            <div class="flex items-center justify-center gap-2 pt-1">
              <button type="button" onclick="AppActions.openCreatePersonModal()" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                ${isPay ? '+ Cadastrar Banco' : '+ Cadastrar Pessoa'}
              </button>
              <button type="button" onclick="AppActions.openCreateLoanModal()" class="px-4 py-2 rounded-xl ${isPay ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-teal-600 hover:bg-teal-500'} text-white text-xs font-extrabold cursor-pointer">
                ${isPay ? '+ Cadastrar Dívida' : '+ Novo Empréstimo'}
              </button>
            </div>
          </div>
        ` : `
          <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            ${visiblePeopleCards.map((p) => {
              const th = COLOR_THEMES[p.color] || (isPay ? COLOR_THEMES.indigo : COLOR_THEMES.teal);
              return `
                <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between hover:border-teal-400 dark:hover:border-teal-700 transition-all">
                  <div>
                    <div class="flex items-start justify-between gap-3 mb-4">
                      <div class="flex items-center gap-3">
                        <div class="w-11 h-11 rounded-2xl bg-gradient-to-br ${th.avatar} text-white flex items-center justify-center font-extrabold text-sm shadow-sm shrink-0">
                          ${escapeHTML(getInitials(p.name))}
                        </div>
                        <div>
                          <h4 class="text-base font-extrabold text-slate-900 dark:text-white leading-tight">${escapeHTML(p.name)}</h4>
                          <span class="text-xs text-slate-500 dark:text-slate-400">
                            ${p.loansCount} ${p.loansCount === 1 ? 'contrato' : 'contratos'} (${p.activeLoansCount} em aberto)
                          </span>
                        </div>
                      </div>
                      ${p.overdueCount > 0
                        ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950 dark:text-rose-300">${p.overdueCount} atraso</span>`
                        : p.totalRemaining === 0 && p.totalContracted > 0
                        ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300">Quitado</span>`
                        : `<span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold ${isPay ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-300' : 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950 dark:text-teal-300'} border">Ativo</span>`}
                    </div>

                    <div class="mb-4">
                      <div class="flex items-center justify-between text-xs mb-1 tabular-nums">
                        <span class="text-slate-500 dark:text-slate-400 font-medium">Progresso Quitado</span>
                        <span class="font-extrabold text-slate-900 dark:text-white">${formatPct(p.pct)}</span>
                      </div>
                      <div class="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div class="h-full bg-emerald-500 rounded-full transition-all duration-500" style="width:${Math.min(100, p.pct)}%"></div>
                      </div>
                    </div>

                    <div class="grid grid-cols-3 gap-2 py-3 border-y border-slate-100 dark:border-slate-800 text-xs tabular-nums mb-2.5">
                      <div>
                        <span class="text-slate-400 block text-[11px]">${isPay ? 'Total Dívida' : 'Contratado'}</span>
                        <strong class="text-slate-800 dark:text-slate-200">${formatBRL(p.totalContracted)}</strong>
                      </div>
                      <div>
                        <span class="text-slate-400 block text-[11px]">Já Pago</span>
                        <strong class="text-emerald-600 dark:text-emerald-400">${formatBRL(p.totalPaid)}</strong>
                      </div>
                      <div>
                        <span class="text-slate-400 block text-[11px]">${isPay ? 'Falta Pagar' : 'Saldo Devedor'}</span>
                        <strong class="text-amber-600 dark:text-amber-400">${formatBRL(p.totalRemaining)}</strong>
                      </div>
                    </div>

                    ${isPay ? `
                      <div class="flex flex-wrap items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-2.5 tabular-nums">
                        <span>Amort.: <strong class="text-emerald-600 dark:text-emerald-400">${formatBRL(p.totalPaidAmortization)}</strong></span>
                        <span>Juros Pagos: <strong class="text-amber-600 dark:text-amber-400">${formatBRL(p.totalPaidInterest)}</strong></span>
                      </div>
                    ` : ''}

                    <div class="text-xs text-slate-600 dark:text-slate-300 mb-4 flex items-center justify-between tabular-nums">
                      ${p.nextDueGroup ? `
                        <span class="text-slate-500">Próximo venc.: <strong>${formatDateBR(p.nextDueGroup.dueDate)}</strong></span>
                        <strong class="text-slate-900 dark:text-white">${formatBRL(p.nextDueGroup.total)}</strong>
                      ` : `
                        <span class="text-slate-400">Sem parcelas pendentes</span>
                        <span>—</span>
                      `}
                    </div>
                  </div>

                  <div class="grid grid-cols-3 gap-1.5 pt-1">
                    <button type="button" onclick="AppActions.openPersonQuickView('${p.id}')" class="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold text-center cursor-pointer">
                      Ver Parcelas
                    </button>
                    <button type="button" onclick="AppActions.openCreateLoanModal('${p.id}')" class="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 ${isPay ? 'text-indigo-700 dark:text-indigo-300' : 'text-teal-700 dark:text-teal-300'} text-[11px] font-bold text-center cursor-pointer">
                      ${isPay ? '+ Dívida' : '+ Empréstimo'}
                    </button>
                    <button type="button" onclick="AppActions.openPersonReport('${p.id}')" class="px-2.5 py-2 rounded-xl ${isPay ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-teal-600 hover:bg-teal-500'} text-white text-[11px] font-extrabold text-center cursor-pointer flex items-center justify-center gap-1">
                      <i data-lucide="file-text" class="w-3 h-3"></i> Relatório
                    </button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <!-- GRÁFICO DE EVOLUÇÃO MENSAL + PROJEÇÃO ANUAL -->
      ${chartRows.length > 0 ? `
        <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div class="xl:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h3 class="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <i data-lucide="bar-chart-3" class="w-4 h-4 ${isPay ? 'text-indigo-600' : 'text-teal-600'}"></i>
                  ${isPay ? 'Fluxo Mensal de Desembolso (Pago vs. A Pagar)' : 'Fluxo Mensal da Carteira (Recebido vs. A Receber)'}
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">Toque ou passe o cursor em cada competência para inspecionar</p>
              </div>
              <div class="flex items-center gap-3 text-xs font-semibold">
                <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span> ${isPay ? 'Pago' : 'Recebido'}</span>
                <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm ${isPay ? 'bg-indigo-500/75' : 'bg-teal-500/75'}"></span> ${isPay ? 'A Pagar' : 'A Receber'}</span>
                <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-rose-500"></span> Atrasado</span>
              </div>
            </div>

            ${inspectedMonth ? `
              <div id="chart-inspected-box" class="mb-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div class="flex items-center gap-2.5">
                  <span class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-extrabold">${formatYMShort(inspectedMonth.ym)}</span>
                  <span class="text-sm font-extrabold text-slate-900 dark:text-white">${formatBRL(inspectedMonth.total)}</span>
                </div>
                <div class="flex flex-wrap items-center gap-3">
                  <span class="text-emerald-600 dark:text-emerald-400 font-bold">Pago: ${formatBRL(inspectedMonth.paid)}</span>
                  <span class="${isPay ? 'text-indigo-600 dark:text-indigo-400' : 'text-teal-600 dark:text-teal-400'} font-bold">${isPay ? 'A Pagar' : 'Aberto'}: ${formatBRL(inspectedMonth.pending)}</span>
                  ${isPay ? `<span class="text-slate-500 dark:text-slate-400 font-semibold">Amort.: ${formatBRL(inspectedMonth.amortization)} • Juros: ${formatBRL(inspectedMonth.interest)}</span>` : ''}
                  ${inspectedMonth.overdue > 0 ? `<span class="text-rose-600 font-bold">Atrasado: ${formatBRL(inspectedMonth.overdue)}</span>` : ''}
                </div>
              </div>
            ` : ''}

            <div id="monthly-chart-scroll" class="overflow-x-auto pb-2">
              <div class="min-w-[580px]">
                <div class="relative h-48 flex items-end gap-1.5 pt-6 px-1 border-b border-slate-200 dark:border-slate-800">
                  ${chartRows.map((m) => {
                    const hPct = Math.max(5, (m.total / maxAxis) * 85);
                    const paidSeg = m.total > 0 ? (m.paid / m.total) * 100 : 0;
                    const overSeg = m.total > 0 ? (m.overdue / m.total) * 100 : 0;
                    const pendSeg = Math.max(0, 100 - paidSeg - overSeg);
                    const isSel = inspectedMonth && inspectedMonth.ym === m.ym;
                    const ringCls = isPay ? 'ring-indigo-500' : 'ring-teal-500';
                    const pendColor = isPay ? 'bg-indigo-500/75 dark:bg-indigo-400/65' : 'bg-teal-500/70 dark:bg-teal-400/60';

                    return `
                      <button
                        type="button"
                        onpointerenter="if(event.pointerType==='mouse') AppActions.inspectChartMonth('${m.ym}')"
                        onclick="AppActions.inspectChartMonth('${m.ym}')"
                        class="flex-1 h-full flex flex-col justify-end items-center focus:outline-none cursor-pointer"
                      >
                        <div data-chart-bar-ym="${m.ym}" style="height:${hPct}%" class="w-full max-w-[26px] rounded-t-md overflow-hidden flex flex-col-reverse transition-all ${isSel ? `ring-2 ${ringCls} scale-[1.04]` : ''}">
                          ${paidSeg > 0 ? `<div style="height:${paidSeg}%" class="w-full bg-emerald-500"></div>` : ''}
                          ${overSeg > 0 ? `<div style="height:${overSeg}%" class="w-full bg-rose-500"></div>` : ''}
                          ${pendSeg > 0 ? `<div style="height:${pendSeg}%" class="w-full ${pendColor}"></div>` : ''}
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
                <div class="flex items-center gap-1.5 px-1 pt-2">
                  ${chartRows.map((m, idx) => {
                    const show = chartRows.length <= 14 || idx % 2 === 0 || idx === chartRows.length - 1;
                    return `<div class="flex-1 text-center overflow-hidden">
                      <span class="text-[10px] text-slate-500 dark:text-slate-400 block truncate tabular-nums">${show ? formatYMCompact(m.ym) : '·'}</span>
                    </div>`;
                  }).join('')}
                </div>
              </div>
            </div>
          </div>

          <!-- Projeção Anual -->
          <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm flex flex-col justify-between">
            <div>
              <h3 class="text-base font-extrabold text-slate-900 dark:text-white mb-1">Projeção Anual</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 mb-4">${isPay ? 'Volume pago e a pagar por ano' : 'Volume recebido e a receber por ano'}</p>
              <div class="space-y-3">
                ${portfolio.yearlySummary.map((y) => {
                  const pct = y.total > 0 ? (y.paid / y.total) * 100 : 0;
                  return `
                    <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 tabular-nums">
                      <div class="flex items-center justify-between mb-1.5">
                        <span class="text-sm font-extrabold">${y.year}</span>
                        <span class="text-sm font-extrabold">${formatBRL(y.total)}</span>
                      </div>
                      <div class="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden mb-2">
                        <div style="width:${Math.min(100, pct)}%" class="h-full bg-emerald-500 rounded-full"></div>
                      </div>
                      <div class="flex items-center justify-between text-xs">
                        <span class="text-emerald-600 dark:text-emerald-400 font-semibold">Pago: ${formatBRL(y.paid)}</span>
                        <span class="text-amber-600 dark:text-amber-400 font-semibold">Falta: ${formatBRL(y.remaining)}</span>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
            <div class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 flex items-center justify-between">
              <span>Última gravação:</span>
              <strong class="tabular-nums">${escapeHTML(formatDateTimeBR(session.appState.updatedAt) || 'Agora')}</strong>
            </div>
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

// ============================================================================
// ABA 2: CLIENTES & CONTRATOS ⇄ BANCOS & CONTRATOS (FICHAS + CONSOLIDADO MENSAL)
// ============================================================================
export function renderClientsTab(portfolio) {
  const isPay = portfolio.isPay;
  const people = portfolio.peopleSummaries;
  const selectedKey = isPay ? 'selectedCreditorId' : 'clientsSelectedPersonId';
  const activePerson = people.find((p) => p.id === UI[selectedKey]) || people[0];

  return `
    <div class="space-y-6">
      <!-- Seletor Horizontal de Pessoas ou Bancos -->
      <div class="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          ${people.map((p) => {
            const isSel = activePerson && activePerson.id === p.id;
            const th = COLOR_THEMES[p.color] || (isPay ? COLOR_THEMES.indigo : COLOR_THEMES.teal);
            return `
              <button
                type="button"
                onclick="AppActions.setUI('${selectedKey}', '${p.id}')"
                class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  isSel
                    ? (isPay ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-900 text-white dark:bg-teal-600 shadow-sm')
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }"
              >
                <span class="w-2.5 h-2.5 rounded-full ${th.dot}"></span>
                <span>${escapeHTML(p.name)}</span>
                <span class="opacity-75 text-[11px]">(${p.loansCount})</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="AppActions.openCreatePersonModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer">
            <i data-lucide="${isPay ? 'landmark' : 'user-plus'}" class="w-3.5 h-3.5"></i> ${isPay ? 'Novo Banco' : 'Nova Pessoa'}
          </button>
          ${activePerson ? `
            <button type="button" onclick="AppActions.openCreateLoanModal('${activePerson.id}')" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${isPay ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-teal-600 hover:bg-teal-500'} text-white text-xs font-extrabold cursor-pointer">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> ${isPay ? `Nova Dívida (${escapeHTML(activePerson.name)})` : `Novo Empréstimo p/ ${escapeHTML(activePerson.name)}`}
            </button>
          ` : ''}
        </div>
      </div>

      ${!activePerson ? `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800">
          <p class="text-sm font-bold mb-3">${isPay ? 'Nenhum banco ou instituição cadastrada em Meus Bancos.' : 'Nenhuma pessoa cadastrada na carteira.'}</p>
          <button type="button" onclick="AppActions.openCreatePersonModal()" class="px-4 py-2.5 rounded-xl ${isPay ? 'bg-indigo-600' : 'bg-teal-600'} text-white text-xs font-extrabold cursor-pointer">
            ${isPay ? '+ Cadastrar Primeiro Banco' : '+ Cadastrar Primeira Pessoa'}
          </button>
        </div>
      ` : `
        <!-- Cabeçalho Completo do Cliente / Banco Selecionado -->
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm">
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div class="flex items-start gap-3.5">
              <div class="w-12 h-12 rounded-2xl bg-gradient-to-br ${(COLOR_THEMES[activePerson.color] || (isPay ? COLOR_THEMES.indigo : COLOR_THEMES.teal)).avatar} text-white flex items-center justify-center font-extrabold text-base shadow-sm shrink-0">
                ${escapeHTML(getInitials(activePerson.name))}
              </div>
              <div>
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="text-xl font-extrabold text-slate-900 dark:text-white">${escapeHTML(activePerson.name)}</h3>
                  ${activePerson.phone ? `<span class="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">${escapeHTML(activePerson.phone)}</span>` : ''}
                  ${activePerson.document ? `<span class="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">${isPay ? 'Ref:' : 'Doc:'} ${escapeHTML(activePerson.document)}</span>` : ''}
                </div>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  ${activePerson.notes ? escapeHTML(activePerson.notes) : (isPay ? 'Sem observações cadastradas para esta instituição.' : 'Sem observações cadastradas para este cliente.')}
                </p>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button type="button" onclick="AppActions.openPersonReport('${activePerson.id}')" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ${isPay ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-teal-600 hover:bg-teal-500'} text-white text-xs font-extrabold shadow-xs cursor-pointer">
                <i data-lucide="share-2" class="w-3.5 h-3.5"></i> ${isPay ? `Relatório de ${escapeHTML(activePerson.name)}` : `Gerar Relatório p/ ${escapeHTML(activePerson.name)}`}
              </button>
              <button type="button" onclick="AppActions.openEditPersonModal('${activePerson.id}')" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                <i data-lucide="${isPay ? 'building-2' : 'user-cog'}" class="w-3.5 h-3.5"></i> ${isPay ? 'Editar Banco' : 'Editar Pessoa'}
              </button>
              <button type="button" onclick="AppActions.confirmDeletePerson('${activePerson.id}')" class="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 cursor-pointer" title="Excluir">
                <i data-lucide="trash-2" class="w-4 h-4"></i>
              </button>
            </div>
          </div>

          <!-- Resumo Financeiro + Switch de Sub-Visão -->
          <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-4">
            <div class="flex flex-wrap items-center gap-5 text-xs tabular-nums">
              <div>
                <span class="text-slate-400 block">${isPay ? 'Valor Tomado' : 'Principal Total'}</span>
                <strong class="text-sm text-slate-900 dark:text-white">${formatBRL(activePerson.totalPrincipal)}</strong>
              </div>
              <div>
                <span class="text-slate-400 block">Total Contratado</span>
                <strong class="text-sm text-slate-900 dark:text-white">${formatBRL(activePerson.totalContracted)}</strong>
              </div>
              <div>
                <span class="text-slate-400 block">Já Pago (${formatPct(activePerson.pct)})</span>
                <strong class="text-sm text-emerald-600 dark:text-emerald-400">${formatBRL(activePerson.totalPaid)}</strong>
              </div>
              ${isPay ? `
                <div>
                  <span class="text-slate-400 block">Amortizado / Juros Pagos</span>
                  <strong class="text-sm text-indigo-600 dark:text-indigo-400">${formatBRL(activePerson.totalPaidAmortization)} <span class="text-slate-400 font-normal">/</span> <span class="text-amber-600 dark:text-amber-400">${formatBRL(activePerson.totalPaidInterest)}</span></strong>
                </div>
              ` : ''}
              <div>
                <span class="text-slate-400 block">${isPay ? 'Falta Pagar (Parc.)' : 'Saldo Devedor'}</span>
                <strong class="text-sm text-amber-600 dark:text-amber-400">${formatBRL(activePerson.totalRemaining)}</strong>
              </div>
            </div>

            <div class="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start">
              <button
                type="button"
                onclick="AppActions.setUI('clientsSubView', 'contracts')"
                class="px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${UI.clientsSubView === 'contracts' ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'}"
              >Por Contrato (${activePerson.loans.length})</button>
              <button
                type="button"
                onclick="AppActions.setUI('clientsSubView', 'monthly')"
                class="px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${UI.clientsSubView === 'monthly' ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'}"
              >Consolidado Mensal (${activePerson.monthlyConsolidated.length} meses)</button>
            </div>
          </div>
        </div>

        ${UI.clientsSubView === 'monthly' ? `
          <!-- SUB-VISÃO: CONSOLIDADO MENSAL -->
          <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
            <div class="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">Cronograma Consolidado Mensal — ${escapeHTML(activePerson.name)}</h4>
                <p class="text-xs text-slate-500">Soma todos os contratos do mesmo mês e permite registrar ${isPay ? 'o pagamento conjunto' : 'a baixa conjunta'} em 1 clique</p>
              </div>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse text-sm">
                <thead>
                  <tr class="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                    <th class="py-3 px-4">#</th>
                    <th class="py-3 px-4">Competência</th>
                    <th class="py-3 px-4">Parcelas do Mês</th>
                    <th class="py-3 px-4 text-right">Total no Mês</th>
                    <th class="py-3 px-4 text-center">Situação</th>
                    <th class="py-3 px-4">Pago em</th>
                    <th class="py-3 px-4 text-right">Saldo Após</th>
                    <th class="py-3 px-4 text-right">Ação Conjunta</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  ${activePerson.monthlyConsolidated.map((m) => `
                    <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td class="py-3 px-4 text-xs font-bold text-slate-400">${String(m.index).padStart(2, '0')}</td>
                      <td class="py-3 px-4">
                        <span class="font-extrabold text-slate-900 dark:text-white block">${formatYMShort(m.ym)}</span>
                        <span class="text-xs text-slate-500">Venc. ${formatDateBR(m.dueDate)}</span>
                      </td>
                      <td class="py-3 px-4">
                        <div class="flex flex-wrap gap-1.5">
                          ${m.items.map((it) => {
                            const th = COLOR_THEMES[it.loanColor] || COLOR_THEMES.teal;
                            return `<button type="button" onclick="AppActions.openSinglePaymentModal('${it.loanId}', '${it.id}')" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border cursor-pointer ${th.badge}">
                              ${it.paid ? '✓ ' : ''}${escapeHTML(it.loanName)}: <strong>${formatBRL(it.amount)}</strong> (${it.label})
                            </button>`;
                          }).join('')}
                        </div>
                        ${isPay ? `<p class="text-[11px] text-slate-400 mt-1">Amort.: ${formatBRL(m.amortizationTotal)} • Juros: ${formatBRL(m.interestTotal)}</p>` : ''}
                        ${m.notesCombined ? `<p class="text-xs text-slate-400 italic mt-0.5">“${escapeHTML(m.notesCombined)}”</p>` : ''}
                      </td>
                      <td class="py-3 px-4 text-right font-extrabold text-slate-900 dark:text-white">${formatBRL(m.total)}</td>
                      <td class="py-3 px-4 text-center">${renderStatusBadge(m.status)}</td>
                      <td class="py-3 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300">${m.allPaid ? formatDateBR(m.receivedDate) : m.somePaid ? 'Parcial' : '—'}</td>
                      <td class="py-3 px-4 text-right text-xs text-slate-500 font-semibold">${formatBRL(m.remainingAfter)}</td>
                      <td class="py-3 px-4 text-right">
                        <button
                          type="button"
                          onclick="AppActions.openBatchMonthPaymentModal('${activePerson.id}', '${m.ym}')"
                          class="px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                            m.allPaid
                              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                          }"
                        >
                          ${m.allPaid ? 'Editar Mês' : m.items.length > 1 ? `${isPay ? 'Pagar' : 'Baixar'} ${m.items.filter((x) => !x.paid).length} Juntas` : (isPay ? 'Pagar' : 'Dar Baixa')}
                        </button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : `
          <!-- SUB-VISÃO: FICHAS INDIVIDUAIS POR CONTRATO -->
          <div class="space-y-5">
            ${activePerson.loans.length === 0 ? `
              <div class="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800">
                <p class="text-sm font-bold text-slate-700 dark:text-slate-300 mb-3">${escapeHTML(activePerson.name)} ainda não possui contratos cadastrados.</p>
                <button type="button" onclick="AppActions.openCreateLoanModal('${activePerson.id}')" class="px-4 py-2.5 rounded-xl ${isPay ? 'bg-indigo-600' : 'bg-teal-600'} text-white text-xs font-extrabold cursor-pointer">
                  ${isPay ? '+ Cadastrar Dívida / Contrato' : '+ Cadastrar Empréstimo'}
                </button>
              </div>
            ` : activePerson.loans.map((loan) => {
              const th = COLOR_THEMES[loan.color] || (isPay ? COLOR_THEMES.indigo : COLOR_THEMES.teal);
              return `
                <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
                  <div class="p-5 border-b border-slate-100 dark:border-slate-800">
                    <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div>
                        <div class="flex flex-wrap items-center gap-2.5">
                          <span class="w-3 h-3 rounded-full ${th.dot}"></span>
                          <h4 class="text-lg font-extrabold text-slate-900 dark:text-white">${escapeHTML(loan.name)}</h4>
                          <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full ${isPay ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800' : 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800'} border tabular-nums">
                            Taxa ${formatPct(loan.implicitRate, 2)} a.m.
                          </span>
                          <span class="text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${
                            loan.lifecycleStatus === 'Quitado'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                              : loan.lifecycleStatus === 'Em Atraso'
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }">${loan.lifecycleStatus} (${loan.paidCount}/${loan.installmentsCount})</span>
                        </div>
                        <p class="text-xs text-slate-500 mt-1">
                          ${formatYMShort(loan.startYM)} até ${formatYMShort(loan.endYM)} • ${loan.installmentsCount}x de <strong>${formatBRL(loan.avgPmt)}</strong>
                          ${loan.notes ? ` • ${escapeHTML(loan.notes)}` : ''}
                        </p>
                      </div>

                      <div class="flex items-center gap-2">
                        <button type="button" onclick="AppActions.openEditLoanModal('${loan.id}')" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer">
                          <i data-lucide="edit-3" class="w-3.5 h-3.5"></i> Editar Contrato
                        </button>
                        <button type="button" onclick="AppActions.confirmDeleteLoan('${loan.id}')" class="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer" title="Excluir Contrato">
                          <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                      </div>
                    </div>

                    <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4 text-xs tabular-nums">
                      <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <span class="text-slate-400 block text-[11px]">${isPay ? 'Valor Tomado' : 'Principal'}</span>
                        <strong class="text-sm">${formatBRL(loan.principal)}</strong>
                      </div>
                      <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <span class="text-slate-400 block text-[11px]">Total (${loan.installmentsCount}x)</span>
                        <strong class="text-sm">${formatBRL(loan.contractedTotal)}</strong>
                        ${loan.totalDiscountSaved > 0 ? `<span class="block text-[10px] text-emerald-600 font-bold">Desc.: -${formatBRL(loan.totalDiscountSaved)}</span>` : ''}
                      </div>
                      <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                        <span class="text-slate-400 block text-[11px]">${isPay ? 'Juros Totais' : 'Lucro / Taxa Impl.'}</span>
                        <strong class="text-sm ${isPay ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'}">+${formatBRL(loan.projectedProfit)}</strong>
                      </div>
                      <div class="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30">
                        <span class="text-emerald-700 dark:text-emerald-400 block text-[11px]">Já Pago</span>
                        <strong class="text-sm text-emerald-700 dark:text-emerald-300">${formatBRL(loan.paidAmount)}</strong>
                        ${isPay ? `<span class="block text-[10px] text-emerald-800/80 dark:text-emerald-300/80">Amort: ${formatBRL(loan.paidAmortization)} | Jur: ${formatBRL(loan.paidInterest)}</span>` : ''}
                      </div>
                      <div class="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30">
                        <span class="text-amber-700 dark:text-amber-400 block text-[11px]">${isPay ? 'Falta Pagar' : 'Saldo Devedor'}</span>
                        <strong class="text-sm text-amber-700 dark:text-amber-300">${formatBRL(loan.remainingAmount)}</strong>
                        ${isPay ? `<span class="block text-[10px] text-indigo-700 dark:text-indigo-300 font-semibold">Principal: ${formatBRL(loan.remainingPrincipal)}</span>` : ''}
                      </div>
                    </div>
                  </div>

                  <!-- Grade de Parcelas do Contrato -->
                  <div class="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-6 gap-2.5">
                    ${loan.installments.map((inst) => `
                      <div class="p-3 rounded-xl border transition-all flex flex-col justify-between ${
                        inst.paid
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/60'
                          : inst.status === 'overdue'
                          ? 'bg-rose-50/50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800'
                          : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800'
                      }">
                        <div>
                          <div class="flex items-center justify-between mb-1">
                            <span class="text-xs font-extrabold tabular-nums">Parc. ${inst.label}</span>
                            <button type="button" onclick="AppActions.openEditInstallmentModal('${loan.id}', '${inst.id}')" title="Ajustar valor/vencimento" class="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer">
                              <i data-lucide="more-horizontal" class="w-3.5 h-3.5"></i>
                            </button>
                          </div>
                          <div class="flex items-baseline gap-1.5">
                            <div class="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">${formatBRL(inst.amount)}</div>
                            ${inst.discountSaved > 0 ? `<span class="text-[10px] line-through text-slate-400 tabular-nums">${formatBRL(inst.scheduledAmount)}</span>` : ''}
                          </div>
                          <div class="text-[11px] text-slate-500 tabular-nums mt-0.5">Venc. ${formatDateBR(inst.dueDate)}</div>
                          ${isPay && loan.principal > 0 ? `
                            <div class="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums mt-1 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                              Amort: <strong class="text-slate-700 dark:text-slate-200">${formatBRL(inst.amortizationPart)}</strong> • Jur: <strong>${formatBRL(inst.interestPart)}</strong>
                            </div>
                          ` : ''}
                          ${inst.paid && inst.receivedDate ? `<div class="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums mt-0.5">Pago: ${formatDateBR(inst.receivedDate)}</div>` : ''}
                          ${inst.discountSaved > 0 ? `<div class="text-[10px] text-teal-600 dark:text-teal-400 font-extrabold tabular-nums">✨ Desc. -${formatBRL(inst.discountSaved)}</div>` : ''}
                          ${inst.note ? `<div class="text-[10px] text-slate-400 italic truncate mt-0.5" title="${escapeHTML(inst.note)}">“${escapeHTML(inst.note)}”</div>` : ''}
                        </div>
                        <button
                          type="button"
                          onclick="AppActions.openSinglePaymentModal('${loan.id}', '${inst.id}')"
                          class="mt-2.5 w-full py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                            inst.paid
                              ? 'bg-emerald-100/80 hover:bg-emerald-200/80 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300'
                              : isPay
                              ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                              : 'bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white'
                          }"
                        >
                          ${inst.paid ? '✓ Pago (Editar)' : (isPay ? 'Pagar Parcela' : 'Dar Baixa')}
                        </button>
                      </div>
                    `).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      `}
    </div>
  `;
}

// ============================================================================
// ABA 3: CRONOGRAMA GERAL (EXIBE SOMENTE CLIENTES OU SOMENTE MEUS BANCOS)
// ============================================================================
export function renderScheduleTab(portfolio) {
  const isPay = portfolio.isPay;
  const entities = isPay ? (session.appState.creditors || []) : (session.appState.people || []);
  const activeCtx = getActiveContextEntityId();
  const schedEntityKey = isPay ? 'schedCreditor' : 'schedPerson';

  const allInsts = portfolio.allLoans
    .flatMap((l) => l.installments)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.personName.localeCompare(b.personName));

  const effectivePersonFilter = activeCtx !== 'all' ? activeCtx : UI[schedEntityKey];

  const filtered = allInsts.filter((i) => {
    if (effectivePersonFilter !== 'all' && i.personId !== effectivePersonFilter) return false;
    if (UI.schedStatus !== 'all' && i.status !== UI.schedStatus) return false;
    if (UI.schedYear !== 'all' && !i.ym.startsWith(UI.schedYear)) return false;
    if (UI.schedSearch.trim()) {
      const q = UI.schedSearch.toLowerCase();
      const hay = `${i.personName} ${i.loanName} ${formatYMShort(i.ym)} ${formatDateBR(i.dueDate)} ${i.note} ${i.amount}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sumTotal = filtered.reduce((s, i) => s + i.amount, 0);
  const sumPaid = filtered.filter((i) => i.paid).reduce((s, i) => s + i.amount, 0);
  const schedLimit = Math.max(DEFAULT_PAGE_LIMIT, Number(UI.schedRenderLimit) || DEFAULT_PAGE_LIMIT);
  const renderedScheduleRows = filtered.slice(0, schedLimit);
  const hasMoreSchedRows = filtered.length > renderedScheduleRows.length;

  return `
    <div class="space-y-5">
      <!-- Filtros da Agenda Geral -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-1.5">
            ${[
              { id: 'all', label: 'Todas' },
              { id: 'upcoming', label: 'A Vencer' },
              { id: 'today', label: 'Vence Hoje' },
              { id: 'overdue', label: 'Atrasadas' },
              { id: 'paid', label: 'Pagas' }
            ].map((st) => `
              <button
                type="button"
                onclick="AppActions.setUI('schedStatus', '${st.id}')"
                class="px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                  UI.schedStatus === st.id
                    ? (isPay ? 'bg-indigo-600 text-white' : 'bg-teal-600 text-white')
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }"
              >${st.label}</button>
            `).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-2">
            ${activeCtx === 'all' ? `
              <select onchange="AppActions.setUI('${schedEntityKey}', this.value)" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <option value="all" ${UI[schedEntityKey] === 'all' ? 'selected' : ''}>${isPay ? 'Todos os Bancos' : 'Todos os Clientes'}</option>
                ${entities.map((p) => `<option value="${p.id}" ${UI[schedEntityKey] === p.id ? 'selected' : ''}>${escapeHTML(p.name)}</option>`).join('')}
              </select>
            ` : ''}

            <select onchange="AppActions.setUI('schedYear', this.value)" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="all" ${UI.schedYear === 'all' ? 'selected' : ''}>Todos os Anos</option>
              ${portfolio.availableYears.map((y) => `<option value="${y}" ${UI.schedYear === y ? 'selected' : ''}>${y}</option>`).join('')}
            </select>

            <input
              id="sched-search-input"
              type="text"
              value="${escapeHTML(UI.schedSearch)}"
              oninput="AppActions.setSearchUI('schedSearch', this.value)"
              placeholder="${isPay ? 'Buscar banco, contrato, data...' : 'Buscar cliente, contrato, data...'}"
              class="w-full sm:w-52 px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            />
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
          <span>Listando <strong>${hasMoreSchedRows ? `${renderedScheduleRows.length} de ${filtered.length}` : filtered.length}</strong> parcelas (${isPay ? 'Meus Bancos' : 'Clientes'})</span>
          <div class="flex flex-wrap gap-4">
            <span>Soma: <strong class="text-slate-900 dark:text-white">${formatBRL(sumTotal)}</strong></span>
            <span>Pago: <strong class="text-emerald-600 dark:text-emerald-400">${formatBRL(sumPaid)}</strong></span>
            <span>Pendente: <strong class="text-amber-600 dark:text-amber-400">${formatBRL(Math.max(0, sumTotal - sumPaid))}</strong></span>
          </div>
        </div>
      </div>

      ${filtered.length === 0 ? `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800">
          <p class="text-sm font-bold text-slate-600 dark:text-slate-300">Nenhuma parcela encontrada com os filtros atuais.</p>
        </div>
      ` : `
        <!-- Tabela Desktop -->
        <div class="hidden lg:block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-sm">
              <thead>
                <tr class="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-500">
                  <th class="py-3 px-4">Vencimento</th>
                  <th class="py-3 px-4">${isPay ? 'Banco / Credor' : 'Cliente'}</th>
                  <th class="py-3 px-4">Contrato & Parcela</th>
                  <th class="py-3 px-4 text-right">Valor</th>
                  <th class="py-3 px-4 text-center">Conciliação</th>
                  <th class="py-3 px-4">${isPay ? 'Pago em' : 'Recebido em'}</th>
                  <th class="py-3 px-4">Observação</th>
                  <th class="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                ${renderedScheduleRows.map((i) => {
                  const th = COLOR_THEMES[i.loanColor] || COLOR_THEMES.teal;
                  return `
                    <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td class="py-3 px-4 font-bold text-slate-900 dark:text-white">${formatDateBR(i.dueDate)}</td>
                      <td class="py-3 px-4">
                        <button type="button" onclick="AppActions.openPersonQuickView('${i.personId}')" class="font-extrabold ${isPay ? 'text-indigo-700 dark:text-indigo-300' : 'text-teal-700 dark:text-teal-300'} hover:underline cursor-pointer">
                          ${escapeHTML(i.personName)}
                        </button>
                      </td>
                      <td class="py-3 px-4">
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold border ${th.badge}">
                          ${escapeHTML(i.loanName)} • Parc. ${i.label}
                        </span>
                        ${isPay ? `<span class="block text-[10px] text-slate-400 mt-0.5">Amort: ${formatBRL(i.amortizationPart)} • Jur: ${formatBRL(i.interestPart)}</span>` : ''}
                      </td>
                      <td class="py-3 px-4 text-right font-extrabold text-slate-900 dark:text-white">
                        ${formatBRL(i.amount)}
                        ${i.discountSaved > 0 ? `<span class="block text-[10px] text-emerald-600 font-bold">Desc. -${formatBRL(i.discountSaved)}</span>` : ''}
                      </td>
                      <td class="py-3 px-4 text-center">${renderStatusBadge(i.status, i.punctualityDays)}</td>
                      <td class="py-3 px-4 text-xs font-semibold text-slate-600 dark:text-slate-300">${i.paid ? formatDateBR(i.receivedDate) : '—'}</td>
                      <td class="py-3 px-4 text-xs text-slate-500 max-w-xs truncate">${escapeHTML(i.note || '—')}</td>
                      <td class="py-3 px-4 text-right">
                        <div class="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onclick="AppActions.openSinglePaymentModal('${i.loanId}', '${i.id}')"
                            class="px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                              i.paid
                                ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            }"
                          >${i.paid ? 'Editar' : (isPay ? 'Pagar' : 'Dar Baixa')}</button>
                          <button type="button" onclick="AppActions.openEditInstallmentModal('${i.loanId}', '${i.id}')" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-pointer">
                            <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i>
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

        <!-- Cards Mobile -->
        <div class="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
          ${renderedScheduleRows.map((i) => `
            <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div class="flex items-start justify-between gap-2 mb-2">
                <div>
                  <span class="text-xs font-extrabold ${isPay ? 'text-indigo-600 dark:text-indigo-400' : 'text-teal-600 dark:text-teal-400'} uppercase">${escapeHTML(i.personName)}</span>
                  <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">${escapeHTML(i.loanName)} • Parc. ${i.label}</h4>
                  <span class="text-xs text-slate-500 tabular-nums">Venc. ${formatDateBR(i.dueDate)}</span>
                  ${isPay ? `<span class="block text-[11px] text-slate-400 tabular-nums">Amort.: ${formatBRL(i.amortizationPart)} • Juros: ${formatBRL(i.interestPart)}</span>` : ''}
                </div>
                ${renderStatusBadge(i.status, i.punctualityDays)}
              </div>
              <div class="flex items-center justify-between pt-2.5 mt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <span class="text-lg font-extrabold tabular-nums">${formatBRL(i.amount)}</span>
                  ${i.discountSaved > 0 ? `<span class="block text-[10px] text-emerald-600 font-bold">Economia: -${formatBRL(i.discountSaved)}</span>` : ''}
                </div>
                <button
                  type="button"
                  onclick="AppActions.openSinglePaymentModal('${i.loanId}', '${i.id}')"
                  class="px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    i.paid
                      ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }"
                >${i.paid ? 'Editar' : (isPay ? 'Pagar' : 'Dar Baixa')}</button>
              </div>
            </div>
          `).join('')}
        </div>

        ${hasMoreSchedRows ? `
          <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs tabular-nums">
            <span class="text-slate-500 dark:text-slate-400">
              Exibindo <strong>${renderedScheduleRows.length}</strong> de <strong>${filtered.length}</strong> parcelas filtradas
            </span>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onclick="AppActions.showMoreSchedRows(100)"
                class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-extrabold cursor-pointer"
              >
                + Mostrar mais 100
              </button>
              <button
                type="button"
                onclick="AppActions.showMoreSchedRows('all')"
                class="px-3.5 py-2 rounded-xl ${isPay ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-teal-600 hover:bg-teal-500'} text-white font-extrabold cursor-pointer"
              >
                Mostrar todas (${filtered.length})
              </button>
            </div>
          </div>
        ` : ''}
      `}
    </div>
  `;
}

// ============================================================================
// ABA 4: RELATÓRIOS (EXTRATOS NEUTROS P/ CLIENTES ⇄ RELATÓRIO DE DÍVIDAS BANCÁRIAS)
// ============================================================================
export function renderReportsTab(portfolio) {
  const isPay = portfolio.isPay;
  const rep = buildClientReportData();

  if (!rep) {
    return `
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800">
        <p class="text-sm font-bold text-slate-600 dark:text-slate-300">
          ${isPay
            ? 'Cadastre ao menos um banco e contrato em Meus Bancos para gerar seu relatório de dívidas.'
            : 'Cadastre ao menos um cliente para gerar relatórios e extratos.'}
        </p>
      </div>
    `;
  }

  const scopeLoansList = isPay ? (rep.baseLoansForScopeSelect || []) : (rep.person.loans || []);

  return `
    <div class="space-y-6">
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
        <div>
          <span class="text-[11px] font-extrabold uppercase tracking-wider ${isPay ? 'text-indigo-600 dark:text-indigo-400' : 'text-teal-600 dark:text-teal-400'}">
            ${isPay ? 'Controle Pessoal de Passivos' : 'Transparência com o Cliente (Visual Neutro)'}
          </span>
          <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">
            ${isPay ? 'Relatório Consolidado de Dívidas & Amortização Bancária' : 'Gerador de Extratos & Comprovantes Individuais'}
          </h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            ${isPay
              ? 'Gere uma folha A4 / PDF ou resumo em texto com o total tomado, amortizado, juros pagos e cronograma de desembolso.'
              : 'Selecione o cliente abaixo para gerar o extrato limpo e neutro (sem marca interna) pronto para enviar no WhatsApp ou em PDF A4.'}
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">${isPay ? '1. Banco / Instituição' : '1. Cliente / Pessoa'}</label>
            ${isPay ? `
              <select onchange="AppActions.setUI('reportCreditorId', this.value); AppActions.setUI('reportLoanScope', 'all');" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <option value="all" ${UI.reportCreditorId === 'all' ? 'selected' : ''}>Todos os Bancos (${portfolio.peopleSummaries.length})</option>
                ${portfolio.peopleSummaries.map((c) => `<option value="${c.id}" ${UI.reportCreditorId === c.id ? 'selected' : ''}>${escapeHTML(c.name)} (${c.loansCount} contrato${c.loansCount === 1 ? '' : 's'})</option>`).join('')}
              </select>
            ` : `
              <select onchange="AppActions.setUI('reportPersonId', this.value); AppActions.setUI('reportLoanScope', 'all');" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                ${portfolio.peopleSummaries.map((p) => `<option value="${p.id}" ${rep.person.id === p.id ? 'selected' : ''}>${escapeHTML(p.name)} (${p.loansCount} contrato${p.loansCount === 1 ? '' : 's'})</option>`).join('')}
              </select>
            `}
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">2. Escopo dos Contratos</label>
            <select onchange="AppActions.setUI('reportLoanScope', this.value)" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="all" ${UI.reportLoanScope === 'all' ? 'selected' : ''}>Todos os contratos selecionados</option>
              <option value="open" ${UI.reportLoanScope === 'open' ? 'selected' : ''}>Somente contratos em aberto</option>
              ${scopeLoansList.map((l) => `<option value="${l.id}" ${UI.reportLoanScope === l.id ? 'selected' : ''}>Apenas: ${escapeHTML(l.name)}</option>`).join('')}
            </select>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">3. Nível de Detalhamento</label>
            <select onchange="AppActions.setUI('reportDetailMode', this.value)" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <option value="full" ${UI.reportDetailMode === 'full' ? 'selected' : ''}>Completo (Pagas + A Vencer)</option>
              <option value="receipt" ${UI.reportDetailMode === 'receipt' ? 'selected' : ''}>Pagamentos Realizados + Resumo</option>
              <option value="compact" ${UI.reportDetailMode === 'compact' ? 'selected' : ''}>Resumo Executivo Enxuto</option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">4. Formato das Parcelas</label>
            <div class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 h-[42px]">
              <button
                type="button"
                onclick="AppActions.setUI('reportGroupingMode', 'detailed')"
                class="inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  UI.reportGroupingMode === 'detailed'
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }"
              >
                <i data-lucide="list" class="w-3.5 h-3.5"></i>
                Detalhada
              </button>
              <button
                type="button"
                onclick="AppActions.setUI('reportGroupingMode', 'grouped')"
                class="inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  UI.reportGroupingMode === 'grouped'
                    ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }"
              >
                <i data-lucide="layers" class="w-3.5 h-3.5"></i>
                Agrupada/Dia
              </button>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-1">
          <button
            type="button"
            onclick="AppActions.copyWhatsAppReport()"
            class="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            <i data-lucide="copy" class="w-4 h-4"></i>
            ${isPay ? 'Copiar Resumo em Texto' : 'Copiar Resumo p/ WhatsApp'}
          </button>

          ${!isPay ? `
            <button
              type="button"
              onclick="AppActions.sendDirectWhatsApp()"
              class="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold shadow-sm cursor-pointer"
            >
              <i data-lucide="message-circle" class="w-4 h-4"></i>
              Enviar Direto no WhatsApp
            </button>
          ` : `
            <button
              type="button"
              onclick="AppActions.openPrintClientNewTab()"
              class="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold shadow-sm cursor-pointer"
            >
              <i data-lucide="external-link" class="w-4 h-4"></i>
              Abrir Folha A4 em Nova Guia
            </button>
          `}

          <button
            type="button"
            onclick="AppActions.printClientStatementPDF()"
            class="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            <i data-lucide="printer" class="w-4 h-4"></i>
            Baixar PDF Vetorial (A4)
          </button>

          <button
            type="button"
            onclick="AppActions.downloadStandaloneClientHTML()"
            class="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            <i data-lucide="file-down" class="w-4 h-4"></i>
            Baixar HTML (Leitura)
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div class="xl:col-span-8">
          <div class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex flex-wrap items-center justify-between gap-2">
            <span>Pré-visualização do Documento (Folha A4 / PDF)</span>
            <div class="flex items-center gap-3">
              <button
                type="button"
                onclick="AppActions.openPrintClientNewTab()"
                class="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 hover:underline font-extrabold normal-case cursor-pointer"
              >
                <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
                Abrir p/ Impressora (Nova Guia)
              </button>
              <span>• ${escapeHTML(rep.person.name)}</span>
            </div>
          </div>
          ${renderStatementDocumentHTML(rep, false)}
        </div>

        <div class="xl:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-5 shadow-sm">
          <div class="flex items-center justify-between mb-3">
            <span class="text-xs font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Prévia em Texto Formatado</span>
            <button type="button" onclick="AppActions.copyWhatsAppReport()" class="text-xs font-bold text-teal-600 hover:underline cursor-pointer">Copiar texto</button>
          </div>
          <pre class="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-slate-800 border border-emerald-200/70 dark:border-slate-700 text-xs whitespace-pre-wrap font-sans leading-relaxed text-slate-800 dark:text-slate-200 max-h-[540px] overflow-y-auto">${escapeHTML(generateWhatsAppReportText(rep))}</pre>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// ABA 5: SIMULADOR DE EMPRÉSTIMO (CONVERTE PARA CLIENTE OU MEU BANCO)
// ============================================================================
export function renderSimulatorTab() {
  const sim = computeSimulator();

  return `
    <div class="space-y-8">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div class="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
          <div>
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <i data-lucide="calculator" class="w-4 h-4 text-teal-600"></i>
              Simulador Price & Parcela Fixa
            </h3>
            <p class="text-xs text-slate-500 mt-0.5">Simule propostas de empréstimo para clientes ou financiamentos bancários</p>
          </div>

          <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onclick="AppActions.setUI('simMode', 'price')"
              class="py-2 rounded-lg text-xs font-extrabold cursor-pointer ${UI.simMode === 'price' ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'}"
            >Por Taxa (% a.m.)</button>
            <button
              type="button"
              onclick="AppActions.setUI('simMode', 'fixed')"
              class="py-2 rounded-lg text-xs font-extrabold cursor-pointer ${UI.simMode === 'fixed' ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs' : 'text-slate-600 dark:text-slate-400'}"
            >Por Parcela Fixa (R$)</button>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <button type="button" onclick="AppActions.applySimPreset('price', 10000, 4.23, 15, 'Empréstimo 10k')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300 border border-teal-200 dark:border-teal-800 cursor-pointer">Ref. 10k (15x • 4,23%)</button>
            <button type="button" onclick="AppActions.applySimPreset('fixed', 5000, 457, 15, 'Empréstimo 5k')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 cursor-pointer">Ref. 5k (15x R$ 457)</button>
            <button type="button" onclick="AppActions.applySimPreset('price', 25000, 1.89, 36, 'Crédito Bancário 25k')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 cursor-pointer">Banco 25k (36x • 1,89%)</button>
          </div>

          <div class="space-y-3">
            <div>
              <label class="block text-xs font-bold mb-1">Identificação do Contrato</label>
              <input id="sim-name-input" type="text" value="${escapeHTML(UI.simName)}" onchange="AppActions.setUI('simName', this.value)" class="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div>
              <label class="block text-xs font-bold mb-1">Valor Principal (R$)</label>
              <input id="sim-principal-input" type="number" min="50" step="50" value="${UI.simPrincipal}" oninput="AppActions.setUI('simPrincipal', this.value)" class="w-full px-3.5 py-2 rounded-xl text-sm font-bold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div class="grid grid-cols-2 gap-3">
              ${UI.simMode === 'price' ? `
                <div>
                  <label class="block text-xs font-bold mb-1">Taxa de Juros (% a.m.)</label>
                  <input id="sim-rate-input" type="number" min="0" max="50" step="0.01" value="${UI.simRate}" oninput="AppActions.setUI('simRate', this.value)" class="w-full px-3.5 py-2 rounded-xl text-sm font-bold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
              ` : `
                <div>
                  <label class="block text-xs font-bold mb-1">Parcela Fixa Manual (R$)</label>
                  <input id="sim-fixedpmt-input" type="number" min="1" step="1" value="${UI.simFixedPmt}" oninput="AppActions.setUI('simFixedPmt', this.value)" class="w-full px-3.5 py-2 rounded-xl text-sm font-bold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                </div>
              `}
              <div>
                <label class="block text-xs font-bold mb-1">Nº de Parcelas</label>
                <input id="sim-months-input" type="number" min="1" max="180" value="${UI.simMonths}" oninput="AppActions.setUI('simMonths', this.value)" class="w-full px-3.5 py-2 rounded-xl text-sm font-bold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold mb-1">Data do 1º Vencimento</label>
              <input type="date" value="${UI.simStartDate}" onchange="AppActions.setUI('simStartDate', this.value)" class="w-full px-3.5 py-2 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
          </div>

          <div class="space-y-2 pt-1">
            <button type="button" onclick="AppActions.convertSimToClientLoan()" class="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer">
              <i data-lucide="user-check" class="w-4 h-4"></i>
              Converter em Empréstimo p/ Cliente
            </button>
            <button type="button" onclick="AppActions.convertSimToBankPayable()" class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs sm:text-sm shadow-sm cursor-pointer">
              <i data-lucide="landmark" class="w-4 h-4"></i>
              Salvar como Empréstimo Tomado (Banco)
            </button>
          </div>
        </div>

        <div class="lg:col-span-7 space-y-4">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
            <div class="bg-gradient-to-br from-teal-600 to-emerald-700 rounded-2xl p-5 text-white shadow-md">
              <span class="text-[11px] font-bold uppercase tracking-wider text-teal-100">Valor da Parcela</span>
              <div class="text-2xl font-extrabold mt-1">${formatBRL(sim.pmt)}</div>
              <p class="text-[11px] text-teal-100 mt-1">Taxa efetiva: <strong>${formatPct(sim.effectiveRatePct, 2)} a.m.</strong></p>
            </div>
            <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total do Contrato (${sim.n}x)</span>
              <div class="text-2xl font-extrabold mt-1">${formatBRL(sim.totalReceivable)}</div>
              <p class="text-[11px] text-slate-500 mt-1">Principal: ${formatBRL(sim.pv)}</p>
            </div>
            <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <span class="text-[11px] font-bold uppercase tracking-wider text-slate-400">Juros Totais</span>
              <div class="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">+${formatBRL(sim.grossProfit)}</div>
              <p class="text-[11px] text-slate-500 mt-1">Variação sobre principal: <strong>${formatPct(sim.roiPct, 1)}</strong></p>
            </div>
          </div>

          <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
            <div class="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">Tabela de Amortização Price</h4>
              <span class="text-xs text-slate-500 tabular-nums">${sim.n} parcelas mensais</span>
            </div>
            <div class="max-h-80 overflow-y-auto">
              <table class="w-full text-left border-collapse text-xs tabular-nums">
                <thead class="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-500 font-bold uppercase">
                  <tr>
                    <th class="py-2.5 px-4">#</th>
                    <th class="py-2.5 px-3">Vencimento</th>
                    <th class="py-2.5 px-3 text-right">Saldo Inicial</th>
                    <th class="py-2.5 px-3 text-right">Parcela</th>
                    <th class="py-2.5 px-3 text-right">Juros</th>
                    <th class="py-2.5 px-3 text-right">Amortização</th>
                    <th class="py-2.5 px-4 text-right">Saldo Final</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                  ${sim.rows.map((r) => `
                    <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td class="py-2 px-4 font-bold text-slate-400">${String(r.number).padStart(2, '0')}</td>
                      <td class="py-2 px-3 font-semibold">${formatDateBR(r.dueDate)}</td>
                      <td class="py-2 px-3 text-right text-slate-500">${formatBRL(r.startBalance)}</td>
                      <td class="py-2 px-3 text-right font-extrabold text-slate-900 dark:text-white">${formatBRL(r.pmt)}</td>
                      <td class="py-2 px-3 text-right text-teal-600 dark:text-teal-400">${formatBRL(r.interest)}</td>
                      <td class="py-2 px-3 text-right text-emerald-600 dark:text-emerald-400">${formatBRL(r.amortization)}</td>
                      <td class="py-2 px-4 text-right font-semibold">${formatBRL(r.endBalance)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
