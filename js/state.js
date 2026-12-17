// ============================================================================
// AgiControl v1.2.0 — Estado Central Compartilhado (UI, Sessão & Ponte de Render)
// ============================================================================
import {
  DEFAULT_PAGE_LIMIT,
  LOCAL_USER_CACHE_PREFIX,
  WELCOME_LOCAL_PREFIX,
  loadInitialThemePreference
} from './config.js?v=1.2.0';
import { getTodayISO } from './utils.js?v=1.2.0';

export function createInitialPortfolioState() {
  return {
    version: 3,
    revision: 0,
    people: [],
    loans: [],
    creditors: [],
    payables: [],
    finance: null,
    updatedAt: new Date().toISOString(),
    lastAction: 'Carteira inicial vazia'
  };
}

export const UI = {
  darkMode: loadInitialThemePreference(),
  appModule: 'loans', // 'loans' (Empréstimos) | 'finance' (Controle Financeiro)
  portfolioMode: 'receivables', // 'receivables' (Clientes - A Receber) | 'payables' (Meus Bancos - A Pagar)
  mobileMenuOpen: false,
  activeTab: 'dashboard', // Empréstimos: 'dashboard'|'clients'|'schedule'|'reports'|'simulator' | Financeiro: 'fin_dash'|'fin_tx'|'fin_accounts'|'fin_budget'|'fin_categories'|'fin_reports' | Globais: 'backup'|'admin'|'cloud'
  contextPersonId: 'all', // 'all' ou id de um cliente
  contextCreditorId: 'all', // 'all' ou id de um banco/credor
  todayISO: getTodayISO(),
  hoveredChartYm: null,

  // Autenticação Multi-Usuários Firebase & Controle de Permissão (user vs admin)
  authInitializing: true,
  vaultUnlocked: false,
  authMode: 'login', // 'login' | 'register' | 'reset'
  currentUserUid: '',
  currentUsername: '',
  currentUserEmail: '',
  hasRecoveryEmail: false,
  currentUserRole: 'user', // 'user' | 'admin'
  vaultBusy: false,
  vaultError: '',
  vaultNotice: '',
  vaultShowPass: false,
  accountModalOpen: false,
  accountBusy: false,
  accountMsg: null, // { type: 'ok'|'error', text: '' }
  userPasswordNotice: null, // { mustChangePassword, provisionalPasswordNote, adminPasswordNotice, updatedAt, by }

  // Tela de Boas-Vindas & Apresentação em Múltiplas Etapas (Onboarding)
  welcomeModalOpen: false,
  welcomeStep: 0, // 0: Visão Geral | 1: Empréstimos | 2: Controle Financeiro | 3: Por Onde Começar
  welcomeSelectedModule: 'loans', // 'loans' | 'finance'
  welcomeDontShowAgain: false,
  welcomeBusy: false,

  // Aba Painel Administrador (Exclusiva Admin)
  adminUsersList: [],
  adminUsersLoaded: false,
  adminUsersLoading: false,
  adminUsersError: '',
  adminLastLoadedAt: '',
  adminSearch: '',
  adminRoleFilter: 'all', // 'all' | 'admin' | 'user' | 'notice'
  adminActionBusyUid: '',
  adminPasswordModal: null, // { uid, username, mustChangePassword, provisionalPasswordNote, adminPasswordNotice, busy, error }
  adminDeleteUserModal: null, // { uid, username, role, peopleCount, loansCount, creditorsCount, payablesCount, busy, error }

  // Aba Clientes/Bancos e Contratos
  clientsSelectedPersonId: '',
  selectedCreditorId: '',
  clientsSubView: 'contracts', // 'contracts' | 'monthly'

  // Aba Cronograma Geral
  schedStatus: 'all', // 'all' | 'paid' | 'upcoming' | 'today' | 'overdue'
  schedPerson: 'all',
  schedCreditor: 'all',
  schedYear: 'all',
  schedSearch: '',
  schedRenderLimit: DEFAULT_PAGE_LIMIT,

  // Aba Relatórios (Clientes ou Meus Bancos)
  reportPersonId: '',
  reportCreditorId: 'all',
  reportLoanScope: 'all', // 'all' | 'open' | loanId específico
  reportDetailMode: 'full', // 'full' (Completo) | 'receipt' (Comprovante Pagos + Resumo) | 'compact' (Resumo Enxuto)
  reportGroupingMode: 'detailed', // 'detailed' (Parcela por Contrato) | 'grouped' (Agrupado por Data / Total do Dia)

  // Aba Simulador Price / Parcela Fixa
  simMode: 'price', // 'price' (por Taxa % a.m.) | 'fixed' (por Parcela Fixa Manual)
  simName: 'Novo Empréstimo',
  simPrincipal: 10000,
  simRate: 4.23,
  simFixedPmt: 914,
  simMonths: 15,
  simStartDate: '2027-01-10',

  // Sincronização na Nuvem
  syncMode: 'none', // 'firebase' | 'local'
  syncStatus: 'connecting', // 'connecting' | 'synced' | 'saving' | 'error' | 'conflict'
  syncMessage: 'Conectando...',
  lastSyncedTime: '',
  lastStorageBytes: 0,
  lastStorageChunks: 0,

  // Recolhimento dinâmico das duas primeiras linhas do cabeçalho no mobile ao rolar para baixo
  mobileHeaderCollapsed: false,

  // Estado do Módulo Controle Financeiro (100% independente de Empréstimos)
  finSelectedMonth: getTodayISO().slice(0, 7),
  finTxMonthFilter: 'all', // 'all' ou 'YYYY-MM'
  finAccountFilter: 'all', // 'all' ou id da conta corrente
  finKindFilter: 'all',    // 'all' | 'income' | 'expense' | 'transfer'
  finStatusFilter: 'all',  // 'all' | 'paid' | 'pending'
  finCategoryFilter: 'all',
  finSearch: '',
  finTxRenderLimit: DEFAULT_PAGE_LIMIT,
  finSelectedTxIds: [],
  finBudgetMonth: getTodayISO().slice(0, 7),
  finReportPeriodMode: 'month', // 'month' | 'year' | 'all'
  finReportMonth: getTodayISO().slice(0, 7),
  finReportYear: getTodayISO().slice(0, 4),
  finReportAccountScope: 'budget_only', // 'budget_only' | 'all_accounts' | accountId específico
  finHoveredPieSlice: null, // { kind: 'income'|'expense', name: '', amount: 0, pct: 0 }

  // Modais do Controle Financeiro
  finTxModal: null,        // { mode: 'create'|'edit', data: {...} }
  finAccountModal: null,   // { mode: 'create'|'edit', data: {...} }
  finTransferModal: null,  // { data: {...} }
  finCategoryModal: null,  // { mode: 'create'|'edit', data: {...} }
  finFixedModal: null,     // { mode: 'create'|'edit', ym: '', data: {...} }
  finOfxModal: null,       // { fileName, bankName, accountId, hideDuplicates: true, items: [...] }
  finWidgetsModalOpen: false,

  // Modais
  personModal: null,       // { mode: 'create'|'edit', data: {...} }
  loanModal: null,         // { mode: 'create'|'edit', data: {...} }
  paymentModal: null,      // { mode: 'single'|'batch', title, subtitle, items: [{loanId, instId, label, amount}], total, dueDate, isPaid, receivedDate, note }
  editInstModal: null,     // { loanId, instId, loanName, personName, number, totalCount, dueDate, amount, note }
  cloudModalOpen: false,
  vaultPasswordModal: null, // { mode: 'decrypt_import' | 'encrypt_export', envelope: {...} | null, filename: '', error: '', busy: false }
  confirmModal: null,      // { title, message, confirmLabel, onConfirm }

  toast: null
};

export const session = {
  appState: createInitialPortfolioState(),
  firebaseApp: null,
  firestoreDb: null,
  firestoreAuth: null,
  firestoreUser: null,
  firestorePortfolioRef: null,
  firestoreUserDocRef: null,
  portfolioUnsubscribe: null,
  userRoleUnsubscribe: null,
  isSavingInProgress: false,
  pendingSaveQueue: null,
  remoteSyncConfirmed: false,
  lastKnownRemoteRevision: 0,
  pendingRegistrationUsername: '',
  isModalSubmitting: false,
  searchDebounceTimer: null
};

let registeredRenderFn = null;
let registeredAuthFallbackFn = null;

export function registerRenderCallback(renderFn, authFallbackFn = null) {
  registeredRenderFn = renderFn;
  if (typeof authFallbackFn === 'function') {
    registeredAuthFallbackFn = authFallbackFn;
  }
}

export function triggerRender() {
  if (typeof registeredRenderFn === 'function') {
    registeredRenderFn();
  }
}

export function renderAuthFallbackHTML() {
  return typeof registeredAuthFallbackFn === 'function' ? registeredAuthFallbackFn() : '';
}

export function refreshTodayISOIfChanged(shouldRender = false) {
  const nowISO = getTodayISO();
  if (UI.todayISO !== nowISO) {
    UI.todayISO = nowISO;
    if (shouldRender) {
      try { triggerRender(); } catch (ignore) {}
    }
    return true;
  }
  return false;
}

export async function withModalSubmitLock(asyncFn) {
  if (session.isModalSubmitting) return;
  session.isModalSubmitting = true;
  try {
    await asyncFn();
  } finally {
    session.isModalSubmitting = false;
  }
}

export function clearFinanceTxSelection() {
  if (Array.isArray(UI.finSelectedTxIds) && UI.finSelectedTxIds.length > 0) {
    UI.finSelectedTxIds = [];
  }
}

export function isCurrentUserAdmin() {
  return Boolean(UI.vaultUnlocked && UI.currentUserRole === 'admin');
}
export function isFinanceModule() {
  return UI.appModule === 'finance';
}
export function isPayablesMode() {
  return UI.portfolioMode === 'payables';
}
export function getActiveContextEntityId() {
  return isPayablesMode() ? UI.contextCreditorId : UI.contextPersonId;
}

export function getCurrentScrollY() {
  return Math.max(
    0,
    window.scrollY ||
      window.pageYOffset ||
      (document.documentElement ? document.documentElement.scrollTop : 0) ||
      (document.body ? document.body.scrollTop : 0) ||
      0
  );
}

let lastMobileScrollY = getCurrentScrollY();
let minScrollYWhileOpen = lastMobileScrollY;
let maxScrollYWhileCollapsed = lastMobileScrollY;
let mobileHeaderLockUntil = 0;
let mobileScrollTicking = false;

export function applyMobileHeaderCollapseDOM(collapsed) {
  const topRows = document.getElementById('mobile-collapsible-top-rows');
  if (!topRows) return;
  topRows.classList.toggle('is-collapsed', collapsed);
}

export function setMobileHeaderCollapsed(nextCollapsed, currentY = getCurrentScrollY()) {
  if (UI.mobileHeaderCollapsed === nextCollapsed) return;
  UI.mobileHeaderCollapsed = nextCollapsed;
  minScrollYWhileOpen = currentY;
  maxScrollYWhileCollapsed = currentY;
  // Bloqueia oscilações involuntárias de scroll durante os 380ms da transição suave em CSS
  mobileHeaderLockUntil = performance.now() + 380;
  applyMobileHeaderCollapseDOM(nextCollapsed);
}

export function updateMobileHeaderOnScroll() {
  const currentY = getCurrentScrollY();

  // Aplica apenas no layout mobile/tablet (< 1024px)
  if (window.innerWidth >= 1024) {
    if (UI.mobileHeaderCollapsed) {
      setMobileHeaderCollapsed(false, currentY);
    }
    lastMobileScrollY = currentY;
    minScrollYWhileOpen = currentY;
    maxScrollYWhileCollapsed = currentY;
    return;
  }

  const now = performance.now();
  const stepDelta = currentY - lastMobileScrollY;
  lastMobileScrollY = currentY;

  // Durante a transição de altura do header, apenas sincroniza as referências para evitar efeito sanfona/piscada
  if (now < mobileHeaderLockUntil) {
    minScrollYWhileOpen = currentY;
    maxScrollYWhileCollapsed = currentY;
    return;
  }

  // No topo da página, sempre exibe as duas primeiras linhas completas
  if (currentY <= 20) {
    if (UI.mobileHeaderCollapsed) {
      setMobileHeaderCollapsed(false, currentY);
    } else {
      minScrollYWhileOpen = currentY;
    }
    return;
  }

  const docEl = document.documentElement;
  const maxScroll = Math.max(0, (docEl ? docEl.scrollHeight : 0) - window.innerHeight);

  // Ignora o repique elástico (overscroll bounce) ao bater no final da página no iOS/Android
  if (maxScroll > 0 && currentY >= maxScroll - 8 && stepDelta < 0) {
    return;
  }

  if (!UI.mobileHeaderCollapsed) {
    // Rastreia o menor Y (ponto mais alto) atingido enquanto aberto
    if (currentY < minScrollYWhileOpen) {
      minScrollYWhileOpen = currentY;
    }
    const downDistance = currentY - minScrollYWhileOpen;
    // Histerese progressiva: recolhe apenas após um gesto intencional de descida (>= 44px e além de 68px do topo)
    if (downDistance >= 44 && currentY > 68 && maxScroll > 160) {
      setMobileHeaderCollapsed(true, currentY);
    }
  } else {
    // Rastreia o maior Y (ponto mais baixo) atingido enquanto recolhido
    if (currentY > maxScrollYWhileCollapsed) {
      maxScrollYWhileCollapsed = currentY;
    }
    const upDistance = maxScrollYWhileCollapsed - currentY;
    // Reexibe com suavidade após gesto intencional de subida (>= 28px)
    if (upDistance >= 28) {
      setMobileHeaderCollapsed(false, currentY);
    }
  }
}


export function updateNavTabsScrollArrows() {
  const scroller = document.getElementById('top-nav-tabs-scroll');
  const leftBtn = document.getElementById('nav-tabs-scroll-left');
  const rightBtn = document.getElementById('nav-tabs-scroll-right');
  if (!scroller || !leftBtn || !rightBtn) return;

  const maxScrollLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
  const hasOverflow = maxScrollLeft > 4;
  const canLeft = hasOverflow && scroller.scrollLeft > 4;
  const canRight = hasOverflow && scroller.scrollLeft < maxScrollLeft - 4;

  leftBtn.classList.toggle('lg:inline-flex', hasOverflow);
  rightBtn.classList.toggle('lg:inline-flex', hasOverflow);

  leftBtn.disabled = !canLeft;
  rightBtn.disabled = !canRight;
  leftBtn.classList.toggle('opacity-30', !canLeft);
  leftBtn.classList.toggle('pointer-events-none', !canLeft);
  rightBtn.classList.toggle('opacity-30', !canRight);
  rightBtn.classList.toggle('pointer-events-none', !canRight);
}

export function copyTextToClipboard(text, successMsg = 'Copiado para a área de transferência!') {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  try {
    document.execCommand('copy');
    showToast(successMsg, 'success');
  } catch {
    showToast('Não foi possível copiar automaticamente.', 'error');
  }
  document.body.removeChild(ta);
}

let toastTimer = null;
export function showToast(message, type = 'success') {
  UI.toast = { message, type };
  triggerRender();
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    UI.toast = null;
    triggerRender();
  }, 3800);
}

export function saveUserLocalCache(uid, state) {
  if (!uid) return;
  try {
    localStorage.setItem(`${LOCAL_USER_CACHE_PREFIX}${uid}`, JSON.stringify(state));
  } catch (ignore) {}
}

export function saveWelcomeDismissedLocal(uid, dismissed = true) {
  if (!uid) return;
  try {
    if (dismissed) {
      localStorage.setItem(`${WELCOME_LOCAL_PREFIX}${uid}`, '1');
    } else {
      localStorage.removeItem(`${WELCOME_LOCAL_PREFIX}${uid}`);
    }
  } catch (ignore) {}
}

export function loadWelcomeDismissedLocal(uid) {
  if (!uid) return false;
  try {
    return localStorage.getItem(`${WELCOME_LOCAL_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function removeUserLocalCache(uid) {
  if (!uid) return;
  try {
    localStorage.removeItem(`${LOCAL_USER_CACHE_PREFIX}${uid}`);
    localStorage.removeItem(`${WELCOME_LOCAL_PREFIX}${uid}`);
  } catch (ignore) {}
}
