// ============================================================================
// AgiControl v1.2.1 — Orquestrador Principal (renderApp, Eventos & Bootstrap)
// ============================================================================
import { APP_VERSION, renderAgiControlLogoSVG } from './config.js?v=1.2.1';
import { escapeHTML, formatYMShort } from './utils.js?v=1.2.1';
import {
  UI,
  session,
  registerRenderCallback,
  refreshTodayISOIfChanged,
  isCurrentUserAdmin,
  isFinanceModule,
  isPayablesMode,
  getActiveContextEntityId,
  syncMobileHeaderLayout,
  updateMobileHeaderOnScroll,
  updateNavTabsScrollArrows
} from './state.js?v=1.2.1';
import { computePortfolio } from './engine-loans.js?v=1.2.1';
import { computeFinanceOverview } from './engine-finance.js?v=1.2.1';
import { initFirebaseEngine } from './firebase-sync.js?v=1.2.1';
import {
  renderDashboardTab,
  renderClientsTab,
  renderScheduleTab,
  renderReportsTab,
  renderSimulatorTab
} from './ui-loans.js?v=1.2.1';
import {
  renderFinanceDashboardTab,
  renderFinanceTransactionsTab,
  renderFinanceAccountsTab,
  renderFinanceBudgetTab,
  renderFinanceCategoriesTab,
  renderFinanceReportsTab
} from './ui-finance.js?v=1.2.1';
import {
  renderCloudStatusPill,
  renderBackupTab,
  renderAdminPanelTab,
  renderCloudSecurityTab,
  renderModals,
  renderAuthScreenHTML
} from './ui-shared.js?v=1.2.1';
import { attachGlobalActions } from './actions.js?v=1.2.1';

attachGlobalActions();
registerRenderCallback(renderApp, renderAuthScreenHTML);

// Listeners Globais de Scroll, Redimensionamento, Virada de Dia, Tecla Esc e Proteção de Saída
window.addEventListener('scroll', () => {
  updateMobileHeaderOnScroll();
}, { passive: true });

window.addEventListener('resize', () => {
  syncMobileHeaderLayout();
  updateMobileHeaderOnScroll();
  updateNavTabsScrollArrows();
}, { passive: true });

window.addEventListener('focus', () => {
  refreshTodayISOIfChanged(true);
}, { passive: true });

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    refreshTodayISOIfChanged(true);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (session.isModalSubmitting || UI.accountBusy) return;

  if (UI.confirmModal) {
    e.preventDefault();
    window.AppActions.closeConfirmModal();
  } else if (UI.vaultPasswordModal && !UI.vaultPasswordModal.busy) {
    e.preventDefault();
    window.AppActions.closeVaultPasswordModal();
  } else if (UI.adminDeleteUserModal && !UI.adminDeleteUserModal.busy) {
    e.preventDefault();
    window.AppActions.closeAdminDeleteUserModal();
  } else if (UI.adminPasswordModal && !UI.adminPasswordModal.busy) {
    e.preventDefault();
    window.AppActions.closeAdminPasswordNoticeModal();
  } else if (UI.finOfxModal) {
    e.preventDefault();
    window.AppActions.closeFinOfxModal();
  } else if (UI.finWidgetsModalOpen) {
    e.preventDefault();
    window.AppActions.closeFinWidgetsModal();
  } else if (UI.finCategoryModal) {
    e.preventDefault();
    window.AppActions.closeFinCategoryModal();
  } else if (UI.finFixedModal) {
    e.preventDefault();
    window.AppActions.closeFinFixedModal();
  } else if (UI.finTransferModal) {
    e.preventDefault();
    window.AppActions.closeFinTransferModal();
  } else if (UI.finAccountModal) {
    e.preventDefault();
    window.AppActions.closeFinAccountModal();
  } else if (UI.finTxModal) {
    e.preventDefault();
    window.AppActions.closeFinTxModal();
  } else if (UI.editInstModal) {
    e.preventDefault();
    window.AppActions.closeEditInstallmentModal();
  } else if (UI.paymentModal) {
    e.preventDefault();
    window.AppActions.closePaymentModal();
  } else if (UI.loanModal) {
    e.preventDefault();
    window.AppActions.closeLoanModal();
  } else if (UI.personModal) {
    e.preventDefault();
    window.AppActions.closePersonModal();
  } else if (UI.accountModalOpen) {
    e.preventDefault();
    window.AppActions.closeAccountModal();
  } else if (UI.cloudModalOpen) {
    e.preventDefault();
    window.AppActions.closeCloudModal();
  } else if (UI.mobileMenuOpen) {
    e.preventDefault();
    window.AppActions.toggleMobileMenu(false);
  }
});

window.addEventListener('beforeunload', (e) => {
  if (session.isSavingInProgress) {
    e.preventDefault();
    e.returnValue = 'Salvando alterações na nuvem... aguarde um instante.';
    return e.returnValue;
  }
});

export function renderApp() {
  const root = document.getElementById('app-root');
  if (!root) return;

  refreshTodayISOIfChanged(false);

  // Captura campo de texto focado (busca/simulador) e posição do cursor antes de atualizar o DOM
  const activeEl = document.activeElement;
  const preserveFocusInfo =
    activeEl &&
    activeEl.id &&
    root.contains(activeEl) &&
    (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') &&
    activeEl.type !== 'checkbox' &&
    activeEl.type !== 'radio' &&
    activeEl.type !== 'file'
      ? {
          id: activeEl.id,
          selStart: (() => { try { return activeEl.selectionStart; } catch { return null; } })(),
          selEnd: (() => { try { return activeEl.selectionEnd; } catch { return null; } })()
        }
      : null;

  if (UI.authInitializing || !UI.vaultUnlocked || !session.firestoreUser) {
    root.innerHTML = renderAuthScreenHTML();
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
    return;
  }

  const isAdm = isCurrentUserAdmin();
  const isFin = isFinanceModule();
  if (!isAdm && (UI.activeTab === 'cloud' || UI.activeTab === 'admin')) {
    UI.activeTab = isFin ? 'fin_dash' : 'dashboard';
  }

  // Preservação universal de scroll horizontal (e vertical em listas de modais) antes de re-renderizar o DOM
  const preservedScrollById = new Map();
  const preservedScrollByKeyX = new Map();
  const preservedScrollByKeyXY = new Map();
  const preservedAutoScrollX = new Map();

  root.querySelectorAll('[id]').forEach((el) => {
    if (el.scrollLeft > 0) preservedScrollById.set(el.id, el.scrollLeft);
  });
  root.querySelectorAll('[data-preserve-scroll-x]').forEach((el) => {
    const key = el.getAttribute('data-preserve-scroll-x');
    if (key && el.scrollLeft > 0) preservedScrollByKeyX.set(key, el.scrollLeft);
  });
  root.querySelectorAll('[data-preserve-scroll-xy]').forEach((el) => {
    const key = el.getAttribute('data-preserve-scroll-xy');
    if (key && (el.scrollLeft > 0 || el.scrollTop > 0)) {
      preservedScrollByKeyXY.set(key, { left: el.scrollLeft, top: el.scrollTop });
    }
  });
  root.querySelectorAll('.overflow-x-auto, .overflow-auto, .touch-scroll-x').forEach((el, idx) => {
    if (el.id || el.hasAttribute('data-preserve-scroll-x') || el.hasAttribute('data-preserve-scroll-xy')) return;
    if (el.scrollLeft > 0) {
      const inDialog = Boolean(el.closest('[role="dialog"]'));
      preservedAutoScrollX.set(`${inDialog ? 'dlg' : 'main'}_${UI.activeTab}_${idx}`, el.scrollLeft);
    }
  });

  const isPay = isPayablesMode();
  const activeCtx = getActiveContextEntityId();
  // Só calcula a carteira de empréstimos quando estiver no módulo Empréstimos ou na aba Backup (PERF-02)
  const portfolio = (!isFin || UI.activeTab === 'backup') ? computePortfolio(activeCtx, UI.portfolioMode) : null;
  const entitiesList = isPay ? (session.appState.creditors || []) : (session.appState.people || []);

  const navTabs = isFin
    ? [
        { id: 'fin_dash', label: 'Resumo & Saldos', icon: 'layout-dashboard' },
        { id: 'fin_tx', label: 'Lançamentos', icon: 'list' },
        { id: 'fin_accounts', label: 'Contas Bancárias', icon: 'landmark' },
        { id: 'fin_budget', label: 'Orçamento & Fixos', icon: 'calculator' },
        { id: 'fin_categories', label: 'Categorias', icon: 'layers' },
        { id: 'fin_reports', label: 'Relatórios Financeiros', icon: 'file-check-2' },
        { id: 'backup', label: 'Backup', icon: 'database-backup' },
        ...(isAdm
          ? [
              { id: 'admin', label: 'Painel Administrador', icon: 'user-cog' },
              { id: 'cloud', label: 'Nuvem e Segurança', icon: 'shield-check' }
            ]
          : [])
      ]
    : [
        { id: 'dashboard', label: 'Painel Geral', icon: 'layout-dashboard' },
        { id: 'clients', label: isPay ? 'Bancos e Contratos' : 'Clientes e Contratos', icon: isPay ? 'landmark' : 'users' },
        { id: 'schedule', label: 'Cronograma Geral', icon: 'calendar-clock', badge: portfolio.overdueCount || null },
        { id: 'reports', label: isPay ? 'Relatório de Dívidas' : 'Relatórios p/ Clientes', icon: 'file-check-2' },
        { id: 'simulator', label: 'Simulador', icon: 'calculator' },
        { id: 'backup', label: 'Backup', icon: 'database-backup' },
        ...(isAdm
          ? [
              { id: 'admin', label: 'Painel Administrador', icon: 'user-cog' },
              { id: 'cloud', label: 'Nuvem e Segurança', icon: 'shield-check' }
            ]
          : [])
      ];

  let bodyHTML = '';
  if (isFin) {
    if (UI.activeTab === 'fin_dash') bodyHTML = renderFinanceDashboardTab();
    else if (UI.activeTab === 'fin_tx') bodyHTML = renderFinanceTransactionsTab();
    else if (UI.activeTab === 'fin_accounts') bodyHTML = renderFinanceAccountsTab();
    else if (UI.activeTab === 'fin_budget') bodyHTML = renderFinanceBudgetTab();
    else if (UI.activeTab === 'fin_categories') bodyHTML = renderFinanceCategoriesTab();
    else if (UI.activeTab === 'fin_reports') bodyHTML = renderFinanceReportsTab();
    else if (UI.activeTab === 'backup') bodyHTML = renderBackupTab(portfolio);
    else if (isAdm && UI.activeTab === 'admin') bodyHTML = renderAdminPanelTab();
    else if (isAdm && UI.activeTab === 'cloud') bodyHTML = renderCloudSecurityTab();
    else bodyHTML = renderFinanceDashboardTab();
  } else {
    if (UI.activeTab === 'dashboard') bodyHTML = renderDashboardTab(portfolio);
    else if (UI.activeTab === 'clients') bodyHTML = renderClientsTab(portfolio);
    else if (UI.activeTab === 'schedule') bodyHTML = renderScheduleTab(portfolio);
    else if (UI.activeTab === 'reports') bodyHTML = renderReportsTab(portfolio);
    else if (UI.activeTab === 'simulator') bodyHTML = renderSimulatorTab();
    else if (UI.activeTab === 'backup') bodyHTML = renderBackupTab(portfolio);
    else if (isAdm && UI.activeTab === 'admin') bodyHTML = renderAdminPanelTab();
    else if (isAdm && UI.activeTab === 'cloud') bodyHTML = renderCloudSecurityTab();
    else bodyHTML = renderDashboardTab(portfolio);
  }

  const entityContextOptionsHTML = `
    <option value="all" ${activeCtx === 'all' ? 'selected' : ''}>
      ${isPay ? `Todos os Bancos (${entitiesList.length})` : `Todos os Clientes (${entitiesList.length})`}
    </option>
    ${entitiesList.map((p) => `<option value="${p.id}" ${activeCtx === p.id ? 'selected' : ''}>${isPay ? 'Banco' : 'Cliente'}: ${escapeHTML(p.name)}</option>`).join('')}
  `;

  const syncDotClass =
    UI.syncStatus === 'saving' || UI.syncStatus === 'connecting'
      ? 'bg-blue-500 animate-ping'
      : UI.syncStatus === 'synced'
      ? 'bg-emerald-500'
      : 'bg-rose-500';

  const accentPrimaryBtn = isFin
    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
    : isPay
    ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
    : 'bg-teal-600 hover:bg-teal-500 text-white';

  const activeTabBorderCls = isFin
    ? 'border-emerald-600 text-emerald-700 dark:border-emerald-400 dark:text-emerald-300'
    : isPay
    ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
    : 'border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300';

  root.innerHTML = `
    <!-- TOPO RESPONSIVO: CAMADA SOBREPOSTA 1:1 NO MOBILE (< lg) & STICKY COMPLETO NO DESKTOP (lg+) -->
    <header
      id="app-main-header"
      style="--mobile-header-offset: ${(UI.mobileHeaderOffset || 0).toFixed(2)}px;"
      class="lg:sticky lg:top-0 z-30 bg-white/[0.98] dark:bg-slate-900/[0.98] lg:bg-white/95 lg:dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 shadow-2xs lg:shadow-none"
    >
      <div id="mobile-collapsible-top-rows">
        <div>
          <!-- FAIXA 1 -->
          <div class="w-full max-w-[1760px] mx-auto px-3 sm:px-6 xl:px-8 py-2.5 flex items-center justify-between gap-2.5 flex-nowrap">
            <!-- Esquerda: Emblema Vetorial + Nome AgiControl (shrink-0 p/ jamais cortar!) + Seletor de Módulo Desktop -->
            <div class="flex items-center gap-3 shrink-0">
              <div class="flex items-center gap-2.5 shrink-0">
                ${renderAgiControlLogoSVG('w-8 h-8 sm:w-9 sm:h-9')}
                <div class="shrink-0">
                  <div class="flex items-center gap-1.5">
                    <h1 class="text-base font-extrabold text-slate-900 dark:text-white tracking-tight whitespace-nowrap">AgiControl</h1>
                    <!-- Bolinha discreta de status da nuvem no Mobile -->
                    <button
                      type="button"
                      onclick="AppActions.syncNow()"
                      title="${escapeHTML(UI.syncMessage || 'Sincronizado')}"
                      class="lg:hidden w-4 h-4 inline-flex items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 cursor-pointer shrink-0"
                    >
                      <span class="w-2 h-2 rounded-full ${syncDotClass}"></span>
                    </button>
                  </div>
                  <p class="hidden sm:block text-[10px] font-bold ${isFin ? 'text-emerald-600 dark:text-emerald-400' : isPay ? 'text-indigo-600 dark:text-indigo-400' : 'text-teal-600 dark:text-teal-400'} leading-tight whitespace-nowrap">
                    ${isFin ? 'Controle Financeiro' : isPay ? 'Meus Bancos • A Pagar' : 'Carteira • A Receber'}
                  </p>
                </div>
              </div>

              <!-- Seletor de Ambiente: Empréstimos ⇄ Controle Financeiro (Desktop lg+) -->
              <div class="hidden lg:inline-flex items-center p-0.5 ml-1 rounded-xl bg-slate-200/80 dark:bg-slate-800 border border-slate-300/70 dark:border-slate-700 shrink-0">
                <button
                  type="button"
                  onclick="AppActions.setAppModule('loans')"
                  class="px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    !isFin
                      ? 'bg-slate-900 text-white dark:bg-teal-600 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }"
                >
                  <i data-lucide="briefcase" class="w-3.5 h-3.5 shrink-0"></i>
                  <span>Empréstimos</span>
                </button>
                <button
                  type="button"
                  onclick="AppActions.setAppModule('finance')"
                  class="px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                    isFin
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }"
                >
                  <i data-lucide="wallet" class="w-3.5 h-3.5 shrink-0"></i>
                  <span>Controle Financeiro</span>
                </button>
              </div>
            </div>

            <!-- Direita: No Mobile apenas "+ Novo" (fora do menu) + Botão Menu ☰ | No Desktop barra completa -->
            <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <!-- Botão "+ Novo" FORA do menu no Mobile (< lg) -->
              <button
                type="button"
                onclick="${isFin ? "AppActions.openFinTxModal(null, 'expense')" : "AppActions.openCreateLoanModal()"}"
                title="${isFin ? 'Novo Lançamento Financeiro' : isPay ? 'Registrar Nova Dívida / Contrato' : 'Cadastrar Novo Empréstimo'}"
                class="lg:hidden h-8 px-3 inline-flex items-center justify-center gap-1 rounded-xl ${accentPrimaryBtn} text-xs font-extrabold shadow-xs cursor-pointer shrink-0"
              >
                <i data-lucide="plus" class="w-3.5 h-3.5 shrink-0"></i>
                <span>${isFin ? 'Lançar' : 'Novo'}</span>
              </button>

              <!-- Botão Menu Hambúrguer no Mobile (< lg) -->
              <button
                type="button"
                onclick="AppActions.toggleMobileMenu(true)"
                title="Abrir Menu"
                class="lg:hidden relative h-8 w-9 inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 cursor-pointer shrink-0"
              >
                <i data-lucide="menu" class="w-4 h-4"></i>
                ${isAdm ? `<span class="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900"></span>` : ''}
              </button>

              <!-- Controles Completos no Desktop (lg+) -->
              <div class="hidden lg:flex items-center gap-1.5">
                ${renderCloudStatusPill()}

                ${isFin ? `
                  <button type="button" onclick="AppActions.openFinAccountModal()" class="h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer shrink-0">
                    <i data-lucide="landmark" class="w-3.5 h-3.5 shrink-0"></i>
                    <span>+ Conta</span>
                  </button>

                  <button type="button" onclick="AppActions.openFinTxModal(null, 'expense')" class="h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-xl ${accentPrimaryBtn} text-xs font-extrabold shadow-xs cursor-pointer shrink-0">
                    <i data-lucide="plus" class="w-3.5 h-3.5 shrink-0"></i>
                    <span>+ Lançamento</span>
                  </button>
                ` : `
                  <button type="button" onclick="AppActions.openCreatePersonModal()" class="h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer shrink-0">
                    <i data-lucide="${isPay ? 'landmark' : 'user-plus'}" class="w-3.5 h-3.5 shrink-0"></i>
                    <span>${isPay ? '+ Banco' : '+ Pessoa'}</span>
                  </button>

                  <button type="button" onclick="AppActions.openCreateLoanModal()" class="h-8 px-3 inline-flex items-center justify-center gap-1.5 rounded-xl ${accentPrimaryBtn} text-xs font-extrabold shadow-xs cursor-pointer shrink-0">
                    <i data-lucide="plus" class="w-3.5 h-3.5 shrink-0"></i>
                    <span>${isPay ? '+ Dívida' : '+ Empréstimo'}</span>
                  </button>
                `}

                <button
                  type="button"
                  onclick="AppActions.openAccountModal()"
                  title="Minha Conta (${escapeHTML(UI.currentUsername)})"
                  class="h-8 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-extrabold cursor-pointer shrink-0"
                >
                  <i data-lucide="${isAdm ? 'shield-check' : 'user'}" class="w-3.5 h-3.5 ${isAdm ? 'text-amber-500' : 'text-teal-600 dark:text-teal-400'} shrink-0"></i>
                  <span class="max-w-[110px] truncate">${escapeHTML(UI.currentUsername)}</span>
                </button>

                <button type="button" onclick="AppActions.toggleDarkMode()" title="Alternar tema Claro/Escuro" class="h-8 w-8 inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
                  <i data-lucide="${UI.darkMode ? 'sun' : 'moon'}" class="w-4 h-4"></i>
                </button>

                <button type="button" onclick="AppActions.logoutAccount()" title="Sair da Conta" class="h-8 px-2.5 inline-flex items-center justify-center gap-1 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-800/70 text-xs font-extrabold cursor-pointer shrink-0">
                  <i data-lucide="log-out" class="w-3.5 h-3.5 shrink-0"></i>
                  <span class="hidden xl:inline">Sair</span>
                </button>
              </div>
            </div>
          </div>

          <!-- FAIXA 2 (SOMENTE MOBILE/TABLET < lg): Seletor Empréstimos ⇄ Financeiro + Controles Contextuais -->
          <div class="w-full max-w-[1760px] mx-auto px-3 sm:px-6 pb-2 flex lg:hidden items-center gap-1.5 flex-nowrap">
            <div class="inline-flex items-center p-0.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 border border-slate-300/70 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onclick="AppActions.setAppModule('loans')"
                class="px-2 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${
                  !isFin
                    ? 'bg-slate-900 text-white dark:bg-teal-600 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }"
              >Empréstimos</button>
              <button
                type="button"
                onclick="AppActions.setAppModule('finance')"
                class="px-2 py-1.5 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${
                  isFin
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400'
                }"
              >Financeiro</button>
            </div>

            ${!isFin ? `
              <div class="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                <button
                  type="button"
                  onclick="AppActions.setPortfolioMode('receivables')"
                  class="px-2 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                    !isPay ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs' : 'text-slate-500'
                  }"
                >Cli</button>
                <button
                  type="button"
                  onclick="AppActions.setPortfolioMode('payables')"
                  class="px-2 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                    isPay ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-2xs' : 'text-slate-500'
                  }"
                >Bco</button>
              </div>

              <select
                onchange="AppActions.setContextPerson(this.value)"
                title="Filtrar visão"
                class="flex-1 min-w-0 h-8 px-2 rounded-xl text-xs font-extrabold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 truncate focus:outline-none cursor-pointer"
              >
                ${entityContextOptionsHTML}
              </select>
            ` : `
              <button
                type="button"
                onclick="AppActions.triggerFinOfxImport()"
                class="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-extrabold text-teal-700 dark:text-teal-300 shrink-0 cursor-pointer"
              >OFX</button>
              <select
                onchange="AppActions.setUI('finSelectedMonth', this.value)"
                title="Mês de referência"
                class="flex-1 min-w-0 h-8 px-2 rounded-xl text-xs font-extrabold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 truncate focus:outline-none cursor-pointer"
              >
                ${computeFinanceOverview(UI.finSelectedMonth).availableMonthsDesc.map((ym) => `<option value="${ym}" ${UI.finSelectedMonth === ym ? 'selected' : ''}>${formatYMShort(ym)}</option>`).join('')}
              </select>
            `}
          </div>
        </div>
      </div>

      <!-- FAIXA 3: BARRA DE ABAS COM SETAS (◀ / ▶) NO DESKTOP + CONTEXTO COMPACTO SEM CORTES -->
      <div class="w-full max-w-[1760px] mx-auto px-2 sm:px-6 xl:px-8 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80">
        <div class="flex-1 min-w-0 flex items-center gap-1">
          <button
            id="nav-tabs-scroll-left"
            type="button"
            onclick="AppActions.scrollNavTabs(-1)"
            title="Rolar abas para o início (esquerda)"
            aria-label="Rolar abas para a esquerda"
            class="hidden items-center justify-center w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 text-xs font-extrabold shrink-0 cursor-pointer transition-opacity"
          >◀</button>

          <div
            id="top-nav-tabs-scroll"
            onscroll="AppActions.onNavTabsScroll()"
            onwheel="AppActions.onNavTabsWheel(event)"
            style="-webkit-overflow-scrolling: touch;"
            class="touch-scroll-x no-scrollbar flex-1 min-w-0 flex items-center gap-0.5 xl:gap-1 overflow-x-auto scroll-smooth"
          >
            ${navTabs.map((t) => {
              const active = UI.activeTab === t.id;
              return `
                <button
                  type="button"
                  data-nav-tab="${t.id}"
                  onclick="AppActions.setTab('${t.id}')"
                  class="shrink-0 inline-flex items-center gap-1.5 px-2.5 xl:px-3.5 py-2 sm:py-2.5 text-[11px] sm:text-xs font-extrabold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? activeTabBorderCls
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }"
                >
                  <i data-lucide="${t.icon}" class="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"></i>
                  <span>${t.label}</span>
                  ${t.badge ? `<span class="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] leading-none">${t.badge}</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>

          <button
            id="nav-tabs-scroll-right"
            type="button"
            onclick="AppActions.scrollNavTabs(1)"
            title="Rolar abas para o final (direita)"
            aria-label="Rolar abas para a direita"
            class="hidden items-center justify-center w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 text-xs font-extrabold shrink-0 cursor-pointer transition-opacity"
          >▶</button>
        </div>

        ${!isFin ? `
          <!-- Controles de Contexto Enxutos do Módulo Empréstimos no Desktop (lg+) -->
          <div class="hidden lg:flex items-center gap-1.5 py-1.5 pl-2.5 border-l border-slate-200/80 dark:border-slate-800 shrink-0">
            <div class="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onclick="AppActions.setPortfolioMode('receivables')"
                class="px-2 py-1 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  !isPay
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }"
              >
                <i data-lucide="users" class="w-3 h-3 shrink-0"></i>
                <span>Clientes</span>
              </button>
              <button
                type="button"
                onclick="AppActions.setPortfolioMode('payables')"
                class="px-2 py-1 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                  isPay
                    ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }"
              >
                <i data-lucide="landmark" class="w-3 h-3 shrink-0"></i>
                <span>Bancos</span>
              </button>
            </div>

            <select
              onchange="AppActions.setContextPerson(this.value)"
              title="Filtrar visão por cliente ou banco"
              class="w-36 xl:w-48 h-7 px-2 rounded-xl text-[11px] font-extrabold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 truncate focus:outline-none focus:ring-2 focus:ring-teal-500 cursor-pointer"
            >
              ${entityContextOptionsHTML}
            </select>
          </div>
        ` : ''}
      </div>
    </header>
    <div id="app-main-spacer" aria-hidden="true"></div>

    <!-- CONTEÚDO PRINCIPAL -->
    <main class="flex-1 w-full max-w-[1760px] mx-auto px-3 sm:px-6 xl:px-8 py-4 sm:py-6 pb-10 space-y-5">
      ${UI.userPasswordNotice ? `
        <div class="p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/45 border border-amber-300 dark:border-amber-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-start gap-3">
            <div class="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5">
              <i data-lucide="key-round" class="w-4 h-4"></i>
            </div>
            <div class="space-y-1 text-xs">
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300 block">
                Aviso de Segurança do Administrador
              </span>
              <p class="font-bold text-slate-900 dark:text-white leading-relaxed">
                ${escapeHTML(UI.userPasswordNotice.adminPasswordNotice || 'Recomendamos que você atualize sua senha de acesso em Minha Conta.')}
              </p>
              ${UI.userPasswordNotice.provisionalPasswordNote ? `
                <p class="text-amber-900 dark:text-amber-200">
                  Senha sugerida / referência registrada: <code class="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 font-extrabold">${escapeHTML(UI.userPasswordNotice.provisionalPasswordNote)}</code>
                </p>
              ` : ''}
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onclick="AppActions.openAccountModal()"
              class="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold shadow-xs cursor-pointer"
            >
              Alterar Minha Senha Agora
            </button>
            <button
              type="button"
              onclick="AppActions.dismissMyPasswordNotice()"
              class="px-3 py-2 rounded-xl bg-white/80 hover:bg-white dark:bg-slate-900 dark:hover:bg-slate-800 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
            >
              Dispensar
            </button>
          </div>
        </div>
      ` : ''}
      ${bodyHTML}
    </main>

    <footer class="w-full max-w-[1760px] mx-auto px-3 sm:px-6 xl:px-8 pt-2 pb-6 text-center text-[11px] font-bold text-slate-400 select-none">
      © 2026 AgiControl • v${APP_VERSION}
    </footer>

    <input id="hidden-json-file" type="file" accept=".json,.vault.json,application/json" onchange="AppActions.handleImportJSON(event)" class="hidden" />
    <input id="hidden-ofx-file" type="file" accept=".ofx,application/x-ofx" onchange="AppActions.handleFinOfxFileSelect(event)" class="hidden" />
    ${renderModals()}
  `;

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }

  root.querySelectorAll('input[type="checkbox"][data-indeterminate]').forEach((chk) => {
    chk.indeterminate = chk.getAttribute('data-indeterminate') === 'true';
  });

  preservedScrollById.forEach((left, id) => {
    const el = document.getElementById(id);
    if (el) el.scrollLeft = left;
  });
  preservedScrollByKeyX.forEach((left, key) => {
    const el = Array.from(root.querySelectorAll('[data-preserve-scroll-x]')).find((n) => n.getAttribute('data-preserve-scroll-x') === key);
    if (el) el.scrollLeft = left;
  });
  preservedScrollByKeyXY.forEach((pos, key) => {
    const el = Array.from(root.querySelectorAll('[data-preserve-scroll-xy]')).find((n) => n.getAttribute('data-preserve-scroll-xy') === key);
    if (el) {
      if (pos.left > 0) el.scrollLeft = pos.left;
      if (pos.top > 0) el.scrollTop = pos.top;
    }
  });
  if (preservedAutoScrollX.size > 0) {
    root.querySelectorAll('.overflow-x-auto, .overflow-auto, .touch-scroll-x').forEach((el, idx) => {
      if (el.id || el.hasAttribute('data-preserve-scroll-x') || el.hasAttribute('data-preserve-scroll-xy')) return;
      const inDialog = Boolean(el.closest('[role="dialog"]'));
      const savedLeft = preservedAutoScrollX.get(`${inDialog ? 'dlg' : 'main'}_${UI.activeTab}_${idx}`);
      if (savedLeft > 0) el.scrollLeft = savedLeft;
    });
  }

  if (preserveFocusInfo) {
    const restoredEl = document.getElementById(preserveFocusInfo.id);
    if (restoredEl) {
      const searchKeyMap = {
        'sched-search-input': 'schedSearch',
        'fin-search-input': 'finSearch',
        'admin-search-input': 'adminSearch'
      };
      const mappedKey = searchKeyMap[preserveFocusInfo.id];
      if (mappedKey && typeof UI[mappedKey] === 'string' && restoredEl.value !== UI[mappedKey]) {
        restoredEl.value = UI[mappedKey];
      }
      try {
        restoredEl.focus({ preventScroll: true });
        if (preserveFocusInfo.selStart !== null && typeof restoredEl.setSelectionRange === 'function') {
          const len = restoredEl.value.length;
          restoredEl.setSelectionRange(
            Math.min(preserveFocusInfo.selStart, len),
            Math.min(preserveFocusInfo.selEnd ?? preserveFocusInfo.selStart, len)
          );
        }
      } catch (ignore) {}
    }
  }

  syncMobileHeaderLayout();
  requestAnimationFrame(() => {
    syncMobileHeaderLayout();
    updateNavTabsScrollArrows();
  });
}

// ============================================================================
// INICIALIZAÇÃO DO SISTEMA (FIREBASE AUTH + FIRESTORE)
// ============================================================================
let appBootstrapped = false;

export async function bootstrap() {
  if (appBootstrapped) return;
  appBootstrapped = true;
  document.documentElement.classList.toggle('dark', UI.darkMode);
  renderApp();

  // Guarda-chuva absoluto: se o Auth/Firestore demorar mais de 7s por bloqueio de rede/SDK,
  // libera a tela de login em vez de prender para sempre na tela de carregamento
  setTimeout(() => {
    if (UI.authInitializing) {
      UI.authInitializing = false;
      if (!session.firestoreUser) {
        UI.vaultUnlocked = false;
        UI.vaultBusy = false;
        UI.vaultError = 'Tempo esgotado ao conectar com o Firebase. Verifique sua internet ou tente entrar novamente.';
      }
      try { renderApp(); } catch (ignore) {}
    }
  }, 7000);

  try {
    initFirebaseEngine();
  } catch (err) {
    console.error('Erro fatal ao iniciar Firebase:', err);
    UI.authInitializing = false;
    UI.vaultError = 'Falha ao inicializar conexão com o Firebase. Verifique sua internet.';
    renderApp();
  }
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  bootstrap();
} else {
  window.addEventListener('DOMContentLoaded', bootstrap);
  window.addEventListener('load', bootstrap);
}
