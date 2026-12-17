// ============================================================================
// AgiControl v1.2.0 — Controlador de Ações da Interface (window.AppActions)
// ============================================================================
import {
  COLOR_THEMES,
  FIN_WIDGET_CATALOG,
  THEME_LOCAL_KEY,
  DEFAULT_PAGE_LIMIT,
  USERNAME_INTERNAL_DOMAIN
} from './config.js?v=1.2.0';
import {
  getTodayISO,
  generateId,
  sanitizeSafeId,
  round2,
  sanitizeMoney,
  isValidCalendarISO,
  isValidRealEmail,
  formatBRL,
  formatPct,
  formatDateBR,
  formatYMShort,
  formatDateTimeBR,
  addMonthsToYM,
  buildDueDateFromStart,
  escapeHTML,
  cleanPhoneDigits,
  calculateImplicitRate,
  calculatePricePMT,
  calculatePricePV,
  calculatePriceN,
  escapeCSVCell,
  normalizeUsernameSlug,
  usernameToFirebaseEmail,
  decodeOFXArrayBuffer,
  isEncryptedVaultEnvelope
} from './utils.js?v=1.2.0';
import {
  UI,
  session,
  createInitialPortfolioState,
  triggerRender,
  clearFinanceTxSelection,
  isCurrentUserAdmin,
  isPayablesMode,
  getActiveContextEntityId,
  updateNavTabsScrollArrows,
  copyTextToClipboard,
  showToast,
  saveUserLocalCache,
  saveWelcomeDismissedLocal,
  removeUserLocalCache
} from './state.js?v=1.2.0';
import {
  normalizeOrMigrateState,
  encryptStateToEnvelope,
  decryptEnvelopeToState,
  ensureValidSelections,
  computePortfolio,
  computeSimulator
} from './engine-loans.js?v=1.2.0';
import {
  createDefaultFinanceState,
  normalizeFinanceState,
  ensureFinanceSeededOnAccess,
  evaluateTransferPairCandidate,
  getTxSubTypeLabel,
  parseOFXFileContent,
  computeFinanceOverview
} from './engine-finance.js?v=1.2.0';
import {
  buildClientReportData,
  generateWhatsAppReportText,
  renderStatementDocumentHTML,
  generateVectorClientPDF,
  buildFinanceReportPayload,
  generateVectorFinanceReportPDF,
  renderFinanceReportPrintFallbackHTML
} from './pdf-reports.js?v=1.2.0';
import {
  cleanupFirestoreSubscriptions,
  mapFirebaseAuthError,
  withTimeout,
  canonicalUsernameKey,
  syncUsernameDirectoryIndex,
  resolveLoginEmailCandidates,
  deleteUsernameDirectoryIndexQuietly,
  readPortfolioFromFirestore,
  deletePortfolioAndChunks,
  promoteCurrentUserToAdminWithSecret,
  persistState,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyBeforeUpdateEmail,
  signOut,
  updatePassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  collection,
  getDocs,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField
} from './firebase-sync.js?v=1.2.0';

export const AppActions = {
  setTab(tab) {
    clearFinanceTxSelection();
    if ((tab === 'cloud' || tab === 'admin') && !isCurrentUserAdmin()) {
      showToast('Acesso restrito ao Administrador.', 'error');
      return;
    }
    UI.activeTab = tab;
    UI.mobileMenuOpen = false;
    triggerRender();
    if (tab === 'admin' && isCurrentUserAdmin() && !UI.adminUsersLoaded && !UI.adminUsersLoading) {
      window.AppActions.loadAdminUsersDirectory(false);
    }
    requestAnimationFrame(() => {
      const activeBtn = document.querySelector(`[data-nav-tab="${tab}"]`);
      const scroller = document.getElementById('top-nav-tabs-scroll');
      if (activeBtn && scroller) {
        const targetCenter = activeBtn.offsetLeft - (scroller.clientWidth / 2) + (activeBtn.offsetWidth / 2);
        const maxLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
        scroller.scrollTo({ left: Math.max(0, Math.min(maxLeft, targetCenter)), behavior: 'smooth' });
        setTimeout(updateNavTabsScrollArrows, 220);
      }
      updateNavTabsScrollArrows();
    });
  },

  scrollNavTabs(direction = 1) {
    const scroller = document.getElementById('top-nav-tabs-scroll');
    if (!scroller) return;
    const stepPx = Math.max(220, Math.round(scroller.clientWidth * 0.55));
    const maxLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const nextLeft = Math.max(0, Math.min(maxLeft, scroller.scrollLeft + (Number(direction) >= 0 ? stepPx : -stepPx)));
    scroller.scrollTo({ left: nextLeft, behavior: 'smooth' });
    setTimeout(updateNavTabsScrollArrows, 240);
  },

  onNavTabsWheel(event) {
    const scroller = document.getElementById('top-nav-tabs-scroll');
    if (!scroller) return;
    const maxLeft = scroller.scrollWidth - scroller.clientWidth;
    if (maxLeft <= 4) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      event.preventDefault();
      scroller.scrollLeft += event.deltaY;
      updateNavTabsScrollArrows();
    }
  },

  onNavTabsScroll() {
    updateNavTabsScrollArrows();
  },

  setPortfolioMode(mode) {
    const nextMode = mode === 'payables' ? 'payables' : 'receivables';
    if (UI.portfolioMode === nextMode) return;
    UI.portfolioMode = nextMode;
    UI.hoveredChartYm = null;
    UI.reportLoanScope = 'all';
    UI.schedStatus = 'all';
    UI.schedSearch = '';
    UI.schedRenderLimit = DEFAULT_PAGE_LIMIT;
    ensureValidSelections();
    triggerRender();
  },

  toggleMobileMenu(openVal = null) {
    UI.mobileMenuOpen = openVal === null ? !UI.mobileMenuOpen : Boolean(openVal);
    triggerRender();
  },

  setContextPerson(entityId) {
    if (isPayablesMode()) {
      UI.contextCreditorId = entityId;
      if (entityId !== 'all') {
        UI.selectedCreditorId = entityId;
        UI.schedCreditor = entityId;
        UI.reportCreditorId = entityId;
      } else {
        UI.schedCreditor = 'all';
        UI.reportCreditorId = 'all';
      }
    } else {
      UI.contextPersonId = entityId;
      if (entityId !== 'all') {
        UI.clientsSelectedPersonId = entityId;
        UI.schedPerson = entityId;
        UI.reportPersonId = entityId;
      } else {
        UI.schedPerson = 'all';
      }
    }
    triggerRender();
  },

  toggleDarkMode() {
    UI.darkMode = !UI.darkMode;
    try {
      localStorage.setItem(THEME_LOCAL_KEY, UI.darkMode ? 'dark' : 'light');
    } catch (ignore) {}
    document.documentElement.classList.toggle('dark', UI.darkMode);
    triggerRender();
  },

  setUI(key, value) {
    if (key && String(key).startsWith('fin') && key !== 'finSelectedTxIds') {
      clearFinanceTxSelection();
    }
    if (['schedStatus', 'schedPerson', 'schedCreditor', 'schedYear', 'schedSearch'].includes(key)) {
      UI.schedRenderLimit = DEFAULT_PAGE_LIMIT;
    }
    if (['finSelectedMonth', 'finTxMonthFilter', 'finAccountFilter', 'finKindFilter', 'finStatusFilter', 'finCategoryFilter', 'finSearch'].includes(key)) {
      UI.finTxRenderLimit = DEFAULT_PAGE_LIMIT;
    }
    UI[key] = value;
    triggerRender();
  },

  setSearchUI(key, value) {
    if (key === 'finSearch') {
      clearFinanceTxSelection();
      UI.finTxRenderLimit = DEFAULT_PAGE_LIMIT;
    } else if (key === 'schedSearch') {
      UI.schedRenderLimit = DEFAULT_PAGE_LIMIT;
    }
    UI[key] = value;
    if (session.searchDebounceTimer) clearTimeout(session.searchDebounceTimer);
    session.searchDebounceTimer = setTimeout(() => {
      session.searchDebounceTimer = null;
      triggerRender();
    }, 160);
  },

  showMoreSchedRows(step = DEFAULT_PAGE_LIMIT) {
    UI.schedRenderLimit = step === 'all' ? 999999 : (Number(UI.schedRenderLimit) || DEFAULT_PAGE_LIMIT) + (Number(step) || DEFAULT_PAGE_LIMIT);
    triggerRender();
  },

  showMoreFinTxRows(step = DEFAULT_PAGE_LIMIT) {
    UI.finTxRenderLimit = step === 'all' ? 999999 : (Number(UI.finTxRenderLimit) || DEFAULT_PAGE_LIMIT) + (Number(step) || DEFAULT_PAGE_LIMIT);
    triggerRender();
  },

  inspectChartMonth(ym) {
    if (UI.hoveredChartYm === ym) return;
    UI.hoveredChartYm = ym;

    const isPay = isPayablesMode();
    const portfolio = computePortfolio(getActiveContextEntityId(), UI.portfolioMode);
    const m = portfolio.monthlyChart.find((c) => c.ym === ym);
    if (!m) return;

    const infoBox = document.getElementById('chart-inspected-box');
    if (infoBox) {
      infoBox.innerHTML = `
        <div class="flex items-center gap-2.5">
          <span class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-extrabold">${formatYMShort(m.ym)}</span>
          <span class="text-sm font-extrabold text-slate-900 dark:text-white">${formatBRL(m.total)}</span>
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <span class="text-emerald-600 dark:text-emerald-400 font-bold">Pago: ${formatBRL(m.paid)}</span>
          <span class="${isPay ? 'text-indigo-600 dark:text-indigo-400' : 'text-teal-600 dark:text-teal-400'} font-bold">${isPay ? 'A Pagar' : 'Aberto'}: ${formatBRL(m.pending)}</span>
          ${isPay ? `<span class="text-slate-500 dark:text-slate-400 font-semibold">Amort.: ${formatBRL(m.amortization)} • Juros: ${formatBRL(m.interest)}</span>` : ''}
          ${m.overdue > 0 ? `<span class="text-rose-600 font-bold">Atrasado: ${formatBRL(m.overdue)}</span>` : ''}
        </div>
      `;
    }

    document.querySelectorAll('[data-chart-bar-ym]').forEach((el) => {
      const isTarget = el.getAttribute('data-chart-bar-ym') === ym;
      el.classList.toggle('ring-2', isTarget);
      el.classList.toggle(isPay ? 'ring-indigo-500' : 'ring-teal-500', isTarget);
      el.classList.toggle('scale-[1.04]', isTarget);
    });
  },

  openPersonQuickView(entityId) {
    if (isPayablesMode()) {
      UI.selectedCreditorId = entityId;
    } else {
      UI.clientsSelectedPersonId = entityId;
    }
    UI.activeTab = 'clients';
    triggerRender();
  },

  openPersonReport(entityId) {
    if (isPayablesMode()) {
      UI.reportCreditorId = entityId || 'all';
    } else {
      UI.reportPersonId = entityId;
    }
    UI.reportLoanScope = 'all';
    UI.activeTab = 'reports';
    triggerRender();
  },

  // --- GERENCIAMENTO DE CLIENTES OU BANCOS/CREDORES ---
  openCreatePersonModal(modeOverride = null) {
    const isPay = (modeOverride || UI.portfolioMode) === 'payables';
    const list = isPay ? (session.appState.creditors || []) : (session.appState.people || []);
    const colors = Object.keys(COLOR_THEMES);
    const nextColor = isPay
      ? (['indigo', 'blue', 'amber', 'teal', 'rose', 'emerald'][list.length % 6])
      : colors[list.length % colors.length];
    UI.mobileMenuOpen = false;
    UI.personModal = {
      mode: 'create',
      flowType: isPay ? 'payable' : 'receivable',
      data: { id: '', name: '', phone: '', document: '', color: nextColor, notes: '' }
    };
    triggerRender();
  },

  openEditPersonModal(entityId) {
    const isPay = isPayablesMode();
    const list = isPay ? (session.appState.creditors || []) : (session.appState.people || []);
    const p = list.find((x) => x.id === entityId);
    if (!p) return;
    UI.personModal = {
      mode: 'edit',
      flowType: isPay ? 'payable' : 'receivable',
      data: { ...p }
    };
    triggerRender();
  },

  closePersonModal() {
    UI.personModal = null;
    triggerRender();
  },

  async submitPersonModal(e) {
    e.preventDefault();
    if (!UI.personModal) return;
    const isPay = UI.personModal.flowType === 'payable';
    const name = (document.getElementById('pm-name')?.value || '').trim();
    const phone = (document.getElementById('pm-phone')?.value || '').trim();
    const documentVal = (document.getElementById('pm-doc')?.value || '').trim();
    const color = document.getElementById('pm-color')?.value || (isPay ? 'indigo' : 'teal');
    const notes = (document.getElementById('pm-notes')?.value || '').trim();

    if (!name) {
      showToast(isPay ? 'Informe o nome do banco ou instituição.' : 'Informe o nome da pessoa/cliente.', 'error');
      return;
    }

    const isCreate = UI.personModal.mode === 'create';
    const prefix = isPay ? 'bank_' : 'p_';
    const entityId = isCreate ? generateId(prefix) : sanitizeSafeId(UI.personModal.data.id, prefix);
    const entityObj = {
      id: entityId,
      name,
      phone,
      document: documentVal,
      color,
      notes,
      createdAt: UI.personModal.data.createdAt || new Date().toISOString()
    };

    UI.personModal = null;

    if (isPay) {
      const curCreds = session.appState.creditors || [];
      const nextCreditors = isCreate
        ? [...curCreds, entityObj]
        : curCreds.map((c) => (c.id === entityId ? entityObj : c));
      UI.selectedCreditorId = entityId;
      UI.reportCreditorId = entityId;
      await persistState(
        { ...session.appState, creditors: nextCreditors },
        isCreate ? `Novo banco/credor "${name}" cadastrado` : `Banco "${name}" atualizado`,
        isCreate ? `Banco "${name}" adicionado em Meus Bancos!` : `Dados de "${name}" atualizados!`
      );
    } else {
      const nextPeople = isCreate
        ? [...session.appState.people, entityObj]
        : session.appState.people.map((p) => (p.id === entityId ? entityObj : p));
      UI.clientsSelectedPersonId = entityId;
      UI.reportPersonId = entityId;
      await persistState(
        { ...session.appState, people: nextPeople },
        isCreate ? `Novo cliente "${name}" cadastrado` : `Cadastro de "${name}" atualizado`,
        isCreate ? `Cliente "${name}" adicionado à carteira!` : `Dados de "${name}" atualizados!`
      );
    }
  },

  confirmDeletePerson(entityId) {
    const isPay = isPayablesMode();
    const list = isPay ? (session.appState.creditors || []) : (session.appState.people || []);
    const loansList = isPay ? (session.appState.payables || []) : (session.appState.loans || []);
    const entity = list.find((p) => p.id === entityId);
    if (!entity) return;
    const linkedCount = loansList.filter((l) => l.personId === entityId).length;
    const noun = isPay ? 'banco/credor' : 'cliente';

    UI.confirmModal = {
      title: `Excluir ${noun} "${entity.name}"?`,
      message: linkedCount > 0
        ? `Atenção: "${entity.name}" possui ${linkedCount} contrato(s) cadastrado(s). Excluir este registro removerá também os contratos e parcelas vinculados a ele.`
        : `Deseja remover "${entity.name}"?`,
      confirmLabel: `Sim, excluir ${isPay ? 'banco' : 'cliente'}`,
      onConfirm: async () => {
        UI.confirmModal = null;
        if (isPay) {
          const nextCreds = (session.appState.creditors || []).filter((c) => c.id !== entityId);
          const nextPayables = (session.appState.payables || []).filter((l) => l.personId !== entityId);
          await persistState(
            { ...session.appState, creditors: nextCreds, payables: nextPayables },
            `Banco "${entity.name}" removido`,
            `Banco "${entity.name}" removido.`
          );
        } else {
          const nextPeople = session.appState.people.filter((p) => p.id !== entityId);
          const nextLoans = session.appState.loans.filter((l) => l.personId !== entityId);
          await persistState(
            { ...session.appState, people: nextPeople, loans: nextLoans },
            `Cliente "${entity.name}" removido da carteira`,
            `Cliente "${entity.name}" removido.`
          );
        }
      }
    };
    triggerRender();
  },

  // --- GERENCIAMENTO DE EMPRÉSTIMOS (A RECEBER OU A PAGAR) ---
  openCreateLoanModal(defaultEntityId = null, prefill = null, modeOverride = null) {
    const targetMode = modeOverride || UI.portfolioMode || 'receivables';
    if (modeOverride && UI.portfolioMode !== modeOverride) {
      UI.portfolioMode = modeOverride;
    }
    const isPay = targetMode === 'payables';
    const entities = isPay ? (session.appState.creditors || []) : (session.appState.people || []);
    const contracts = isPay ? (session.appState.payables || []) : (session.appState.loans || []);
    const ctxId = isPay ? UI.contextCreditorId : UI.contextPersonId;
    const selId = isPay ? UI.selectedCreditorId : UI.clientsSelectedPersonId;

    const targetEntity =
      defaultEntityId ||
      (ctxId !== 'all' ? ctxId : (selId || entities[0]?.id || '__new__'));

    const colors = Object.keys(COLOR_THEMES);
    const nextColor = isPay
      ? (['indigo', 'blue', 'amber', 'rose', 'teal', 'emerald'][contracts.length % 6])
      : colors[contracts.length % colors.length];

    const baseData = prefill ? { ...prefill, personId: entities.length > 0 ? targetEntity : '__new__' } : {
      personId: entities.length > 0 ? targetEntity : '__new__',
      newPersonName: '',
      newPersonPhone: '',
      name: isPay
        ? `Contrato ${contracts.filter((l) => l.personId === targetEntity).length + 1}`
        : `Empréstimo ${contracts.filter((l) => l.personId === targetEntity).length + 1}`,
      principal: isPay ? 10000 : 3000,
      installmentValue: isPay ? 580 : 360,
      installmentsCount: isPay ? 24 : 10,
      startDate: UI.todayISO,
      color: nextColor,
      notes: ''
    };

    const initialRate = baseData.interestRate !== undefined && baseData.interestRate !== ''
      ? round2(baseData.interestRate)
      : round2(calculateImplicitRate(baseData.principal, baseData.installmentValue, baseData.installmentsCount));

    UI.mobileMenuOpen = false;
    UI.loanModal = {
      mode: 'create',
      flowType: isPay ? 'payable' : 'receivable',
      lastEditedHistory: prefill && prefill.interestRate !== undefined ? ['pv', 'n', 'rate'] : ['pv', 'pmt', 'n'],
      autoCalculatedField: prefill && prefill.interestRate !== undefined ? 'pmt' : 'rate',
      lockedField: null,
      data: {
        ...baseData,
        interestRate: initialRate
      }
    };
    triggerRender();
  },

  openEditLoanModal(loanId) {
    const isPay = isPayablesMode();
    const portfolio = computePortfolio('all', UI.portfolioMode);
    const loan = portfolio.allLoans.find((l) => l.id === loanId);
    if (!loan) return;
    const pmtRounded = round2(Number(loan.installmentValue) || loan.avgPmt);
    const calcRate = round2(calculateImplicitRate(loan.principal, pmtRounded, loan.installmentsCount));

    UI.loanModal = {
      mode: 'edit',
      flowType: isPay ? 'payable' : 'receivable',
      lastEditedHistory: ['pv', 'pmt', 'n'],
      autoCalculatedField: 'rate',
      lockedField: null,
      data: {
        id: loan.id,
        personId: loan.personId,
        newPersonName: '',
        newPersonPhone: '',
        name: loan.name,
        principal: loan.principal,
        installmentValue: pmtRounded,
        installmentsCount: loan.installmentsCount,
        interestRate: calcRate,
        startDate: loan.installments[0]?.dueDate || loan.startDate || '2026-04-10',
        color: loan.color || (isPay ? 'indigo' : 'teal'),
        notes: loan.notes || ''
      }
    };
    triggerRender();
  },

  closeLoanModal() {
    UI.loanModal = null;
    triggerRender();
  },

  onLoanModalPersonSelectChange(val) {
    if (!UI.loanModal) return;
    UI.loanModal.data.personId = val;
    const box = document.getElementById('lm-new-person-fields');
    if (box) box.classList.toggle('hidden', val !== '__new__');
  },

  toggleLoanFieldTarget(fieldKey) {
    if (!UI.loanModal) return;
    UI.loanModal.lockedField = UI.loanModal.lockedField === fieldKey ? null : fieldKey;
    UI.loanModal.autoCalculatedField = UI.loanModal.lockedField || UI.loanModal.autoCalculatedField;
    window.AppActions.refreshLoanModalBadgesAndSummary();
  },

  onLoanFinancialInput(changedField) {
    if (!UI.loanModal) return;
    const elPV = document.getElementById('lm-principal');
    const elPMT = document.getElementById('lm-pmt');
    const elN = document.getElementById('lm-count');
    const elRate = document.getElementById('lm-rate');
    if (!elPV || !elPMT || !elN || !elRate) return;

    if (UI.loanModal.lockedField === changedField) {
      UI.loanModal.lockedField = null;
    }

    const hist = (UI.loanModal.lastEditedHistory || []).filter((f) => f !== changedField);
    hist.push(changedField);
    UI.loanModal.lastEditedHistory = hist;

    const rawPV = elPV.value.trim();
    const rawPMT = elPMT.value.trim();
    const rawN = elN.value.trim();
    const rawRate = elRate.value.trim();

    const hasPV = rawPV !== '' && Number(rawPV) > 0;
    const hasPMT = rawPMT !== '' && Number(rawPMT) > 0;
    const hasN = rawN !== '' && Number(rawN) >= 1;
    const hasRate = rawRate !== '' && !isNaN(Number(rawRate)) && Number(rawRate) >= 0;

    let pv = hasPV ? Number(rawPV) : 0;
    let pmt = hasPMT ? Number(rawPMT) : 0;
    let n = hasN ? Math.round(Number(rawN)) : 0;
    let rate = hasRate ? Number(rawRate) : 0;

    const indexInHist = (key) => UI.loanModal.lastEditedHistory.indexOf(key);
    const rateEditedMoreRecentlyThanPmt = indexInHist('rate') > indexInHist('pmt');

    let computedTarget = null;
    const forcedTarget = UI.loanModal.lockedField;

    if (forcedTarget && forcedTarget !== changedField) {
      if (forcedTarget === 'rate' && hasPV && hasPMT && hasN) {
        rate = round2(calculateImplicitRate(pv, pmt, n));
        elRate.value = rate;
        computedTarget = 'rate';
      } else if (forcedTarget === 'pmt' && hasPV && hasN && hasRate) {
        pmt = round2(calculatePricePMT(pv, rate, n));
        elPMT.value = pmt;
        computedTarget = 'pmt';
      } else if (forcedTarget === 'pv' && hasPMT && hasN && hasRate) {
        pv = round2(calculatePricePV(pmt, rate, n));
        elPV.value = pv;
        computedTarget = 'pv';
      } else if (forcedTarget === 'n' && hasPV && hasPMT && hasRate) {
        const calcN = calculatePriceN(pv, pmt, rate);
        if (calcN >= 1) {
          n = calcN;
          elN.value = n;
          computedTarget = 'n';
        }
      }
    }

    if (!computedTarget) {
      const emptyFields = [];
      if (!hasPV) emptyFields.push('pv');
      if (!hasPMT) emptyFields.push('pmt');
      if (!hasN) emptyFields.push('n');
      if (!hasRate) emptyFields.push('rate');

      if (emptyFields.length === 1 && emptyFields[0] !== changedField) {
        const missing = emptyFields[0];
        if (missing === 'rate' && hasPV && hasPMT && hasN) {
          rate = round2(calculateImplicitRate(pv, pmt, n));
          elRate.value = rate;
          computedTarget = 'rate';
        } else if (missing === 'pmt' && hasPV && hasN && hasRate) {
          pmt = round2(calculatePricePMT(pv, rate, n));
          elPMT.value = pmt;
          computedTarget = 'pmt';
        } else if (missing === 'pv' && hasPMT && hasN && hasRate) {
          pv = round2(calculatePricePV(pmt, rate, n));
          elPV.value = pv;
          computedTarget = 'pv';
        } else if (missing === 'n' && hasPV && hasPMT && hasRate) {
          const calcN = calculatePriceN(pv, pmt, rate);
          if (calcN >= 1) {
            n = calcN;
            elN.value = n;
            computedTarget = 'n';
          }
        }
      }

      if (!computedTarget) {
        if (changedField === 'rate' && hasRate) {
          if (hasPV && hasN) {
            pmt = round2(calculatePricePMT(pv, rate, n));
            elPMT.value = pmt;
            computedTarget = 'pmt';
          } else if (!hasPV && hasPMT && hasN) {
            pv = round2(calculatePricePV(pmt, rate, n));
            elPV.value = pv;
            computedTarget = 'pv';
          } else if (hasPV && hasPMT && !hasN) {
            const calcN = calculatePriceN(pv, pmt, rate);
            if (calcN >= 1) {
              n = calcN;
              elN.value = n;
              computedTarget = 'n';
            }
          }
        } else if (changedField === 'pmt' && hasPMT) {
          if (hasPV && hasN) {
            rate = round2(calculateImplicitRate(pv, pmt, n));
            elRate.value = rate;
            computedTarget = 'rate';
          } else if (!hasPV && hasN && hasRate) {
            pv = round2(calculatePricePV(pmt, rate, n));
            elPV.value = pv;
            computedTarget = 'pv';
          } else if (hasPV && !hasN && hasRate) {
            const calcN = calculatePriceN(pv, pmt, rate);
            if (calcN >= 1) {
              n = calcN;
              elN.value = n;
              computedTarget = 'n';
            }
          }
        } else if (changedField === 'pv' && hasPV) {
          if ((rateEditedMoreRecentlyThanPmt || !hasPMT) && hasRate && hasN) {
            pmt = round2(calculatePricePMT(pv, rate, n));
            elPMT.value = pmt;
            computedTarget = 'pmt';
          } else if (hasPMT && hasN) {
            rate = round2(calculateImplicitRate(pv, pmt, n));
            elRate.value = rate;
            computedTarget = 'rate';
          }
        } else if (changedField === 'n' && hasN) {
          if ((rateEditedMoreRecentlyThanPmt || !hasPMT) && hasRate && hasPV) {
            pmt = round2(calculatePricePMT(pv, rate, n));
            elPMT.value = pmt;
            computedTarget = 'pmt';
          } else if (hasPV && hasPMT) {
            rate = round2(calculateImplicitRate(pv, pmt, n));
            elRate.value = rate;
            computedTarget = 'rate';
          } else if (!hasPV && hasPMT && hasRate) {
            pv = round2(calculatePricePV(pmt, rate, n));
            elPV.value = pv;
            computedTarget = 'pv';
          }
        }
      }
    }

    if (computedTarget) {
      UI.loanModal.autoCalculatedField = computedTarget;
    }

    UI.loanModal.data.principal = elPV.value;
    UI.loanModal.data.installmentValue = elPMT.value;
    UI.loanModal.data.installmentsCount = elN.value;
    UI.loanModal.data.interestRate = elRate.value;

    window.AppActions.refreshLoanModalBadgesAndSummary();
  },

  refreshLoanModalBadgesAndSummary() {
    if (!UI.loanModal) return;
    const isPay = UI.loanModal.flowType === 'payable';
    const elPV = document.getElementById('lm-principal');
    const elPMT = document.getElementById('lm-pmt');
    const elN = document.getElementById('lm-count');
    const elRate = document.getElementById('lm-rate');

    const pv = Math.max(0, Number(elPV?.value) || 0);
    const pmt = Math.max(0, Number(elPMT?.value) || 0);
    const n = Math.max(0, Math.round(Number(elN?.value) || 0));
    const rateInput = Number(elRate?.value);

    const totalContract = pmt * n;
    const totalInterest = pv > 0 ? totalContract - pv : 0;
    const effectiveRate = (pv > 0 && pmt > 0 && n >= 1)
      ? calculateImplicitRate(pv, pmt, n)
      : (!isNaN(rateInput) && rateInput >= 0 ? rateInput : 0);
    const grossReturnPct = pv > 0 ? (totalInterest / pv) * 100 : 0;

    ['pv', 'pmt', 'n', 'rate'].forEach((key) => {
      const badge = document.getElementById(`lm-auto-badge-${key}`);
      const wrap = document.getElementById(`lm-wrap-${key}`);
      const isAuto = UI.loanModal.autoCalculatedField === key;
      const isLocked = UI.loanModal.lockedField === key;

      if (badge) {
        if (isLocked) {
          badge.className = 'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 cursor-pointer';
          badge.textContent = '⚡ Fixo Auto';
        } else if (isAuto) {
          badge.className = 'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 border border-teal-300 dark:border-teal-700 cursor-pointer';
          badge.textContent = '✨ Auto';
        } else {
          badge.className = 'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer';
          badge.textContent = 'Auto';
        }
      }

      if (wrap) {
        wrap.classList.toggle('ring-2', isAuto || isLocked);
        wrap.classList.toggle('ring-teal-500/40', isAuto && !isLocked);
        wrap.classList.toggle('ring-indigo-500/50', isLocked);
      }
    });

    const sumTotalEl = document.getElementById('lm-sum-total');
    const sumInterestEl = document.getElementById('lm-sum-interest');
    const sumRateEl = document.getElementById('lm-sum-rate');
    const sumRoiEl = document.getElementById('lm-sum-roi');
    const sumWarnEl = document.getElementById('lm-sum-warning');

    if (sumTotalEl) sumTotalEl.textContent = formatBRL(totalContract);
    if (sumInterestEl) {
      sumInterestEl.textContent = (totalInterest >= 0 ? '+' : '') + formatBRL(totalInterest);
      sumInterestEl.className = `text-sm font-extrabold tabular-nums ${
        totalInterest < 0
          ? 'text-rose-600 dark:text-rose-400'
          : isPay
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-emerald-600 dark:text-emerald-400'
      }`;
    }
    if (sumRateEl) sumRateEl.textContent = `${formatPct(effectiveRate, 2)} a.m.`;
    if (sumRoiEl) sumRoiEl.textContent = formatPct(grossReturnPct, 1);

    if (sumWarnEl) {
      if (pv > 0 && totalContract > 0 && totalContract < pv) {
        sumWarnEl.textContent = isPay
          ? '⚠️ Atenção: a soma das parcelas está menor que o Valor Tomado (taxa 0%).'
          : '⚠️ Atenção: a soma das parcelas está menor que o Valor Emprestado (prejuízo / taxa 0%).';
        sumWarnEl.classList.remove('hidden');
      } else {
        sumWarnEl.classList.add('hidden');
      }
    }
  },

  async submitLoanModal(e) {
    e.preventDefault();
    if (!UI.loanModal) return;
    const isPay = UI.loanModal.flowType === 'payable';

    let entityId = document.getElementById('lm-person')?.value || '';
    const newEntityName = (document.getElementById('lm-new-person-name')?.value || '').trim();
    const newEntityPhone = (document.getElementById('lm-new-person-phone')?.value || '').trim();

    const name = (document.getElementById('lm-name')?.value || '').trim();
    const color = document.getElementById('lm-color')?.value || (isPay ? 'indigo' : 'teal');
    const principal = Math.max(0, Number(document.getElementById('lm-principal')?.value) || 0);
    const installmentValue = Math.max(0, Number(document.getElementById('lm-pmt')?.value) || 0);
    const installmentsCount = Math.max(1, Math.min(240, Math.round(Number(document.getElementById('lm-count')?.value) || 1)));
    const rawRateInput = document.getElementById('lm-rate')?.value;
    const interestRate = (principal > 0 && installmentValue > 0 && installmentsCount >= 1)
      ? round2(calculateImplicitRate(principal, installmentValue, installmentsCount))
      : round2(Number(rawRateInput) || 0);
    const startDate = document.getElementById('lm-startdate')?.value || UI.todayISO;
    const notes = (document.getElementById('lm-notes')?.value || '').trim();

    if (!name || installmentValue <= 0) {
      showToast('Preencha o título do contrato e um valor de parcela válido.', 'error');
      return;
    }

    const curEntities = isPay ? [...(session.appState.creditors || [])] : [...(session.appState.people || [])];
    const curContracts = isPay ? [...(session.appState.payables || [])] : [...(session.appState.loans || [])];

    if (entityId === '__new__' || curEntities.length === 0) {
      if (!newEntityName) {
        showToast(isPay ? 'Digite o nome do banco/instituição.' : 'Digite o nome da nova pessoa.', 'error');
        return;
      }
      entityId = generateId(isPay ? 'bank_' : 'p_');
      curEntities.push({
        id: entityId,
        name: newEntityName,
        phone: newEntityPhone,
        document: '',
        color,
        notes: '',
        createdAt: new Date().toISOString()
      });
    }

    const isCreate = UI.loanModal.mode === 'create';
    const loanId = isCreate ? generateId(isPay ? 'pay_' : 'loan_') : sanitizeSafeId(UI.loanModal.data.id, isPay ? 'pay_' : 'loan_');
    const existingLoan = !isCreate ? curContracts.find((l) => l.id === loanId) : null;
    const dueDay = Number(startDate.split('-')[2]) || 10;

    let newInstallments = [];
    if (!isCreate && existingLoan && Array.isArray(existingLoan.installments) && existingLoan.installments.length > 0) {
      const sortedExisting = [...existingLoan.installments].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number);
      const paidExisting = sortedExisting.filter((inst) => inst.paid);
      const highestPaidPos = sortedExisting.reduce((maxIdx, inst, idx) => (inst.paid ? Math.max(maxIdx, idx + 1) : maxIdx), 0);

      if (installmentsCount < paidExisting.length || installmentsCount < highestPaidPos) {
        showToast(
          `Não é possível reduzir para ${installmentsCount} parcela(s): há parcela(s) já paga(s) até a posição ${highestPaidPos} (${paidExisting.length} paga(s) no total).`,
          'error'
        );
        return;
      }

      const financialParamsChanged =
        round2(Number(existingLoan.principal) || 0) !== round2(principal) ||
        round2(Number(existingLoan.installmentValue) || 0) !== round2(installmentValue) ||
        Number(existingLoan.installmentsCount) !== Number(installmentsCount) ||
        String(existingLoan.startDate || '').slice(0, 10) !== String(startDate).slice(0, 10);

      if (!financialParamsChanged && installmentsCount === sortedExisting.length) {
        // Preserva integralmente parcelas existentes e eventuais ajustes manuais quando apenas dados cadastrais mudam
        newInstallments = sortedExisting.map((inst, idx) => ({
          ...inst,
          number: idx + 1
        }));
      } else {
        for (let i = 0; i < installmentsCount; i++) {
          const prevInst = sortedExisting[i] || null;
          const { ym, dueDate } = buildDueDateFromStart(startDate, i);
          const prevSchedDefault = prevInst ? buildDueDateFromStart(existingLoan.startDate || startDate, i) : null;
          const wasManuallyAdjusted = Boolean(
            prevInst &&
            !prevInst.paid &&
            prevSchedDefault &&
            (prevInst.dueDate !== prevSchedDefault.dueDate || round2(prevInst.amount) !== round2(Number(existingLoan.installmentValue) || installmentValue))
          );

          newInstallments.push({
            id: prevInst?.id || `inst_${loanId}_${i + 1}`,
            number: i + 1,
            ym: wasManuallyAdjusted ? prevInst.ym : ym,
            dueDate: wasManuallyAdjusted ? prevInst.dueDate : dueDate,
            scheduledAmount: prevInst && prevInst.paid
              ? (prevInst.scheduledAmount ?? installmentValue)
              : (wasManuallyAdjusted ? prevInst.amount : installmentValue),
            amount: prevInst && prevInst.paid
              ? prevInst.amount
              : (wasManuallyAdjusted ? prevInst.amount : installmentValue),
            paid: prevInst ? Boolean(prevInst.paid) : false,
            receivedDate: prevInst ? (prevInst.receivedDate || '') : '',
            note: prevInst ? (prevInst.note || '') : ''
          });
        }
      }
    } else {
      for (let i = 0; i < installmentsCount; i++) {
        const { ym, dueDate } = buildDueDateFromStart(startDate, i);
        newInstallments.push({
          id: `inst_${loanId}_${i + 1}`,
          number: i + 1,
          ym,
          dueDate,
          scheduledAmount: installmentValue,
          amount: installmentValue,
          paid: false,
          receivedDate: '',
          note: ''
        });
      }
    }

    const contractObj = {
      id: loanId,
      personId: entityId,
      name,
      principal,
      installmentValue,
      installmentsCount,
      interestRate,
      startDate,
      dueDay,
      color,
      notes,
      installments: newInstallments
    };

    const nextContracts = isCreate
      ? [...curContracts, contractObj]
      : curContracts.map((l) => (l.id === loanId ? contractObj : l));

    const entityName = curEntities.find((p) => p.id === entityId)?.name || (isPay ? 'Banco' : 'Cliente');
    UI.loanModal = null;

    if (isPay) {
      UI.selectedCreditorId = entityId;
      await persistState(
        { ...session.appState, creditors: curEntities, payables: nextContracts },
        isCreate ? `Empréstimo bancário "${name}" (${entityName}) cadastrado` : `Contrato "${name}" (${entityName}) atualizado`,
        isCreate ? `Dívida "${name}" cadastrada em ${entityName}!` : `Contrato "${name}" atualizado!`
      );
    } else {
      UI.clientsSelectedPersonId = entityId;
      await persistState(
        { ...session.appState, people: curEntities, loans: nextContracts },
        isCreate ? `Empréstimo "${name}" criado para ${entityName}` : `Contrato "${name}" (${entityName}) atualizado`,
        isCreate ? `Empréstimo "${name}" cadastrado para ${entityName}!` : `Contrato "${name}" atualizado!`
      );
    }
  },

  confirmDeleteLoan(loanId) {
    const isPay = isPayablesMode();
    const contracts = isPay ? (session.appState.payables || []) : (session.appState.loans || []);
    const entities = isPay ? (session.appState.creditors || []) : (session.appState.people || []);
    const loan = contracts.find((l) => l.id === loanId);
    if (!loan) return;
    const entityName = entities.find((p) => p.id === loan.personId)?.name || (isPay ? 'Banco' : 'Cliente');

    UI.confirmModal = {
      title: `Excluir "${loan.name}" (${entityName})?`,
      message: `Todas as ${loan.installments?.length || 0} parcelas deste contrato serão removidas permanentemente.`,
      confirmLabel: 'Excluir contrato',
      onConfirm: async () => {
        UI.confirmModal = null;
        if (isPay) {
          const nextPayables = (session.appState.payables || []).filter((l) => l.id !== loanId);
          await persistState(
            { ...session.appState, payables: nextPayables },
            `Contrato bancário "${loan.name}" (${entityName}) removido`,
            `Contrato "${loan.name}" excluído.`
          );
        } else {
          const nextLoans = session.appState.loans.filter((l) => l.id !== loanId);
          await persistState(
            { ...session.appState, loans: nextLoans },
            `Contrato "${loan.name}" (${entityName}) removido`,
            `Contrato "${loan.name}" excluído.`
          );
        }
      }
    };
    triggerRender();
  },

  // --- BAIXA / PAGAMENTO COM CAMPO DE VALOR EFETIVAMENTE PAGO (SUPORTE A DESCONTO DE ANTECIPAÇÃO) ---
  openSinglePaymentModal(loanId, instId) {
    const isPay = isPayablesMode();
    const portfolio = computePortfolio('all', UI.portfolioMode);
    const loan = portfolio.allLoans.find((l) => l.id === loanId);
    const inst = loan?.installments.find((i) => i.id === instId);
    if (!loan || !inst) return;

    const schedAmt = Number(inst.scheduledAmount ?? inst.amount) || 0;
    UI.paymentModal = {
      mode: 'single',
      flowType: isPay ? 'payable' : 'receivable',
      title: inst.paid
        ? (isPay ? `Editar Pagamento — ${inst.personName}` : `Editar Baixa — ${inst.personName}`)
        : (isPay ? `Registrar Pagamento — ${inst.personName}` : `Confirmar Recebimento — ${inst.personName}`),
      subtitle: `${loan.name} • Parcela ${inst.label} • Venc. ${formatDateBR(inst.dueDate)}`,
      items: [{
        loanId: loan.id,
        instId: inst.id,
        label: `${loan.name} (${inst.label})`,
        amount: inst.amount,
        scheduledAmount: schedAmt,
        amortizationPart: inst.amortizationPart,
        interestPart: inst.interestPart
      }],
      scheduledTotal: schedAmt,
      total: inst.amount,
      customAmount: inst.amount,
      dueDate: inst.dueDate,
      isPaid: inst.paid,
      receivedDate: inst.receivedDate || UI.todayISO,
      note: inst.note || ''
    };
    triggerRender();
  },

  openBatchMonthPaymentModal(entityId, ym) {
    const isPay = isPayablesMode();
    const portfolio = computePortfolio('all', UI.portfolioMode);
    const person = portfolio.peopleSummaries.find((p) => p.id === entityId);
    const monthRow = person?.monthlyConsolidated.find((m) => m.ym === ym);
    if (!person || !monthRow) return;

    const targetItems = monthRow.allPaid ? monthRow.items : monthRow.items.filter((i) => !i.paid);
    const total = round2(targetItems.reduce((s, i) => s + i.amount, 0));
    const schedTotal = round2(targetItems.reduce((s, i) => s + (Number(i.scheduledAmount ?? i.amount) || 0), 0));

    UI.paymentModal = {
      mode: targetItems.length === 1 ? 'single' : 'batch',
      flowType: isPay ? 'payable' : 'receivable',
      title: monthRow.allPaid
        ? `Editar Baixa Mensal — ${person.name}`
        : `${isPay ? 'Pagar Mês Consolidado' : 'Dar Baixa Consolidada'} (${formatYMShort(ym)}) — ${person.name}`,
      subtitle: `${targetItems.length} parcela(s) na competência ${formatYMShort(ym)} • Venc. ${formatDateBR(monthRow.dueDate)}`,
      items: targetItems.map((i) => ({
        loanId: i.loanId,
        instId: i.id,
        label: `${i.loanName} (Parc. ${i.label})`,
        amount: i.amount,
        scheduledAmount: Number(i.scheduledAmount ?? i.amount) || 0,
        amortizationPart: i.amortizationPart,
        interestPart: i.interestPart
      })),
      scheduledTotal: schedTotal,
      total,
      customAmount: total,
      dueDate: monthRow.dueDate,
      isPaid: monthRow.allPaid,
      receivedDate: monthRow.receivedDate || UI.todayISO,
      note: ''
    };
    triggerRender();
  },

  openNextGroupPaymentModal() {
    const isPay = isPayablesMode();
    const portfolio = computePortfolio(getActiveContextEntityId(), UI.portfolioMode);
    const grp = portfolio.nextReceivableGroup;
    if (!grp) return;
    const schedTotal = round2(grp.items.reduce((s, i) => s + (Number(i.scheduledAmount ?? i.amount) || 0), 0));
    UI.paymentModal = {
      mode: grp.items.length > 1 ? 'batch' : 'single',
      flowType: isPay ? 'payable' : 'receivable',
      title: isPay ? `Registrar Pagamento — ${grp.personName}` : `Dar Baixa Rápida — ${grp.personName}`,
      subtitle: `Vencimento ${formatDateBR(grp.dueDate)} (${grp.items.length} ${grp.items.length > 1 ? 'contratos no dia' : 'parcela'})`,
      items: grp.items.map((i) => ({
        loanId: i.loanId,
        instId: i.id,
        label: `${i.loanName} (Parc. ${i.label})`,
        amount: i.amount,
        scheduledAmount: Number(i.scheduledAmount ?? i.amount) || 0,
        amortizationPart: i.amortizationPart,
        interestPart: i.interestPart
      })),
      scheduledTotal: schedTotal,
      total: grp.total,
      customAmount: grp.total,
      dueDate: grp.dueDate,
      isPaid: false,
      receivedDate: UI.todayISO,
      note: ''
    };
    triggerRender();
  },

  onPaymentAmountInput(rawVal) {
    if (!UI.paymentModal) return;
    const val = Math.max(0, Number(rawVal) || 0);
    UI.paymentModal.customAmount = val;
    UI.paymentModal.total = val;

    const heroEl = document.getElementById('pay-modal-hero-total');
    if (heroEl) heroEl.textContent = formatBRL(val);

    const fbEl = document.getElementById('pay-discount-feedback');
    if (fbEl) {
      const sched = Number(UI.paymentModal.scheduledTotal) || 0;
      const diff = round2(sched - val);
      if (diff > 0.009) {
        fbEl.textContent = `✨ Desconto / Economia de juros aplicada: -${formatBRL(diff)} (original: ${formatBRL(sched)})`;
        fbEl.className = 'text-[11px] font-extrabold mt-1.5 text-emerald-600 dark:text-emerald-400';
        fbEl.classList.remove('hidden');
      } else if (diff < -0.009) {
        fbEl.textContent = `Acrescimo / Multa registrada: +${formatBRL(Math.abs(diff))} (original: ${formatBRL(sched)})`;
        fbEl.className = 'text-[11px] font-extrabold mt-1.5 text-amber-600 dark:text-amber-400';
        fbEl.classList.remove('hidden');
      } else {
        fbEl.classList.add('hidden');
      }
    }
  },

  closePaymentModal() {
    UI.paymentModal = null;
    triggerRender();
  },

  setPaymentDatePreset(iso) {
    if (!UI.paymentModal) return;
    const inp = document.getElementById('pay-date-input');
    if (inp) inp.value = iso;
    UI.paymentModal.receivedDate = iso;
  },

  async submitPaymentModal(e) {
    e.preventDefault();
    if (!UI.paymentModal) return;
    const isPay = UI.paymentModal.flowType === 'payable';
    const recDate = document.getElementById('pay-date-input')?.value || UI.todayISO;
    const noteVal = (document.getElementById('pay-note-input')?.value || '').trim();
    const effInput = document.getElementById('pay-effective-amount');
    const customTotal = effInput ? Math.max(0.01, round2(Number(effInput.value) || 0)) : UI.paymentModal.total;

    const items = UI.paymentModal.items;
    const targets = new Map();

    if (items.length === 1) {
      targets.set(`${items[0].loanId}::${items[0].instId}`, customTotal);
    } else {
      // Distribui proporcionalmente se o usuário editou o valor total de um lote consolidado
      const origSum = items.reduce((s, x) => s + (Number(x.amount) || 0), 0) || 1;
      let allocated = 0;
      items.forEach((x, idx) => {
        const share = idx === items.length - 1
          ? round2(Math.max(0, customTotal - allocated))
          : round2((x.amount / origSum) * customTotal);
        allocated += share;
        targets.set(`${x.loanId}::${x.instId}`, share);
      });
    }

    const updateList = (list) => list.map((loan) => ({
      ...loan,
      installments: loan.installments.map((inst) => {
        const key = `${loan.id}::${inst.id}`;
        if (!targets.has(key)) return inst;
        const newAmt = targets.get(key);
        const preservedSched = inst.scheduledAmount !== undefined && inst.scheduledAmount !== null
          ? Number(inst.scheduledAmount)
          : Number(inst.amount);
        return {
          ...inst,
          scheduledAmount: preservedSched,
          amount: newAmt,
          paid: true,
          receivedDate: recDate,
          note: noteVal !== '' ? noteVal : (inst.note || '')
        };
      })
    }));

    const summaryTotal = formatBRL(customTotal);
    UI.paymentModal = null;

    if (isPay) {
      const nextPayables = updateList(session.appState.payables || []);
      await persistState(
        { ...session.appState, payables: nextPayables },
        `Pagamento bancário registrado (${summaryTotal} em ${formatDateBR(recDate)})`,
        `Pagamento de ${summaryTotal} registrado com sucesso!`
      );
    } else {
      const nextLoans = updateList(session.appState.loans || []);
      await persistState(
        { ...session.appState, loans: nextLoans },
        `Baixa confirmada (${summaryTotal} em ${formatDateBR(recDate)})`,
        `Recebimento de ${summaryTotal} salvo na nuvem!`
      );
    }
  },

  async undoPaymentModal() {
    if (!UI.paymentModal) return;
    const isPay = UI.paymentModal.flowType === 'payable';
    const targets = new Set(UI.paymentModal.items.map((x) => `${x.loanId}::${x.instId}`));

    const revertList = (list) => list.map((loan) => ({
      ...loan,
      installments: loan.installments.map((inst) => {
        if (!targets.has(`${loan.id}::${inst.id}`)) return inst;
        const origAmt = inst.scheduledAmount !== undefined && inst.scheduledAmount !== null
          ? Number(inst.scheduledAmount)
          : Number(inst.amount);
        return { ...inst, amount: origAmt, paid: false, receivedDate: '' };
      })
    }));

    UI.paymentModal = null;
    if (isPay) {
      await persistState(
        { ...session.appState, payables: revertList(session.appState.payables || []) },
        `Estorno de pagamento bancário realizado`,
        `Pagamento estornado e valor original restaurado!`
      );
    } else {
      await persistState(
        { ...session.appState, loans: revertList(session.appState.loans || []) },
        `Estorno de baixa realizado`,
        `Baixa estornada e atualizada na nuvem!`
      );
    }
  },

  // --- EDIÇÃO INDIVIDUAL DE UMA PARCELA ---
  openEditInstallmentModal(loanId, instId) {
    const isPay = isPayablesMode();
    const portfolio = computePortfolio('all', UI.portfolioMode);
    const loan = portfolio.allLoans.find((l) => l.id === loanId);
    const inst = loan?.installments.find((i) => i.id === instId);
    if (!loan || !inst) return;

    UI.editInstModal = {
      flowType: isPay ? 'payable' : 'receivable',
      loanId,
      instId,
      loanName: loan.name,
      personName: loan.personName,
      label: inst.label,
      dueDate: inst.dueDate,
      amount: inst.amount,
      note: inst.note || ''
    };
    triggerRender();
  },

  closeEditInstallmentModal() {
    UI.editInstModal = null;
    triggerRender();
  },

  async submitEditInstallmentModal(e) {
    e.preventDefault();
    if (!UI.editInstModal) return;
    const isPay = UI.editInstModal.flowType === 'payable';
    const { loanId, instId, label } = UI.editInstModal;
    const dueDate = document.getElementById('ei-duedate')?.value || UI.editInstModal.dueDate;
    const amount = Math.max(0, Number(document.getElementById('ei-amount')?.value) || 0);
    const note = (document.getElementById('ei-note')?.value || '').trim();

    const patchList = (list) => list.map((l) => {
      if (l.id !== loanId) return l;
      return {
        ...l,
        installments: l.installments.map((inst) =>
          inst.id === instId
            ? {
                ...inst,
                dueDate,
                ym: dueDate.slice(0, 7),
                amount,
                scheduledAmount: inst.paid ? (inst.scheduledAmount ?? amount) : amount,
                note
              }
            : inst
        )
      };
    });

    UI.editInstModal = null;
    if (isPay) {
      await persistState(
        { ...session.appState, payables: patchList(session.appState.payables || []) },
        `Parcela ${label || ''} ajustada`,
        `Parcela atualizada e salva na nuvem!`
      );
    } else {
      await persistState(
        { ...session.appState, loans: patchList(session.appState.loans || []) },
        `Parcela ${label || ''} ajustada`,
        `Parcela atualizada e salva na nuvem!`
      );
    }
  },

  // --- AÇÕES DE RELATÓRIOS & EXTRATOS ---
  copyWhatsAppReport() {
    const rep = buildClientReportData();
    if (!rep) return;
    const text = generateWhatsAppReportText(rep);
    copyTextToClipboard(
      text,
      rep.isPay
        ? `Relatório de dívidas (${rep.person.name}) copiado!`
        : `Resumo de ${rep.person.name} copiado! Pronto para colar no WhatsApp.`
    );
  },

  sendDirectWhatsApp() {
    const rep = buildClientReportData();
    if (!rep) return;
    const text = generateWhatsAppReportText(rep);
    const digits = cleanPhoneDigits(rep.person.phone);
    const encoded = encodeURIComponent(text);
    const waUrl = digits
      ? `https://wa.me/${digits}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  },

  printClientStatementPDF() {
    const rep = buildClientReportData();
    if (!rep) return;
    const safeName = rep.person.name.replace(/[^a-zA-Z0-9À-ÿ]/g, '_') || 'Relatorio';
    const prefix = rep.isPay ? 'Relatorio_Bancos' : 'Extrato';

    try {
      const pdfDoc = generateVectorClientPDF(rep);
      if (pdfDoc) {
        pdfDoc.save(`${prefix}_${safeName}_${UI.todayISO}.pdf`);
        showToast(`PDF A4 (${rep.person.name}) gerado e baixado com sucesso!`, 'success');
        return;
      }
    } catch (err) {
      console.error('Erro ao gerar PDF vetorial:', err);
    }

    window.AppActions.openPrintClientNewTab();
  },

  openPrintClientNewTab() {
    const rep = buildClientReportData();
    if (!rep) return;
    const bodyCard = renderStatementDocumentHTML(rep, true);
    const printWin = window.open('', '_blank');

    if (!printWin) {
      showToast('Seu navegador bloqueou a nova guia. Use o botão Salvar em PDF (A4) para baixar o arquivo direto!', 'info');
      return;
    }

    printWin.document.open();
    printWin.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Imprimir Extrato — ${escapeHTML(rep.person.name)}</title>
  <script src="https://cdn.tailwindcss.com"><\/script>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
body { font-family: 'Inter', system-ui, sans-serif; background: #f8fafc; color: #0f172a; }
.tabular-nums { font-variant-numeric: tabular-nums; }
@page { size: A4 portrait; margin: 10mm; }
@media print { .no-print-bar { display: none !important; } body { background: #fff !important; } }
  </style>
</head>
<body class="p-4">
  <div class="max-w-4xl mx-auto mb-3 p-3 rounded-xl bg-slate-900 text-white flex items-center justify-between no-print-bar">
<span class="text-xs font-semibold">Visualização A4 pronta para impressão — ${escapeHTML(rep.person.name)}</span>
<button onclick="window.print()" class="px-4 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-extrabold cursor-pointer">Imprimir Agora</button>
  </div>
  ${bodyCard}
  <script>
window.onload = function() { setTimeout(function() { window.print(); }, 450); };
  <\/script>
</body>
</html>`);
    printWin.document.close();
  },

  downloadStandaloneClientHTML() {
    const rep = buildClientReportData();
    if (!rep) return;
    const safeName = rep.person.name.replace(/[^a-zA-Z0-9À-ÿ]/g, '_');
    const bodyCard = renderStatementDocumentHTML(rep, true);

    const standaloneHTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Extrato de Empréstimo — ${escapeHTML(rep.person.name)}</title>
  <script src="https://cdn.tailwindcss.com"><\/script>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
body { font-family: 'Inter', system-ui, sans-serif; background: #f8fafc; color: #0f172a; }
.tabular-nums { font-variant-numeric: tabular-nums; }
@media print { .no-print-btn { display: none !important; } body { background: #fff; } }
  </style>
</head>
<body class="p-3 sm:p-6">
  <div class="max-w-4xl mx-auto flex items-center justify-between gap-2 mb-3 no-print-btn">
<span class="text-xs font-semibold text-slate-500">Demonstrativo Somente-Leitura • ${escapeHTML(rep.person.name)}</span>
<button onclick="window.print()" class="px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">Imprimir / Salvar PDF</button>
  </div>
  ${bodyCard}
</body>
</html>`;

    const blob = new Blob([standaloneHTML], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rep.isPay ? 'Relatorio_Bancos' : 'Extrato'}_${safeName}_${UI.todayISO}.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Arquivo HTML baixado com sucesso!`);
  },

  // --- SIMULADOR PRICE (CONVERTE PARA CLIENTE OU PARA MEUS BANCOS) ---
  applySimPreset(mode, pv, rateOrPmt, months, name) {
    UI.simMode = mode;
    UI.simPrincipal = pv;
    if (mode === 'price') UI.simRate = rateOrPmt;
    else UI.simFixedPmt = rateOrPmt;
    UI.simMonths = months;
    UI.simName = name;
    triggerRender();
  },

  convertSimToClientLoan() {
    const sim = computeSimulator();
    const roundedPmt = Math.round(sim.pmt * 100) / 100;
    window.AppActions.openCreateLoanModal(null, {
      newPersonName: '',
      newPersonPhone: '',
      name: (UI.simName || '').trim() || `Empréstimo ${formatBRL(sim.pv)}`,
      principal: sim.pv,
      installmentValue: roundedPmt,
      installmentsCount: sim.n,
      interestRate: round2(sim.effectiveRatePct),
      startDate: sim.startDate,
      color: 'teal',
      notes: `Simulado (${formatPct(sim.effectiveRatePct, 2)} a.m.)`
    }, 'receivables');
  },

  convertSimToBankPayable() {
    const sim = computeSimulator();
    const roundedPmt = Math.round(sim.pmt * 100) / 100;
    window.AppActions.openCreateLoanModal(null, {
      newPersonName: '',
      newPersonPhone: '',
      name: (UI.simName || '').trim() || `Financiamento ${formatBRL(sim.pv)}`,
      principal: sim.pv,
      installmentValue: roundedPmt,
      installmentsCount: sim.n,
      interestRate: round2(sim.effectiveRatePct),
      startDate: sim.startDate,
      color: 'indigo',
      notes: `Simulado (${formatPct(sim.effectiveRatePct, 2)} a.m.)`
    }, 'payables');
  },

  // --- CONTA, LOGIN, CADASTRO, PROMOÇÃO ADMIN & SINCRONIZAÇÃO FIREBASE ---
  openCloudModal() {
    if (!isCurrentUserAdmin()) {
      window.AppActions.openAccountModal();
      return;
    }
    UI.activeTab = 'cloud';
    triggerRender();
  },

  closeCloudModal() {
    UI.cloudModalOpen = false;
    triggerRender();
  },

  closeConfirmModal() {
    UI.confirmModal = null;
    triggerRender();
  },

  executeConfirmModal() {
    if (UI.confirmModal && typeof UI.confirmModal.onConfirm === 'function') {
      UI.confirmModal.onConfirm();
    }
  },

  async syncNow() {
    if (!session.firestoreUser || !session.firestorePortfolioRef) return;
    UI.syncStatus = 'connecting';
    UI.syncMessage = 'Sincronizando...';
    triggerRender();
    try {
      const snap = await withTimeout(getDoc(session.firestorePortfolioRef), 10000, 'SYNC_NOW_TIMEOUT');
      if (snap.exists()) {
        const norm = await readPortfolioFromFirestore(session.firestoreUser.uid, snap);
        if (norm) {
          session.remoteSyncConfirmed = true;
          session.lastKnownRemoteRevision = Math.max(0, Number(norm.revision) || Number(snap.data()?.revision) || 0);
          norm.revision = session.lastKnownRemoteRevision;
          session.appState = norm;
          saveUserLocalCache(session.firestoreUser.uid, session.appState);
          ensureValidSelections();
        }
      } else {
        session.remoteSyncConfirmed = true;
      }
      UI.syncStatus = 'synced';
      UI.lastSyncedTime = formatDateTimeBR(session.appState.updatedAt);
      UI.syncMessage = 'Salvo no Firebase';
      triggerRender();
      showToast('Carteira sincronizada com o Firebase!', 'success');
    } catch (err) {
      console.error('Erro syncNow:', err);
      UI.syncStatus = 'error';
      UI.syncMessage = 'Falha de conexão';
      triggerRender();
      showToast('Falha ao sincronizar com o Firebase.', 'error');
    }
  },

  switchAuthMode(mode) {
    UI.authMode = ['login', 'register', 'reset'].includes(mode) ? mode : 'login';
    UI.vaultError = '';
    UI.vaultNotice = '';
    triggerRender();
  },

  toggleVaultShowPass() {
    const curUser = document.getElementById('auth-username-input')?.value || '';
    const curEmail = document.getElementById('auth-email-input')?.value || '';
    const curPass = document.getElementById('auth-pass-input')?.value || '';
    const curConf = document.getElementById('auth-pass-confirm')?.value || '';
    UI.vaultShowPass = !UI.vaultShowPass;
    triggerRender();
    const uEl = document.getElementById('auth-username-input');
    const eEl = document.getElementById('auth-email-input');
    const pEl = document.getElementById('auth-pass-input');
    const cEl = document.getElementById('auth-pass-confirm');
    if (uEl) uEl.value = curUser;
    if (eEl) eEl.value = curEmail;
    if (pEl) pEl.value = curPass;
    if (cEl) cEl.value = curConf;
  },

  async submitPasswordResetForm(e) {
    if (e) e.preventDefault();
    const rawInput = (document.getElementById('auth-reset-email-input')?.value || '').trim();
    if (!rawInput || rawInput.length < 3) {
      UI.vaultError = 'Digite seu e-mail de recuperação ou nome de usuário cadastrado.';
      UI.vaultNotice = '';
      triggerRender();
      return;
    }

    UI.vaultBusy = true;
    UI.vaultError = '';
    UI.vaultNotice = '';
    triggerRender();

    try {
      let targetResetEmail = '';
      if (rawInput.includes('@')) {
        targetResetEmail = rawInput.toLowerCase();
      } else {
        const { candidates } = await resolveLoginEmailCandidates(rawInput);
        targetResetEmail = candidates.find((em) => isValidRealEmail(em)) || '';
        if (!targetResetEmail) {
          UI.vaultBusy = false;
          UI.vaultError = 'Este nome de usuário ainda não possui um e-mail real de recuperação indexado. Se você já vinculou um e-mail, digite o próprio endereço de e-mail acima.';
          triggerRender();
          return;
        }
      }

      if (!isValidRealEmail(targetResetEmail)) {
        UI.vaultBusy = false;
        UI.vaultError = 'Digite um endereço de e-mail real válido (ex: seuemail@gmail.com).';
        triggerRender();
        return;
      }

      await sendPasswordResetEmail(session.firestoreAuth, targetResetEmail);
      UI.vaultBusy = false;
      UI.authMode = 'login';
      UI.vaultNotice = `Link de redefinição enviado para ${targetResetEmail}! Verifique sua caixa de entrada e a pasta de Spam.`;
      triggerRender();
    } catch (err) {
      console.error('Erro ao enviar recuperação de senha:', err);
      UI.vaultBusy = false;
      UI.vaultError = mapFirebaseAuthError(err, 'reset');
      triggerRender();
    }
  },

  async submitLinkRecoveryEmail(e) {
    if (e) e.preventDefault();
    if (!session.firestoreUser || !session.firestoreUser.email) return;

    const newEmail = (document.getElementById('acc-recovery-email-input')?.value || '').trim().toLowerCase();
    const curPass = (document.getElementById('acc-recovery-pass-input')?.value || '').trim();

    if (!isValidRealEmail(newEmail)) {
      UI.accountMsg = { type: 'error', text: 'Informe um e-mail real válido (ex: seuemail@gmail.com).' };
      triggerRender();
      return;
    }
    if (!curPass) {
      UI.accountMsg = { type: 'error', text: 'Informe sua senha atual para confirmar a vinculação do e-mail.' };
      triggerRender();
      return;
    }

    UI.accountBusy = true;
    UI.accountMsg = null;
    triggerRender();

    try {
      const cred = EmailAuthProvider.credential(session.firestoreUser.email, curPass);
      await reauthenticateWithCredential(session.firestoreUser, cred);
      await verifyBeforeUpdateEmail(session.firestoreUser, newEmail);
      if (session.firestoreUserDocRef) {
        try {
          await updateDoc(session.firestoreUserDocRef, {
            pendingRecoveryEmail: newEmail,
            updatedAt: new Date().toISOString()
          });
        } catch (ignore) {}
      }
      // Atualiza imediatamente usernames/{slug} com pendingAuthEmail para que o login por Nome de Usuário
      // funcione no exato instante em que o link de verificação for confirmado no e-mail!
      await syncUsernameDirectoryIndex(
        session.firestoreUser.uid,
        UI.currentUsername,
        session.firestoreUser.email,
        newEmail
      );
      UI.accountBusy = false;
      UI.accountMsg = {
        type: 'ok',
        text: `Enviamos um link de confirmação para ${newEmail}! Assim que você clicar no link recebido no e-mail, você poderá entrar tanto pelo seu Nome de Usuário (${UI.currentUsername}) quanto pelo e-mail, além de usar o "Esqueci minha senha".`
      };
      triggerRender();
    } catch (err) {
      console.error('Erro ao vincular e-mail de recuperação:', err);
      UI.accountBusy = false;
      const code = String(err?.code || '');
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        UI.accountMsg = { type: 'error', text: 'Senha atual incorreta. Verifique e tente novamente.' };
      } else {
        UI.accountMsg = { type: 'error', text: mapFirebaseAuthError(err, 'login') };
      }
      triggerRender();
    }
  },

  async submitAuthForm(e) {
    if (e) e.preventDefault();
    if (UI.authMode === 'reset') {
      return window.AppActions.submitPasswordResetForm(e);
    }

    const rawUsername = (document.getElementById('auth-username-input')?.value || '').trim();
    const rawRegEmail = (document.getElementById('auth-email-input')?.value || '').trim().toLowerCase();
    const password = (document.getElementById('auth-pass-input')?.value || '').trim();
    const confirmPass = (document.getElementById('auth-pass-confirm')?.value || '').trim();

    if (UI.authMode === 'register') {
      // Validação estrita no cadastro para impedir colisões silenciosas de nomes (SEC-05)
      if (!/^[a-zA-Z0-9._-]{3,30}$/.test(rawUsername)) {
        UI.vaultError = 'No cadastro, o nome de usuário deve ter de 3 a 30 caracteres usando apenas letras sem acento, números, ponto (.), traço (-) ou underline (_), sem espaços.';
        triggerRender();
        return;
      }
      if (rawRegEmail && !isValidRealEmail(rawRegEmail)) {
        UI.vaultError = 'O e-mail de recuperação informado é inválido. Corrija o e-mail ou deixe em branco caso prefira vincular depois.';
        triggerRender();
        return;
      }
      if (password.length < 6) {
        UI.vaultError = 'A senha deve ter pelo menos 6 caracteres.';
        triggerRender();
        return;
      }
      if (password !== confirmPass) {
        UI.vaultError = 'A confirmação de senha não confere. Digite as duas senhas iguais.';
        triggerRender();
        return;
      }

      const slug = canonicalUsernameKey(rawUsername);
      const firebaseEmail = rawRegEmail || usernameToFirebaseEmail(rawUsername);
      UI.vaultBusy = true;
      UI.vaultError = '';
      UI.vaultNotice = '';
      triggerRender();

      try {
        // Impede que duas pessoas com e-mails diferentes cadastrem o mesmo Nome de Usuário
        if (session.firestoreDb && slug) {
          try {
            const takenSnap = await withTimeout(getDoc(doc(session.firestoreDb, 'usernames', slug)), 6000, 'REG_UNAME_CHECK');
            if (takenSnap.exists()) {
              UI.vaultBusy = false;
              UI.vaultError = 'Este nome de usuário já está em uso. Escolha outro nome ou clique em "Entrar".';
              triggerRender();
              return;
            }
          } catch (chkErr) {
            console.warn('Aviso ao verificar disponibilidade de username:', chkErr);
          }
        }

        session.pendingRegistrationUsername = rawUsername;
        const userCred = await createUserWithEmailAndPassword(session.firestoreAuth, firebaseEmail, password);
        if (userCred && userCred.user) {
          await syncUsernameDirectoryIndex(userCred.user.uid, rawUsername, firebaseEmail);
        }
        showToast(
          rawRegEmail
            ? `Bem-vindo(a), ${rawUsername}! Você pode entrar com seu usuário ou com ${rawRegEmail}.`
            : `Bem-vindo(a), ${rawUsername}! Sua conta foi criada em branco.`,
          'success'
        );
      } catch (err) {
        console.error('Erro cadastro Firebase:', err);
        session.pendingRegistrationUsername = '';
        UI.vaultBusy = false;
        UI.vaultError = mapFirebaseAuthError(err, 'register');
        triggerRender();
      }
      return;
    }

    // Modo Login: resolve Nome de Usuário -> authEmail (via usernames/{slug}) OU aceita E-mail direto
    if (rawUsername.length < 3) {
      UI.vaultError = 'Informe seu nome de usuário ou e-mail cadastrado.';
      triggerRender();
      return;
    }
    if (password.length < 6) {
      UI.vaultError = 'A senha deve ter pelo menos 6 caracteres.';
      triggerRender();
      return;
    }

    UI.vaultBusy = true;
    UI.vaultError = '';
    UI.vaultNotice = '';
    triggerRender();

    const { candidates, hasIndexDoc } = await resolveLoginEmailCandidates(rawUsername);
    if (!candidates || candidates.length === 0) {
      UI.vaultBusy = false;
      UI.vaultError = 'Informe um nome de usuário ou e-mail válido.';
      triggerRender();
      return;
    }

    let lastErr = null;
    for (let idx = 0; idx < candidates.length; idx++) {
      const candidateEmail = candidates[idx];
      try {
        await signInWithEmailAndPassword(session.firestoreAuth, candidateEmail, password);
        showToast('Bem-vindo(a) de volta!', 'success');
        return;
      } catch (err) {
        lastErr = err;
        const code = String(err?.code || '');
        // Em bloqueio de rede ou excesso de tentativas, interrompe imediatamente sem tentar próximos candidatos
        if (code === 'auth/too-many-requests' || code === 'auth/network-request-failed') {
          break;
        }
      }
    }

    console.error('Erro login Firebase:', lastErr);
    UI.vaultBusy = false;
    const baseErrMsg = mapFirebaseAuthError(lastErr, 'login');
    // Se digitou username sem @, falhou e ainda não há documento em usernames/{slug} (conta que vinculou e-mail na v23 antes da v23.1)
    if (
      !rawUsername.includes('@') &&
      !hasIndexDoc &&
      ['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(String(lastErr?.code || ''))
    ) {
      UI.vaultError = `${baseErrMsg} (Dica: se você vinculou um e-mail recentemente na versão anterior, entre 1 vez usando seu e-mail para sincronizar automaticamente o login por nome de usuário).`;
    } else {
      UI.vaultError = baseErrMsg;
    }
    triggerRender();
  },

  async logoutAccount() {
    UI.accountModalOpen = false;
    UI.cloudModalOpen = false;
    try {
      await signOut(session.firestoreAuth);
      UI.vaultNotice = 'Você saiu da sua conta com segurança.';
      triggerRender();
    } catch (err) {
      console.error('Erro logout:', err);
      showToast('Não foi possível encerrar a sessão.', 'error');
    }
  },

  // Compatibilidade com botões existentes
  lockVaultNow() {
    window.AppActions.logoutAccount();
  },

  openAccountModal() {
    UI.accountModalOpen = true;
    UI.accountMsg = null;
    UI.accountBusy = false;
    triggerRender();
  },

  closeAccountModal() {
    UI.accountModalOpen = false;
    UI.accountMsg = null;
    triggerRender();
  },

  openSecurityModal() {
    window.AppActions.openAccountModal();
  },

  closeSecurityModal() {
    window.AppActions.closeAccountModal();
  },

  async submitPromoteToAdmin(e) {
    e.preventDefault();
    const secretInput = document.getElementById('admin-secret-key-input');
    const secretVal = (secretInput?.value || '').trim();
    if (!secretVal) {
      UI.accountMsg = { type: 'error', text: 'Digite a Chave Secreta de Admin para validar.' };
      triggerRender();
      return;
    }

    UI.accountBusy = true;
    UI.accountMsg = null;
    triggerRender();

    try {
      await promoteCurrentUserToAdminWithSecret(secretVal);
      UI.accountBusy = false;
      UI.accountMsg = {
        type: 'ok',
        text: 'Permissão de Administrador ativada com sucesso! A aba Nuvem e Segurança já está liberada.'
      };
      triggerRender();
      showToast('Sua conta agora é Administrador! Aba Nuvem e Segurança liberada.', 'success');
    } catch (err) {
      console.error('Falha promoção Admin:', err);
      UI.accountBusy = false;
      const code = String(err?.code || '');
      if (code === 'permission-denied') {
        UI.accountMsg = {
          type: 'error',
          text: 'Chave Secreta incorreta (ou documento system_secrets/admin_key ainda não criado na aba Dados do Firestore).'
        };
      } else {
        UI.accountMsg = {
          type: 'error',
          text: 'Não foi possível validar a chave no momento. Verifique sua conexão.'
        };
      }
      triggerRender();
    }
  },

  async submitChangeAccountPassword(e) {
    e.preventDefault();
    if (!session.firestoreUser || !session.firestoreUser.email) return;
    const curPass = (document.getElementById('acc-current-pass')?.value || '').trim();
    const newPass = (document.getElementById('acc-new-pass')?.value || '').trim();
    const confPass = (document.getElementById('acc-confirm-pass')?.value || '').trim();

    if (newPass.length < 6) {
      UI.accountMsg = { type: 'error', text: 'A nova senha deve ter no mínimo 6 caracteres.' };
      triggerRender();
      return;
    }
    if (newPass !== confPass) {
      UI.accountMsg = { type: 'error', text: 'A confirmação da nova senha não confere.' };
      triggerRender();
      return;
    }

    UI.accountBusy = true;
    UI.accountMsg = null;
    triggerRender();

    try {
      const cred = EmailAuthProvider.credential(session.firestoreUser.email, curPass);
      await reauthenticateWithCredential(session.firestoreUser, cred);
      await updatePassword(session.firestoreUser, newPass);
      // Se havia aviso/senha provisória registrado pelo Admin, limpa automaticamente após a troca!
      if (session.firestoreUserDocRef && UI.userPasswordNotice) {
        try {
          await updateDoc(session.firestoreUserDocRef, {
            mustChangePassword: deleteField(),
            provisionalPasswordNote: deleteField(),
            adminPasswordNotice: deleteField(),
            passwordNoticeUpdatedAt: deleteField(),
            passwordNoticeBy: deleteField(),
            lastPasswordChangedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
          UI.userPasswordNotice = null;
        } catch (ignore) {}
      }
      UI.accountBusy = false;
      UI.accountMsg = { type: 'ok', text: 'Senha da sua conta atualizada com sucesso!' };
      triggerRender();
      showToast('Senha alterada com sucesso!', 'success');
    } catch (err) {
      console.error('Erro alterar senha:', err);
      UI.accountBusy = false;
      UI.accountMsg = { type: 'error', text: 'Senha atual incorreta. Verifique e tente novamente.' };
      triggerRender();
    }
  },

  async submitDeleteMyAccount(e) {
    e.preventDefault();
    if (!session.firestoreUser || !session.firestoreUser.email) return;

    const passInput = document.getElementById('acc-delete-confirm-pass');
    const curPass = (passInput?.value || '').trim();
    if (!curPass) {
      UI.accountMsg = { type: 'error', text: 'Digite sua senha atual para confirmar a exclusão definitiva da conta.' };
      triggerRender();
      return;
    }

    const uid = session.firestoreUser.uid;
    const deletedUsername = UI.currentUsername || 'Usuário';
    const userAuthObj = session.firestoreUser;

    UI.accountBusy = true;
    UI.accountMsg = null;
    triggerRender();

    try {
      // 1) Reautentica o usuário logado com a senha atual (se estiver errada, aborta antes de tocar no banco!)
      const cred = EmailAuthProvider.credential(userAuthObj.email, curPass);
      await reauthenticateWithCredential(userAuthObj, cred);

      // 2) Encerra imediatamente os listeners onSnapshot e filas de salvamento desta sessão
      session.pendingSaveQueue = null;
      session.isSavingInProgress = false;
      cleanupFirestoreSubscriptions();

      // 3) Apaga exclusivamente a carteira (portfolios/{uid}) e o perfil (users/{uid}) do usuário logado no Firestore
      // (Preserva system_secrets/admin_key e todas as demais contas intactas!)
      await deleteUsernameDirectoryIndexQuietly(deletedUsername, uid);
      await deletePortfolioAndChunks(uid);
      const myUserDoc = doc(session.firestoreDb, 'users', uid);
      await deleteDoc(myUserDoc);

      // 4) Exclui a conta no Firebase Authentication, liberando o nome de usuário para novo cadastro
      await deleteUser(userAuthObj);

      // 5) Limpa cache local específico deste UID e reseta estado em memória
      removeUserLocalCache(uid);
      session.firestoreUser = null;
      session.appState = createInitialPortfolioState();
      UI.accountBusy = false;
      UI.accountModalOpen = false;
      UI.accountMsg = null;
      UI.mobileMenuOpen = false;
      UI.vaultUnlocked = false;
      UI.currentUserUid = '';
      UI.currentUsername = '';
      UI.currentUserRole = 'user';
      UI.activeTab = 'dashboard';
      UI.authMode = 'login';
      UI.vaultError = '';
      UI.vaultNotice = `A conta "${deletedUsername}" e todos os seus dados foram excluídos permanentemente. O nome de usuário está livre.`;
      triggerRender();
    } catch (err) {
      console.error('Erro ao excluir conta:', err);
      UI.accountBusy = false;
      const code = String(err?.code || '');
      if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential'
      ) {
        UI.accountMsg = {
          type: 'error',
          text: 'Senha atual incorreta! Nenhum dado foi apagado.'
        };
      } else if (code === 'permission-denied') {
        UI.accountMsg = {
          type: 'error',
          text: 'Permissão negada no Firestore ao remover o perfil. Verifique se publicou a nova regra de delete em users/{userId}.'
        };
      } else {
        UI.accountMsg = {
          type: 'error',
          text: `Não foi possível concluir a exclusão da conta (${code || 'verifique sua conexão'}).`
        };
      }
      triggerRender();
    }
  },

  async dismissMyPasswordNotice() {
    if (!session.firestoreUserDocRef) {
      UI.userPasswordNotice = null;
      triggerRender();
      return;
    }
    try {
      await updateDoc(session.firestoreUserDocRef, {
        mustChangePassword: deleteField(),
        provisionalPasswordNote: deleteField(),
        adminPasswordNotice: deleteField(),
        passwordNoticeUpdatedAt: deleteField(),
        passwordNoticeBy: deleteField(),
        updatedAt: new Date().toISOString()
      });
      UI.userPasswordNotice = null;
      triggerRender();
      showToast('Aviso dispensado.', 'info');
    } catch (err) {
      console.error('Erro ao dispensar aviso:', err);
      UI.userPasswordNotice = null;
      triggerRender();
    }
  },

  // --- PAINEL ADMINISTRADOR: GESTÃO DE USUÁRIOS NO FIRESTORE ---
  async loadAdminUsersDirectory(showFeedback = false) {
    if (!isCurrentUserAdmin() || !session.firestoreDb) return;
    UI.adminUsersLoading = true;
    UI.adminUsersError = '';
    triggerRender();

    try {
      // Privacidade Caminho A (SEC-01/SEC-04/DAT-01): consulta APENAS a coleção `users` (com portfolioStats leves),
      // sem jamais baixar ou expor o conteúdo financeiro (`portfolios`) de terceiros!
      const usersSnap = await withTimeout(getDocs(collection(session.firestoreDb, 'users')), 10000, 'ADMIN_USERS_TIMEOUT');

      const list = [];
      usersSnap.forEach((uDoc) => {
        const uid = sanitizeSafeId(uDoc.id, 'uid_');
        const d = uDoc.data() || {};
        const st = d.portfolioStats && typeof d.portfolioStats === 'object' ? d.portfolioStats : {};
        const pStats = {
          exists: Boolean(d.portfolioStats),
          peopleCount: Number(st.peopleCount) || 0,
          loansCount: Number(st.loansCount) || 0,
          creditorsCount: Number(st.creditorsCount) || 0,
          payablesCount: Number(st.payablesCount) || 0,
          finAccountsCount: Number(st.finAccountsCount) || 0,
          finTxCount: Number(st.finTxCount) || 0,
          approxBytes: Number(st.approxBytes) || 0,
          updatedAt: st.updatedAt || d.updatedAt || '',
          lastAction: st.lastAction || ''
        };
        const uname = d.username || `usuario_${uid.slice(0, 6)}`;
        const slug = normalizeUsernameSlug(uname).replace(/[^a-z0-9._-]/g, '');
        const authReferenceEmail = d.recoveryEmail || (slug.length >= 3 ? `${slug}${USERNAME_INTERNAL_DOMAIN}` : '');
        list.push({
          uid,
          hasUserDoc: true,
          username: uname,
          hasRecoveryEmail: Boolean(d.hasRecoveryEmail || d.recoveryEmail),
          internalEmail: authReferenceEmail,
          role: d.role === 'admin' ? 'admin' : 'user',
          createdAt: d.createdAt || '',
          updatedAt: pStats.updatedAt || d.updatedAt || '',
          mustChangePassword: Boolean(d.mustChangePassword),
          provisionalPasswordNote: d.provisionalPasswordNote || '',
          adminPasswordNotice: d.adminPasswordNotice || '',
          passwordNoticeUpdatedAt: d.passwordNoticeUpdatedAt || '',
          passwordNoticeBy: d.passwordNoticeBy || '',
          portfolio: pStats
        });
      });

      list.sort((a, b) => {
        if (a.uid === UI.currentUserUid) return -1;
        if (b.uid === UI.currentUserUid) return 1;
        if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
        return String(a.username).localeCompare(String(b.username), 'pt-BR');
      });

      UI.adminUsersList = list;
      UI.adminUsersLoaded = true;
      UI.adminUsersLoading = false;
      UI.adminLastLoadedAt = formatDateTimeBR(new Date().toISOString());
      triggerRender();
      if (showFeedback) {
        showToast(`Lista atualizada (${list.length} conta${list.length === 1 ? '' : 's'})!`, 'success');
      }
    } catch (err) {
      console.error('Erro ao carregar lista de usuários Admin:', err);
      UI.adminUsersLoading = false;
      const code = String(err?.code || '');
      UI.adminUsersError = code === 'permission-denied'
        ? 'Permissão negada pelo Firestore ao listar perfis em users. Confirme se publicou as Regras de Segurança atualizadas.'
        : 'Não foi possível carregar os usuários cadastrados no momento. Verifique sua conexão e tente novamente.';
      triggerRender();
    }
  },

  confirmToggleAdminUserRole(targetUid) {
    if (!isCurrentUserAdmin()) return;
    if (targetUid === UI.currentUserUid) {
      showToast('Por segurança, você não pode remover o privilégio Admin da sua própria sessão ativa.', 'error');
      return;
    }
    const target = UI.adminUsersList.find((u) => u.uid === targetUid);
    if (!target) return;

    const nextRole = target.role === 'admin' ? 'user' : 'admin';
    UI.confirmModal = {
      title: nextRole === 'admin'
        ? `Promover "${target.username}" para Administrador?`
        : `Alterar "${target.username}" para Usuário Comum?`,
      message: nextRole === 'admin'
        ? `Atenção: "${target.username}" passará a ter acesso às abas Painel Administrador e Nuvem e Segurança.`
        : `"${target.username}" perderá o acesso às abas administrativas e continuará acessando apenas a própria carteira.`,
      confirmLabel: nextRole === 'admin' ? 'Sim, tornar Admin' : 'Sim, tornar Usuário',
      onConfirm: async () => {
        UI.confirmModal = null;
        UI.adminActionBusyUid = targetUid;
        triggerRender();
        try {
          const uRef = doc(session.firestoreDb, 'users', targetUid);
          await setDoc(
            uRef,
            {
              username: target.username,
              usernameLower: normalizeUsernameSlug(target.username),
              role: nextRole,
              updatedAt: new Date().toISOString()
            },
            { merge: true }
          );
          UI.adminActionBusyUid = '';
          await window.AppActions.loadAdminUsersDirectory(false);
          showToast(
            `Função de "${target.username}" alterada para ${nextRole === 'admin' ? 'Administrador' : 'Usuário'}!`,
            'success'
          );
        } catch (err) {
          console.error('Erro ao alterar função do usuário:', err);
          UI.adminActionBusyUid = '';
          triggerRender();
          showToast('Erro ao atualizar função no Firestore.', 'error');
        }
      }
    };
    triggerRender();
  },

  openAdminPasswordNoticeModal(targetUid) {
    if (!isCurrentUserAdmin()) return;
    const target = UI.adminUsersList.find((u) => u.uid === targetUid);
    if (!target) return;

    UI.adminPasswordModal = {
      uid: target.uid,
      username: target.username,
      internalEmail: target.internalEmail,
      mustChangePassword: target.mustChangePassword !== false,
      provisionalPasswordNote: target.provisionalPasswordNote || '',
      adminPasswordNotice:
        target.adminPasswordNotice ||
        'Solicitação do administrador: acesse Minha Conta e atualize sua senha de acesso.',
      busy: false,
      error: ''
    };
    triggerRender();
  },

  closeAdminPasswordNoticeModal() {
    UI.adminPasswordModal = null;
    triggerRender();
  },

  generateSuggestedTempPassword() {
    if (!UI.adminPasswordModal) return;
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    let out = 'Agi@';
    for (let i = 0; i < 6; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const inp = document.getElementById('adm-prov-pass-input');
    if (inp) inp.value = out;
    UI.adminPasswordModal.provisionalPasswordNote = out;
  },

  async submitAdminPasswordNoticeModal(e) {
    e.preventDefault();
    if (!isCurrentUserAdmin() || !UI.adminPasswordModal) return;
    const modal = UI.adminPasswordModal;

    const provPass = (document.getElementById('adm-prov-pass-input')?.value || '').trim();
    const noticeTxt = (document.getElementById('adm-pass-notice-input')?.value || '').trim();
    const mustChange = Boolean(document.getElementById('adm-must-change-chk')?.checked);

    if (!provPass && !noticeTxt && !mustChange) {
      modal.error = 'Preencha uma senha provisória/orientação ou marque a solicitação de troca de senha.';
      triggerRender();
      return;
    }

    modal.busy = true;
    modal.error = '';
    triggerRender();

    try {
      const uRef = doc(session.firestoreDb, 'users', modal.uid);
      await setDoc(
        uRef,
        {
          mustChangePassword: mustChange,
          provisionalPasswordNote: provPass,
          adminPasswordNotice: noticeTxt,
          passwordNoticeUpdatedAt: new Date().toISOString(),
          passwordNoticeBy: UI.currentUsername || 'Admin',
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      const targetName = modal.username;
      UI.adminPasswordModal = null;
      await window.AppActions.loadAdminUsersDirectory(false);
      showToast(`Aviso / orientação de senha gravado no perfil de "${targetName}"!`, 'success');
    } catch (err) {
      console.error('Erro ao gravar aviso de senha:', err);
      if (UI.adminPasswordModal) {
        UI.adminPasswordModal.busy = false;
        UI.adminPasswordModal.error = 'Falha ao gravar no Firestore. Verifique as permissões e sua conexão.';
      }
      triggerRender();
    }
  },

  async clearAdminUserPasswordNotice(targetUid) {
    if (!isCurrentUserAdmin()) return;
    const target = UI.adminUsersList.find((u) => u.uid === targetUid);
    if (!target) return;

    if (UI.adminPasswordModal) {
      UI.adminPasswordModal.busy = true;
      triggerRender();
    }

    try {
      const uRef = doc(session.firestoreDb, 'users', targetUid);
      await updateDoc(uRef, {
        mustChangePassword: deleteField(),
        provisionalPasswordNote: deleteField(),
        adminPasswordNotice: deleteField(),
        passwordNoticeUpdatedAt: deleteField(),
        passwordNoticeBy: deleteField(),
        updatedAt: new Date().toISOString()
      });
      UI.adminPasswordModal = null;
      await window.AppActions.loadAdminUsersDirectory(false);
      showToast(`Aviso de senha removido de "${target.username}".`, 'success');
    } catch (err) {
      console.error('Erro ao limpar aviso de senha:', err);
      if (UI.adminPasswordModal) UI.adminPasswordModal.busy = false;
      triggerRender();
      showToast('Não foi possível limpar o aviso de senha.', 'error');
    }
  },

  openAdminDeleteUserModal(targetUid) {
    if (!isCurrentUserAdmin()) return;
    if (targetUid === UI.currentUserUid) {
      showToast('Para excluir sua própria conta liberando seu usuário no Auth, use "Minha Conta → Excluir Minha Conta".', 'info');
      window.AppActions.openAccountModal();
      return;
    }
    const target = UI.adminUsersList.find((u) => u.uid === targetUid);
    if (!target) return;

    UI.adminDeleteUserModal = {
      uid: target.uid,
      username: target.username,
      internalEmail: target.internalEmail,
      role: target.role,
      peopleCount: target.portfolio?.peopleCount || 0,
      loansCount: target.portfolio?.loansCount || 0,
      creditorsCount: target.portfolio?.creditorsCount || 0,
      payablesCount: target.portfolio?.payablesCount || 0,
      busy: false,
      error: ''
    };
    triggerRender();
  },

  closeAdminDeleteUserModal() {
    UI.adminDeleteUserModal = null;
    triggerRender();
  },

  async executeAdminDeleteUser(e) {
    if (e) e.preventDefault();
    if (!isCurrentUserAdmin() || !UI.adminDeleteUserModal) return;
    const modal = UI.adminDeleteUserModal;

    if (modal.uid === UI.currentUserUid) {
      modal.error = 'Use Minha Conta para excluir sua própria conta ativa.';
      triggerRender();
      return;
    }

    modal.busy = true;
    modal.error = '';
    triggerRender();

    try {
      // Apaga índice de username, carteira + eventuais chunks (portfolios/{uid}) e perfil (users/{uid}) no Firestore
      await deleteUsernameDirectoryIndexQuietly(modal.username, modal.uid);
      await deletePortfolioAndChunks(modal.uid);
      await deleteDoc(doc(session.firestoreDb, 'users', modal.uid));
      removeUserLocalCache(modal.uid);

      const removedName = modal.username;
      UI.adminDeleteUserModal = null;
      await window.AppActions.loadAdminUsersDirectory(false);
      showToast(
        `Perfil e carteira de "${removedName}" excluídos do Firestore!`,
        'success'
      );
    } catch (err) {
      console.error('Erro ao excluir usuário pelo Painel Admin:', err);
      if (UI.adminDeleteUserModal) {
        UI.adminDeleteUserModal.busy = false;
        UI.adminDeleteUserModal.error =
          'Erro ao apagar documentos no Firestore. Verifique se publicou as novas Regras de Segurança.';
      }
      triggerRender();
    }
  },

  copyTextQuick(val, label = 'Copiado!') {
    copyTextToClipboard(val, label);
  },

  // ======================================================================
  // AÇÕES DO MÓDULO CONTROLE FINANCEIRO (100% INDEPENDENTE DE EMPRÉSTIMOS)
  // ======================================================================
  // --- TELA DE BOAS-VINDAS / APRESENTAÇÃO EM MÚLTIPLAS ETAPAS (ONBOARDING) ---
  openWelcomeTour(startStep = 0) {
    UI.accountModalOpen = false;
    UI.mobileMenuOpen = false;
    UI.welcomeModalOpen = true;
    UI.welcomeStep = Math.max(0, Math.min(3, Number(startStep) || 0));
    UI.welcomeSelectedModule = UI.appModule || 'loans';
    UI.welcomeDontShowAgain = false;
    UI.welcomeBusy = false;
    triggerRender();
  },

  setWelcomeStep(stepIdx) {
    UI.welcomeStep = Math.max(0, Math.min(3, Number(stepIdx) || 0));
    triggerRender();
  },

  selectWelcomeStartModule(mod) {
    UI.welcomeSelectedModule = mod === 'finance' ? 'finance' : 'loans';
    triggerRender();
  },

  toggleWelcomeDontShowAgain(checkedVal = null) {
    UI.welcomeDontShowAgain = checkedVal === null ? !UI.welcomeDontShowAgain : Boolean(checkedVal);
    triggerRender();
  },

  async finishWelcomeTour(skipDirectly = false) {
    const chosenModule = skipDirectly
      ? (UI.appModule || 'loans')
      : (UI.welcomeSelectedModule === 'finance' ? 'finance' : 'loans');
    const dontShow = Boolean(UI.welcomeDontShowAgain);

    UI.welcomeBusy = true;
    triggerRender();

    if (UI.currentUserUid) {
      saveWelcomeDismissedLocal(UI.currentUserUid, dontShow);
    }

    if (session.firestoreUserDocRef && UI.currentUserUid) {
      try {
        await updateDoc(session.firestoreUserDocRef, {
          onboardingDismissed: dontShow,
          preferredStartModule: chosenModule,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        console.warn('Aviso ao gravar preferência de boas-vindas no perfil:', err);
      }
    }

    UI.welcomeBusy = false;
    UI.welcomeModalOpen = false;
    await window.AppActions.setAppModule(chosenModule);
  },

  async setAppModule(targetModule) {
    clearFinanceTxSelection();
    const nextMod = targetModule === 'finance' ? 'finance' : 'loans';
    UI.appModule = nextMod;
    UI.mobileMenuOpen = false;

    if (nextMod === 'finance') {
      const globalTabs = ['backup', 'admin', 'cloud'];
      if (!UI.activeTab.startsWith('fin_') && !globalTabs.includes(UI.activeTab)) {
        UI.activeTab = 'fin_dash';
      }
      if (!isCurrentUserAdmin() && (UI.activeTab === 'admin' || UI.activeTab === 'cloud')) {
        UI.activeTab = 'fin_dash';
      }
      // Inicializa conta e categorias padrão SOMENTE no primeiro acesso de contas vazias/novas
      const seededNow = ensureFinanceSeededOnAccess(session.appState);
      if (seededNow && UI.vaultUnlocked && session.firestoreUser && session.firestorePortfolioRef) {
        await persistState(
          { ...session.appState },
          'Controle Financeiro inicializado com conta e categorias padrão',
          'Controle Financeiro ativado com categorias e conta inicial!'
        );
        return;
      }
    } else {
      if (UI.activeTab.startsWith('fin_')) {
        UI.activeTab = 'dashboard';
      }
      if (!isCurrentUserAdmin() && (UI.activeTab === 'admin' || UI.activeTab === 'cloud')) {
        UI.activeTab = 'dashboard';
      }
    }
    triggerRender();
  },

  async persistFinanceState(nextFinObj, actionDescription, toastMsg = 'Alteração salva no Controle Financeiro!') {
    const normalized = normalizeFinanceState(nextFinObj, UI.todayISO || getTodayISO());
    await persistState(
      { ...session.appState, finance: normalized },
      actionDescription,
      toastMsg
    );
  },

  shiftFinMonth(stateKey, delta) {
    const cur = UI[stateKey] || (UI.todayISO || getTodayISO()).slice(0, 7);
    const nextYM = addMonthsToYM(cur, Number(delta) || 0);
    UI[stateKey] = nextYM;
    if (stateKey === 'finSelectedMonth') {
      UI.finHoveredPieSlice = null;
    }
    triggerRender();
  },

  inspectFinPie(kind, name, amount, pct) {
    UI.finHoveredPieSlice = { kind, name, amount: Number(amount) || 0, pct: Number(pct) || 0 };
    triggerRender();
  },

  inspectFinPieFromEl(el) {
    if (!el || !el.dataset) return;
    UI.finHoveredPieSlice = {
      kind: el.dataset.pieKind === 'income' ? 'income' : 'expense',
      name: el.dataset.pieName || 'Categoria',
      amount: Number(el.dataset.pieTotal) || 0,
      pct: Number(el.dataset.piePct) || 0
    };
    triggerRender();
  },

  // --- DASHBOARDS CUSTOMIZÁVEIS (REMOVER, INCLUIR, REORDENAR) ---
  openFinWidgetsModal() {
    ensureFinanceSeededOnAccess(session.appState);
    UI.finWidgetsModalOpen = true;
    triggerRender();
  },

  closeFinWidgetsModal() {
    UI.finWidgetsModalOpen = false;
    triggerRender();
  },

  async toggleFinWidget(widgetId, forceState = null) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const nextWidgets = (fin.dashboardWidgets || []).map((w) => {
      if (w.id !== widgetId) return w;
      const enabled = forceState === null ? !w.enabled : Boolean(forceState);
      return { ...w, enabled };
    });
    await window.AppActions.persistFinanceState(
      { ...fin, dashboardWidgets: nextWidgets },
      'Layout do painel financeiro atualizado',
      forceState === false ? 'Dash removido do painel (você pode reativá-lo quando quiser).' : 'Painel atualizado!'
    );
  },

  async moveFinWidget(widgetId, direction) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const list = [...(fin.dashboardWidgets || [])].sort((a, b) => a.order - b.order);
    const idx = list.findIndex((w) => w.id === widgetId);
    const swapIdx = idx + (direction === 'up' ? -1 : 1);
    if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return;
    const temp = list[idx];
    list[idx] = list[swapIdx];
    list[swapIdx] = temp;
    const reindexed = list.map((w, i) => ({ ...w, order: i }));
    await window.AppActions.persistFinanceState(
      { ...fin, dashboardWidgets: reindexed },
      'Ordem dos dashboards financeiros alterada',
      null
    );
  },

  async addFinWidgetFromCatalog(type) {
    const meta = FIN_WIDGET_CATALOG[type];
    if (!meta) return;
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const list = [...(fin.dashboardWidgets || [])];

    // Se já existir um dash desse tipo desativado, apenas reativa-o em vez de duplicar desnecessariamente
    const disabledMatch = list.find((w) => w.type === type && w.enabled === false);
    let nextWidgets;
    if (disabledMatch) {
      nextWidgets = list.map((w) => (w.id === disabledMatch.id ? { ...w, enabled: true } : w));
    } else {
      nextWidgets = [
        ...list,
        {
          id: generateId(`w_${type}_`),
          type,
          title: meta.title,
          enabled: true,
          order: list.length
        }
      ];
    }
    UI.finWidgetsModalOpen = false;
    await window.AppActions.persistFinanceState(
      { ...fin, dashboardWidgets: nextWidgets },
      `Dash "${meta.title}" incluído no painel`,
      `Dash "${meta.title}" incluído no painel!`
    );
  },

  // --- LANÇAMENTOS MANUAIS (ENTRADA, SAÍDA, TRANSFERÊNCIA, ESTORNO/AJUSTE) ---
  openFinTxModal(txId = null, presetKind = 'expense', presetSubType = 'regular') {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const existing = txId ? (fin.transactions || []).find((t) => t.id === txId) : null;
    const firstAccId =
      UI.finAccountFilter !== 'all' && fin.accounts.some((a) => a.id === UI.finAccountFilter)
        ? UI.finAccountFilter
        : (fin.accounts[0]?.id || '');
    const secondAccId = fin.accounts.find((a) => a.id !== firstAccId)?.id || firstAccId;
    const activeKind = existing ? existing.kind : presetKind;
    const matchingCat = (fin.categories || []).find((c) => c.kind === (activeKind === 'income' ? 'income' : 'expense'))?.id || '';

    UI.finTxModal = {
      mode: existing ? 'edit' : 'create',
      data: existing
        ? { ...existing }
        : {
            id: '',
            kind: activeKind,
            subType: presetSubType || 'regular',
            date: UI.todayISO,
            amount: '',
            description:
              presetSubType === 'adjustment'
                ? 'Ajuste manual de saldo'
                : presetSubType === 'refund'
                ? 'Estorno / Reembolso'
                : '',
            accountId: firstAccId,
            toAccountId: secondAccId,
            categoryId: activeKind === 'transfer' ? '' : matchingCat,
            transferPairId: '',
            pairedTxId: '',
            pairedAccountId: '',
            status: 'pending',
            fitid: '',
            source: 'manual',
            notes: ''
          }
    };
    triggerRender();
  },

  closeFinTxModal() {
    UI.finTxModal = null;
    triggerRender();
  },

  onFinTxModalKindChange(newKind) {
    if (!UI.finTxModal) return;
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO) || createDefaultFinanceState(UI.todayISO);
    // Preserva valores já digitados na tela antes de re-renderizar as categorias correspondentes
    UI.finTxModal.data.kind = newKind;
    UI.finTxModal.data.date = document.getElementById('ftx-date')?.value || UI.finTxModal.data.date;
    UI.finTxModal.data.amount = document.getElementById('ftx-amount')?.value || UI.finTxModal.data.amount;
    UI.finTxModal.data.description = document.getElementById('ftx-desc')?.value || UI.finTxModal.data.description;
    UI.finTxModal.data.accountId = document.getElementById('ftx-acc')?.value || UI.finTxModal.data.accountId;
    UI.finTxModal.data.status = document.getElementById('ftx-status')?.value || UI.finTxModal.data.status;
    UI.finTxModal.data.subType = document.getElementById('ftx-subtype')?.value || 'regular';
    UI.finTxModal.data.notes = document.getElementById('ftx-notes')?.value || UI.finTxModal.data.notes;

    if (newKind === 'transfer') {
      UI.finTxModal.data.categoryId = '';
      if (!UI.finTxModal.data.toAccountId || UI.finTxModal.data.toAccountId === UI.finTxModal.data.accountId) {
        UI.finTxModal.data.toAccountId = fin.accounts.find((a) => a.id !== UI.finTxModal.data.accountId)?.id || '';
      }
    } else {
      const validCats = (fin.categories || []).filter((c) => c.kind === newKind);
      if (!validCats.some((c) => c.id === UI.finTxModal.data.categoryId)) {
        UI.finTxModal.data.categoryId = validCats[0]?.id || '';
      }
    }
    triggerRender();
  },

  async submitFinTxModal(e) {
    e.preventDefault();
    if (!UI.finTxModal) return;
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);

    const kind = document.getElementById('ftx-kind')?.value || 'expense';
    const subType = kind === 'transfer' ? 'regular' : (document.getElementById('ftx-subtype')?.value || 'regular');
    const dateVal = document.getElementById('ftx-date')?.value || UI.todayISO;
    const amount = Math.max(0.01, round2(Number(document.getElementById('ftx-amount')?.value) || 0));
    const description = (document.getElementById('ftx-desc')?.value || '').trim();
    const accountId = document.getElementById('ftx-acc')?.value || '';
    const toAccountId = kind === 'transfer' ? (document.getElementById('ftx-to-acc')?.value || '') : '';
    const categoryId = kind === 'transfer' ? '' : (document.getElementById('ftx-cat')?.value || '');
    const status = document.getElementById('ftx-status')?.value === 'pending' ? 'pending' : 'paid';
    const notes = (document.getElementById('ftx-notes')?.value || '').trim();

    const amtCheck = sanitizeMoney(document.getElementById('ftx-amount')?.value, { min: 0.01, max: 999999999.99 });
    if (!isValidCalendarISO(dateVal)) {
      showToast('Informe uma data válida no calendário para o lançamento.', 'error');
      return;
    }
    if (!amtCheck.ok) {
      showToast(
        amtCheck.reason === 'ABOVE_MAX'
          ? 'Valor acima do limite permitido. Confira se não digitou dígitos extras por engano.'
          : 'Informe um valor válido maior que R$ 0,00.',
        'error'
      );
      return;
    }
    if (!description) {
      showToast('Informe uma descrição para o lançamento.', 'error');
      return;
    }
    if (!accountId) {
      showToast('Selecione uma conta bancária.', 'error');
      return;
    }
    if (kind === 'transfer') {
      if (!toAccountId || accountId === toAccountId) {
        showToast('Para transferência, selecione contas de origem e destino diferentes.', 'error');
        return;
      }
    }

    const isCreate = UI.finTxModal.mode === 'create';
    const txId = isCreate ? generateId('tx_') : sanitizeSafeId(UI.finTxModal.data.id, 'tx_');
    const existingTx = !isCreate ? (fin.transactions || []).find((t) => t.id === txId) : null;
    const isPairedEdit = Boolean(existingTx && existingTx.transferPairId && existingTx.pairedTxId);

    const txObj = {
      id: txId,
      kind: isPairedEdit ? existingTx.kind : kind,
      subType: isPairedEdit ? 'regular' : subType,
      date: dateVal,
      ym: dateVal.slice(0, 7),
      amount,
      description,
      accountId: isPairedEdit ? existingTx.accountId : accountId,
      toAccountId: isPairedEdit ? '' : toAccountId,
      categoryId: isPairedEdit ? '' : categoryId,
      transferPairId: isPairedEdit ? existingTx.transferPairId : '',
      pairedTxId: isPairedEdit ? existingTx.pairedTxId : '',
      pairedAccountId: isPairedEdit ? existingTx.pairedAccountId : '',
      status,
      fitid: UI.finTxModal.data.fitid || '',
      source: UI.finTxModal.data.source || 'manual',
      notes
    };

    let syncedPartnerAmount = false;
    const nextTxs = isCreate
      ? [...(fin.transactions || []), txObj]
      : (fin.transactions || []).map((t) => {
          if (t.id === txId) return txObj;
          if (isPairedEdit && t.id === existingTx.pairedTxId && round2(t.amount) !== round2(amount)) {
            syncedPartnerAmount = true;
            return { ...t, amount };
          }
          return t;
        });

    UI.finTxModal = null;
    await window.AppActions.persistFinanceState(
      { ...fin, transactions: nextTxs },
      isCreate
        ? `Lançamento "${description}" (${formatBRL(amount)}) criado`
        : `Lançamento "${description}" atualizado${syncedPartnerAmount ? ' (valor sincronizado na outra ponta da transferência)' : ''}`,
      isCreate
        ? `Lançamento de ${formatBRL(amount)} salvo como Não conciliado!`
        : syncedPartnerAmount
        ? `Lançamento atualizado e valor sincronizado (${formatBRL(amount)}) na outra ponta da transferência!`
        : 'Lançamento atualizado!'
    );
  },

  async toggleFinTxStatus(txId) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const target = (fin.transactions || []).find((t) => t.id === txId);
    if (!target) return;
    const nextSt = target.status === 'paid' ? 'pending' : 'paid';
    const nextTxs = (fin.transactions || []).map((t) =>
      t.id === txId ? { ...t, status: nextSt } : t
    );
    await window.AppActions.persistFinanceState(
      { ...fin, transactions: nextTxs },
      `Conciliação de "${target.description}" alterada para ${nextSt === 'paid' ? 'Conciliado' : 'Não conciliado'}`,
      `Marcado como ${nextSt === 'paid' ? '✓ Conciliado' : '⏳ Não conciliado'}!`
    );
  },

  async pairSelectedFinTxsAsTransfer() {
    ensureFinanceSeededOnAccess(session.appState);
    const visible = window.AppActions.getVisibleFinanceTransactions();
    const selectedSet = new Set(Array.isArray(UI.finSelectedTxIds) ? UI.finSelectedTxIds : []);
    const chosen = visible.filter((t) => selectedSet.has(t.id));
    const check = evaluateTransferPairCandidate(chosen);
    if (!check.canPair) {
      showToast(check.reason || 'Seleção inválida para amarrar transferência.', 'error');
      return;
    }

    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const { outTx, inTx } = check;
    const newPairId = generateId('pair_');

    const nextTxs = (fin.transactions || []).map((t) => {
      if (t.id === outTx.id) {
        return {
          ...t,
          subType: 'regular',
          categoryId: '',
          transferPairId: newPairId,
          pairedTxId: inTx.id,
          pairedAccountId: inTx.accountId
        };
      }
      if (t.id === inTx.id) {
        return {
          ...t,
          subType: 'regular',
          categoryId: '',
          transferPairId: newPairId,
          pairedTxId: outTx.id,
          pairedAccountId: outTx.accountId
        };
      }
      return t;
    });

    UI.finSelectedTxIds = [];
    await window.AppActions.persistFinanceState(
      { ...fin, transactions: nextTxs },
      `Transferência amarrada (${formatBRL(outTx.amount)}: ${outTx.accountName} → ${inTx.accountName})`,
      `Transferência vinculada com sucesso (${outTx.accountName} → ${inTx.accountName} • ${formatBRL(outTx.amount)})!`
    );
  },

  async unlinkFinTxTransferPair(txId, closeModalAfter = false) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const target = (fin.transactions || []).find((t) => t.id === txId);
    if (!target || !target.transferPairId) return;

    const pairId = target.transferPairId;
    const nextTxs = (fin.transactions || []).map((t) => {
      if (t.transferPairId === pairId || t.id === target.pairedTxId || t.id === txId) {
        return {
          ...t,
          transferPairId: '',
          pairedTxId: '',
          pairedAccountId: ''
        };
      }
      return t;
    });

    if (closeModalAfter) {
      UI.finTxModal = null;
    }
    await window.AppActions.persistFinanceState(
      { ...fin, transactions: nextTxs },
      `Vínculo de transferência desfeito (${formatBRL(target.amount)})`,
      'Transferência desvinculada! Os dois lançamentos voltaram a ser Entrada e Saída independentes.'
    );
  },

  getVisibleFinanceTransactions() {
    const ov = computeFinanceOverview(UI.finSelectedMonth);
    const q = (UI.finSearch || '').trim().toLowerCase();
    return ov.transactions.filter((t) => {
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
  },

  toggleFinTxSelection(txId) {
    const cur = new Set(Array.isArray(UI.finSelectedTxIds) ? UI.finSelectedTxIds : []);
    if (cur.has(txId)) cur.delete(txId);
    else cur.add(txId);
    UI.finSelectedTxIds = Array.from(cur);
    triggerRender();
  },

  toggleSelectAllVisibleFinTxs() {
    const visible = window.AppActions.getVisibleFinanceTransactions().slice(0, UI.finTxRenderLimit || DEFAULT_PAGE_LIMIT);
    const visibleIds = visible.map((t) => t.id);
    if (visibleIds.length === 0) return;

    const curSet = new Set(Array.isArray(UI.finSelectedTxIds) ? UI.finSelectedTxIds : []);
    const allVisibleSelected = visibleIds.every((id) => curSet.has(id));

    if (allVisibleSelected) {
      // Desmarca apenas os visíveis no filtro atual
      visibleIds.forEach((id) => curSet.delete(id));
      UI.finSelectedTxIds = Array.from(curSet);
    } else {
      // Marca exatamente todos os lançamentos visíveis no filtro atual
      UI.finSelectedTxIds = [...visibleIds];
    }
    triggerRender();
  },

  clearFinTxSelection() {
    UI.finSelectedTxIds = [];
    triggerRender();
  },

  confirmBulkDeleteFinTxs() {
    const visible = window.AppActions.getVisibleFinanceTransactions();
    const visibleIdSet = new Set(visible.map((t) => t.id));
    const selectedSet = new Set(Array.isArray(UI.finSelectedTxIds) ? UI.finSelectedTxIds : []);
    // Garante que apenas itens visíveis no filtro atual sejam excluídos em massa
    const targets = visible.filter((t) => selectedSet.has(t.id) && visibleIdSet.has(t.id));

    if (targets.length === 0) {
      showToast('Selecione ao menos um lançamento visível na lista para excluir.', 'error');
      return;
    }

    const totalExp = round2(targets.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0));
    const totalInc = round2(targets.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0));
    const summaryParts = [];
    if (totalInc > 0) summaryParts.push(`Entradas: +${formatBRL(totalInc)}`);
    if (totalExp > 0) summaryParts.push(`Saídas: -${formatBRL(totalExp)}`);
    const impactText = summaryParts.length > 0 ? ` (${summaryParts.join(' • ')})` : '';

    UI.confirmModal = {
      title: `Excluir ${targets.length} lançamento(s) selecionado(s)?`,
      message: `Esta ação removerá permanentemente ${targets.length} lançamento(s) visível(is) no filtro atual${impactText}. Deseja continuar?`,
      confirmLabel: `Sim, excluir (${targets.length})`,
      onConfirm: async () => {
        UI.confirmModal = null;
        ensureFinanceSeededOnAccess(session.appState);
        const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
        const removeIdSet = new Set(targets.map((t) => t.id));
        let unlinkedCount = 0;
        const nextTxs = (fin.transactions || [])
          .filter((t) => !removeIdSet.has(t.id))
          .map((t) => {
            if (t.pairedTxId && removeIdSet.has(t.pairedTxId)) {
              unlinkedCount += 1;
              return { ...t, transferPairId: '', pairedTxId: '', pairedAccountId: '' };
            }
            return t;
          });

        const nextBudgets = { ...(fin.budgets || {}) };
        Object.entries(nextBudgets).forEach(([ymKey, bVal]) => {
          if (!bVal || typeof bVal !== 'object') return;
          nextBudgets[ymKey] = {
            ...bVal,
            fixedExpenses: Array.isArray(bVal.fixedExpenses)
              ? bVal.fixedExpenses.map((fe) =>
                  fe.launchedTxId && removeIdSet.has(fe.launchedTxId)
                    ? { ...fe, launchedTxId: '' }
                    : fe
                )
              : [],
            fixedIncomes: Array.isArray(bVal.fixedIncomes)
              ? bVal.fixedIncomes.map((fi) =>
                  fi.launchedTxId && removeIdSet.has(fi.launchedTxId)
                    ? { ...fi, launchedTxId: '' }
                    : fi
                )
              : []
          };
        });

        UI.finSelectedTxIds = [];
        await window.AppActions.persistFinanceState(
          { ...fin, transactions: nextTxs, budgets: nextBudgets },
          `Exclusão em massa de ${targets.length} lançamento(s)`,
          unlinkedCount > 0
            ? `${targets.length} lançamento(s) excluído(s) (${unlinkedCount} contrapartida(s) desvinculada(s) automaticamente).`
            : `${targets.length} lançamento(s) excluído(s) com sucesso!`
        );
      }
    };
    triggerRender();
  },

  confirmDeleteFinTx(txId) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const tx = (fin.transactions || []).find((t) => t.id === txId);
    if (!tx) return;
    const hasPartner = Boolean(tx.transferPairId && tx.pairedTxId);

    UI.confirmModal = {
      title: `Excluir "${tx.description}"?`,
      message: hasPartner
        ? `O lançamento de ${formatBRL(tx.amount)} (${formatDateBR(tx.date)}) está vinculado como transferência. Ao excluí-lo, a outra ponta permanecerá na conta dela e será desvinculada automaticamente.`
        : `O lançamento de ${formatBRL(tx.amount)} (${formatDateBR(tx.date)}) será removido permanentemente.`,
      confirmLabel: 'Sim, excluir lançamento',
      onConfirm: async () => {
        UI.confirmModal = null;
        const nextTxs = (fin.transactions || [])
          .filter((t) => t.id !== txId)
          .map((t) =>
            t.pairedTxId === txId
              ? { ...t, transferPairId: '', pairedTxId: '', pairedAccountId: '' }
              : t
          );
        const nextBudgets = { ...(fin.budgets || {}) };
        Object.entries(nextBudgets).forEach(([ymKey, bVal]) => {
          if (!bVal || typeof bVal !== 'object') return;
          nextBudgets[ymKey] = {
            ...bVal,
            fixedExpenses: Array.isArray(bVal.fixedExpenses)
              ? bVal.fixedExpenses.map((fe) =>
                  fe.launchedTxId === txId ? { ...fe, launchedTxId: '' } : fe
                )
              : [],
            fixedIncomes: Array.isArray(bVal.fixedIncomes)
              ? bVal.fixedIncomes.map((fi) =>
                  fi.launchedTxId === txId ? { ...fi, launchedTxId: '' } : fi
                )
              : []
          };
        });
        UI.finSelectedTxIds = (UI.finSelectedTxIds || []).filter((id) => id !== txId);
        await window.AppActions.persistFinanceState(
          { ...fin, transactions: nextTxs, budgets: nextBudgets },
          `Lançamento "${tx.description}" removido`,
          hasPartner ? 'Lançamento removido e outra ponta da transferência desvinculada.' : 'Lançamento removido.'
        );
      }
    };
    triggerRender();
  },

  // --- IMPORTAÇÃO EXCLUSIVA DE EXTRATO OFX COM DETECÇÃO DE DUPLICIDADE ---
  triggerFinOfxImport() {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    if (!fin.accounts || fin.accounts.length === 0) {
      showToast('Cadastre ao menos uma conta bancária antes de importar um arquivo OFX.', 'error');
      return;
    }
    document.getElementById('hidden-ofx-file')?.click();
  },

  handleFinOfxFileSelect(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const fileName = file.name || 'extrato.ofx';
    if (!fileName.toLowerCase().endsWith('.ofx')) {
      showToast('Formato inválido: a importação aceita exclusivamente arquivos bancários .OFX.', 'error');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const decodedText = decodeOFXArrayBuffer(ev.target.result);
      const parsed = parseOFXFileContent(decodedText);
      if (parsed.error) {
        showToast(parsed.error, 'error');
        return;
      }
      ensureFinanceSeededOnAccess(session.appState);
      const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
      const defaultAccId =
        UI.finAccountFilter !== 'all' && fin.accounts.some((a) => a.id === UI.finAccountFilter)
          ? UI.finAccountFilter
          : (fin.accounts[0]?.id || '');

      const evaluatedItems = window.AppActions.evaluateOfxDuplicates(parsed.transactions, defaultAccId, fin);
      UI.finOfxModal = {
        fileName,
        bankName: parsed.bankName || '',
        accountId: defaultAccId,
        hideDuplicates: true,
        items: evaluatedItems
      };
      triggerRender();
    };
    reader.readAsArrayBuffer(file);
    event.target.value = '';
  },

  evaluateOfxDuplicates(rawItems, accountId, finState) {
    const existingForAcc = (finState.transactions || []).filter((t) => t.accountId === accountId);
    const fitidSet = new Set(existingForAcc.map((t) => (t.fitid || '').trim()).filter(Boolean));
    const sigWithoutFitidSet = new Set(
      existingForAcc
        .filter((t) => !(t.fitid || '').trim())
        .map((t) => `${t.date}::${Number(t.amount).toFixed(2)}::${String(t.description || '').trim().toLowerCase()}`)
    );
    const seenBatchFitids = new Set();

    const defaultIncCat = (finState.categories || []).find((c) => c.kind === 'income')?.id || '';
    const defaultExpCat = (finState.categories || []).find((c) => c.kind === 'expense')?.id || '';

    return (rawItems || []).map((it) => {
      const cleanFit = String(it.fitid || '').trim();
      const hasFitMatch = Boolean(cleanFit && (fitidSet.has(cleanFit) || seenBatchFitids.has(cleanFit)));
      if (cleanFit) seenBatchFitids.add(cleanFit);

      const sig = `${it.date}::${Number(it.amount).toFixed(2)}::${String(it.description || '').trim().toLowerCase()}`;
      // Só usa assinatura textual quando o item não possui FITID distinto (evita omitir 2 compras iguais legítimas no mesmo dia)
      const hasSigMatch = !cleanFit && sigWithoutFitidSet.has(sig);
      const isDuplicate = hasFitMatch || hasSigMatch;
      const dupReason = hasFitMatch ? 'FITID já importado' : hasSigMatch ? 'Mesma data, valor e descrição' : '';

      return {
        ...it,
        isDuplicate,
        dupReason,
        selected: !isDuplicate,
        categoryId: it.categoryId || (it.kind === 'income' ? defaultIncCat : defaultExpCat)
      };
    });
  },

  toggleOfxItemKind(tempId) {
    if (!UI.finOfxModal) return;
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO) || createDefaultFinanceState(UI.todayISO);
    const firstInc = (fin.categories || []).find((c) => c.kind === 'income')?.id || '';
    const firstExp = (fin.categories || []).find((c) => c.kind === 'expense')?.id || '';
    UI.finOfxModal.items = (UI.finOfxModal.items || []).map((it) => {
      if (it.tempId !== tempId) return it;
      const nextKind = it.kind === 'income' ? 'expense' : 'income';
      const curCat = (fin.categories || []).find((c) => c.id === it.categoryId);
      const nextCat = curCat && curCat.kind === nextKind ? curCat.id : (nextKind === 'income' ? firstInc : firstExp);
      return { ...it, kind: nextKind, categoryId: nextCat };
    });
    triggerRender();
  },

  onOfxAccountChange(nextAccId) {
    if (!UI.finOfxModal) return;
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    UI.finOfxModal.accountId = nextAccId;
    UI.finOfxModal.items = window.AppActions.evaluateOfxDuplicates(UI.finOfxModal.items, nextAccId, fin);
    triggerRender();
  },

  toggleOfxHideDuplicates() {
    if (!UI.finOfxModal) return;
    UI.finOfxModal.hideDuplicates = !UI.finOfxModal.hideDuplicates;
    triggerRender();
  },

  toggleOfxItemSelection(tempId) {
    if (!UI.finOfxModal) return;
    UI.finOfxModal.items = UI.finOfxModal.items.map((it) =>
      it.tempId === tempId ? { ...it, selected: !it.selected } : it
    );
    triggerRender();
  },

  setOfxItemCategory(tempId, catId) {
    if (!UI.finOfxModal) return;
    UI.finOfxModal.items = UI.finOfxModal.items.map((it) =>
      it.tempId === tempId ? { ...it, categoryId: catId } : it
    );
  },

  setOfxSelectMode(mode) {
    if (!UI.finOfxModal) return;
    if (mode === 'all') {
      // Quando o usuário escolhe forçar inclusão de todos, mostra também os duplicados para transparência
      UI.finOfxModal.hideDuplicates = false;
    }
    UI.finOfxModal.items = UI.finOfxModal.items.map((it) => {
      if (mode === 'non_dup') return { ...it, selected: !it.isDuplicate };
      if (mode === 'all') return { ...it, selected: true };
      return { ...it, selected: false };
    });
    triggerRender();
  },

  closeFinOfxModal() {
    UI.finOfxModal = null;
    triggerRender();
  },

  async confirmFinOfxImport() {
    if (!UI.finOfxModal) return;
    const modal = UI.finOfxModal;
    const chosen = (modal.items || []).filter((it) => it.selected);
    if (chosen.length === 0) {
      showToast('Nenhum lançamento selecionado para importar.', 'error');
      return;
    }
    if (!modal.accountId) {
      showToast('Selecione a conta bancária de destino.', 'error');
      return;
    }

    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const importedTxs = chosen.map((it, idx) => ({
      id: generateId(`tx_ofx_${idx}_`),
      kind: it.kind === 'income' ? 'income' : 'expense',
      subType: 'regular',
      date: it.date,
      ym: it.date.slice(0, 7),
      amount: round2(it.amount),
      description: it.description,
      accountId: modal.accountId,
      toAccountId: '',
      categoryId: it.categoryId || '',
      status: 'paid',
      fitid: it.fitid || '',
      source: 'ofx',
      notes: `Importado via OFX (${modal.fileName})`
    }));

    UI.finOfxModal = null;
    clearFinanceTxSelection();
    UI.finAccountFilter = modal.accountId;
    await window.AppActions.persistFinanceState(
      { ...fin, transactions: [...(fin.transactions || []), ...importedTxs] },
      `Extrato OFX importado (${importedTxs.length} lançamento(s) de ${modal.fileName})`,
      `${importedTxs.length} lançamento(s) importado(s) com sucesso!`
    );
  },

  // --- CONTAS BANCÁRIAS (COM SALDO INICIAL DATADO + "FORA DO ORÇAMENTO") ---
  openFinAccountModal(accId = null) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const existing = accId ? (fin.accounts || []).find((a) => a.id === accId) : null;
    const colors = Object.keys(COLOR_THEMES);

    UI.finAccountModal = {
      mode: existing ? 'edit' : 'create',
      data: existing
        ? { ...existing }
        : {
            id: '',
            name: '',
            institution: '',
            accountType: 'checking',
            initialBalance: 0,
            initialBalanceDate: `${(UI.todayISO || getTodayISO()).slice(0, 7)}-01`,
            excludeFromBudget: false,
            color: colors[(fin.accounts?.length || 0) % colors.length],
            notes: ''
          }
    };
    triggerRender();
  },

  closeFinAccountModal() {
    UI.finAccountModal = null;
    triggerRender();
  },

  async submitFinAccountModal(e) {
    e.preventDefault();
    if (!UI.finAccountModal) return;
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);

    const name = (document.getElementById('facc-name')?.value || '').trim();
    const institution = (document.getElementById('facc-inst')?.value || '').trim();
    const accountType = document.getElementById('facc-type')?.value || 'checking';
    const initialBalance = round2(Number(document.getElementById('facc-init-bal')?.value) || 0);
    const initialBalanceDate = document.getElementById('facc-init-date')?.value || `${(UI.todayISO || getTodayISO()).slice(0, 7)}-01`;
    const excludeFromBudget = Boolean(document.getElementById('facc-excluded')?.checked);
    const color = document.getElementById('facc-color')?.value || 'teal';
    const notes = (document.getElementById('facc-notes')?.value || '').trim();

    if (!name) {
      showToast('Informe o nome de identificação da conta.', 'error');
      return;
    }

    const isCreate = UI.finAccountModal.mode === 'create';
    const accId = isCreate ? generateId('acc_') : sanitizeSafeId(UI.finAccountModal.data.id, 'acc_');
    const accObj = {
      id: accId,
      name,
      institution,
      accountType,
      initialBalance,
      initialBalanceDate,
      excludeFromBudget,
      color,
      notes
    };

    const nextAccounts = isCreate
      ? [...(fin.accounts || []), accObj]
      : (fin.accounts || []).map((a) => (a.id === accId ? accObj : a));

    UI.finAccountModal = null;
    await window.AppActions.persistFinanceState(
      { ...fin, accounts: nextAccounts },
      isCreate ? `Conta bancária "${name}" cadastrada` : `Conta bancária "${name}" atualizada`,
      isCreate ? `Conta "${name}" adicionada!` : `Conta "${name}" atualizada!`
    );
  },

  async toggleFinAccountExcluded(accId) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const acc = (fin.accounts || []).find((a) => a.id === accId);
    if (!acc) return;
    const nextVal = !acc.excludeFromBudget;
    const nextAccounts = (fin.accounts || []).map((a) =>
      a.id === accId ? { ...a, excludeFromBudget: nextVal } : a
    );
    await window.AppActions.persistFinanceState(
      { ...fin, accounts: nextAccounts },
      `Conta "${acc.name}" marcada como ${nextVal ? 'Fora do orçamento' : 'No orçamento'}`,
      nextVal
        ? `"${acc.name}" agora está Fora do orçamento (isolada do resumo principal).`
        : `"${acc.name}" voltou a integrar o saldo e resumo principal!`
    );
  },

  openAccountTransactionsView(accId) {
    clearFinanceTxSelection();
    UI.finAccountFilter = accId || 'all';
    UI.activeTab = 'fin_tx';
    triggerRender();
  },

  confirmDeleteFinAccount(accId) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const acc = (fin.accounts || []).find((a) => a.id === accId);
    if (!acc) return;
    if ((fin.accounts || []).length <= 1) {
      showToast('Mantenha ao menos uma conta cadastrada no Controle Financeiro.', 'error');
      return;
    }
    const linkedCount = (fin.transactions || []).filter(
      (t) => t.accountId === accId || t.toAccountId === accId
    ).length;

    UI.confirmModal = {
      title: `Excluir conta "${acc.name}"?`,
      message:
        linkedCount > 0
          ? `Esta conta possui ${linkedCount} lançamento(s) vinculado(s). Deseja excluir a conta e seus lançamentos exclusivos?`
          : `Deseja remover a conta "${acc.name}"?`,
      confirmLabel: 'Sim, excluir conta',
      onConfirm: async () => {
        UI.confirmModal = null;
        const nextAccounts = (fin.accounts || []).filter((a) => a.id !== accId);
        const survivingIds = new Set(nextAccounts.map((a) => a.id));
        const nextTxs = (fin.transactions || []).filter((t) => {
          if (t.kind !== 'transfer') return t.accountId !== accId;
          // Mantém transferência se ao menos uma das pontas ainda existir; remove se ambas ficaram órfãs
          return survivingIds.has(t.accountId) || survivingIds.has(t.toAccountId);
        });
        if (UI.finAccountFilter === accId) UI.finAccountFilter = 'all';
        if (UI.finReportAccountScope === accId) UI.finReportAccountScope = 'budget_only';
        await window.AppActions.persistFinanceState(
          { ...fin, accounts: nextAccounts, transactions: nextTxs },
          `Conta "${acc.name}" excluída`,
          `Conta "${acc.name}" removida.`
        );
      }
    };
    triggerRender();
  },

  openFinTransferModal(fromAccId = null) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    if ((fin.accounts || []).length < 2) {
      showToast('Cadastre pelo menos 2 contas bancárias/carteiras para realizar transferências entre contas.', 'info');
      window.AppActions.openFinAccountModal();
      return;
    }
    const src = fromAccId || fin.accounts[0]?.id || '';
    const dst = fin.accounts.find((a) => a.id !== src)?.id || '';
    UI.finTransferModal = {
      data: {
        fromAccountId: src,
        toAccountId: dst,
        amount: '',
        date: UI.todayISO,
        description: 'Transferência entre contas',
        notes: ''
      }
    };
    triggerRender();
  },

  closeFinTransferModal() {
    UI.finTransferModal = null;
    triggerRender();
  },

  async submitFinTransferModal(e) {
    e.preventDefault();
    if (!UI.finTransferModal) return;
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);

    const fromAccountId = document.getElementById('ftr-from')?.value || '';
    const toAccountId = document.getElementById('ftr-to')?.value || '';
    const amount = Math.max(0.01, round2(Number(document.getElementById('ftr-amount')?.value) || 0));
    const dateVal = document.getElementById('ftr-date')?.value || UI.todayISO;
    const description = (document.getElementById('ftr-desc')?.value || '').trim() || 'Transferência entre contas';
    const notes = (document.getElementById('ftr-notes')?.value || '').trim();

    const trAmtCheck = sanitizeMoney(document.getElementById('ftr-amount')?.value, { min: 0.01, max: 999999999.99 });
    if (!isValidCalendarISO(dateVal)) {
      showToast('Informe uma data válida no calendário para a transferência.', 'error');
      return;
    }
    if (!trAmtCheck.ok) {
      showToast('Informe um valor válido para a transferência.', 'error');
      return;
    }
    if (!fromAccountId || !toAccountId || fromAccountId === toAccountId) {
      showToast('Escolha contas de origem e destino diferentes.', 'error');
      return;
    }
    const fromAccObj = (fin.accounts || []).find((a) => a.id === fromAccountId);
    const toAccObj = (fin.accounts || []).find((a) => a.id === toAccountId);
    if (fromAccObj && dateVal < (fromAccObj.initialBalanceDate || '1970-01-01')) {
      showToast(`Data anterior ao saldo inicial de "${fromAccObj.name}" (${formatDateBR(fromAccObj.initialBalanceDate)}).`, 'error');
      return;
    }
    if (toAccObj && dateVal < (toAccObj.initialBalanceDate || '1970-01-01')) {
      showToast(`Data anterior ao saldo inicial de "${toAccObj.name}" (${formatDateBR(toAccObj.initialBalanceDate)}).`, 'error');
      return;
    }

    const txObj = {
      id: generateId('tx_tr_'),
      kind: 'transfer',
      subType: 'regular',
      date: dateVal,
      ym: dateVal.slice(0, 7),
      amount,
      description,
      accountId: fromAccountId,
      toAccountId,
      categoryId: '',
      status: 'pending',
      fitid: '',
      source: 'manual',
      notes
    };

    UI.finTransferModal = null;
    await window.AppActions.persistFinanceState(
      { ...fin, transactions: [...(fin.transactions || []), txObj] },
      `Transferência de ${formatBRL(amount)} registrada`,
      `Transferência de ${formatBRL(amount)} realizada (neutra em receitas/despesas)!`
    );
  },

  // --- ORÇAMENTO POR CATEGORIA, GASTOS FIXOS & RECEITAS FIXAS MENSAIS ---
  async saveFinCategoryBudgetLimit(categoryId, rawValue) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const ym = UI.finBudgetMonth || UI.finSelectedMonth;
    const curBudget = fin.budgets?.[ym] || { categoryLimits: {}, fixedExpenses: [], fixedIncomes: [] };
    const nextLimits = { ...(curBudget.categoryLimits || {}) };
    const val = round2(Number(rawValue) || 0);

    if (val > 0) nextLimits[categoryId] = val;
    else delete nextLimits[categoryId];

    await window.AppActions.persistFinanceState(
      {
        ...fin,
        budgets: {
          ...(fin.budgets || {}),
          [ym]: { ...curBudget, categoryLimits: nextLimits }
        }
      },
      `Meta de orçamento atualizada (${formatYMShort(ym)})`,
      val > 0 ? `Meta de ${formatBRL(val)} salva para ${formatYMShort(ym)}!` : 'Limite removido desta categoria.'
    );
  },

  openFinFixedModal(fixedId = null, presetKind = 'expense') {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const ym = UI.finBudgetMonth || UI.finSelectedMonth;
    const curBudget = fin.budgets?.[ym] || { categoryLimits: {}, fixedExpenses: [], fixedIncomes: [] };

    let fixedKind = presetKind === 'income' ? 'income' : 'expense';
    let existing = null;
    if (fixedId) {
      const foundExp = (curBudget.fixedExpenses || []).find((f) => f.id === fixedId);
      const foundInc = (curBudget.fixedIncomes || []).find((f) => f.id === fixedId);
      if (presetKind === 'income' && foundInc) {
        existing = foundInc;
        fixedKind = 'income';
      } else if (foundExp) {
        existing = foundExp;
        fixedKind = 'expense';
      } else if (foundInc) {
        existing = foundInc;
        fixedKind = 'income';
      }
    }

    const matchingCats = (fin.categories || []).filter((c) => c.kind === fixedKind);

    UI.finFixedModal = {
      mode: existing ? 'edit' : 'create',
      fixedKind,
      ym,
      data: existing
        ? { ...existing }
        : {
            id: '',
            name: '',
            amount: '',
            categoryId: matchingCats[0]?.id || '',
            accountId: fin.accounts[0]?.id || '',
            dueDay: fixedKind === 'income' ? 5 : 10,
            active: true,
            launchedTxId: ''
          }
    };
    triggerRender();
  },

  closeFinFixedModal() {
    UI.finFixedModal = null;
    triggerRender();
  },

  async submitFinFixedModal(e) {
    e.preventDefault();
    if (!UI.finFixedModal) return;
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const ym = UI.finFixedModal.ym || UI.finBudgetMonth || UI.finSelectedMonth;
    const fixedKind = UI.finFixedModal.fixedKind === 'income' ? 'income' : 'expense';
    const isInc = fixedKind === 'income';
    const curBudget = fin.budgets?.[ym] || { categoryLimits: {}, fixedExpenses: [], fixedIncomes: [] };

    const name = (document.getElementById('ffix-name')?.value || '').trim();
    const amount = Math.max(0.01, round2(Number(document.getElementById('ffix-amount')?.value) || 0));
    const dueDay = Math.max(1, Math.min(31, Math.round(Number(document.getElementById('ffix-day')?.value) || (isInc ? 5 : 10))));
    const categoryId = document.getElementById('ffix-cat')?.value || '';
    const accountId = document.getElementById('ffix-acc')?.value || fin.accounts[0]?.id || '';
    const active = Boolean(document.getElementById('ffix-active')?.checked);

    if (!name) {
      showToast(
        isInc
          ? 'Informe a descrição da receita fixa (ex.: Salário, Pró-labore, Aluguel Recebido).'
          : 'Informe a descrição do gasto fixo (ex.: Aluguel, Energia, Internet).',
        'error'
      );
      return;
    }

    const isCreate = UI.finFixedModal.mode === 'create';
    const idPrefix = isInc ? 'fixinc_' : 'fix_';
    const fixId = isCreate ? generateId(`${idPrefix}${ym}_`) : sanitizeSafeId(UI.finFixedModal.data.id, idPrefix);
    const fixObj = {
      id: fixId,
      name,
      amount,
      dueDay,
      categoryId,
      accountId,
      active,
      launchedTxId: UI.finFixedModal.data.launchedTxId || ''
    };

    const listKey = isInc ? 'fixedIncomes' : 'fixedExpenses';
    const curList = curBudget[listKey] || [];
    const nextList = isCreate ? [...curList, fixObj] : curList.map((f) => (f.id === fixId ? fixObj : f));
    const labelNoun = isInc ? 'Receita fixa' : 'Gasto fixo';
    const doneAdj = isInc ? (isCreate ? 'adicionada' : 'atualizada') : (isCreate ? 'adicionado' : 'atualizado');

    UI.finFixedModal = null;
    await window.AppActions.persistFinanceState(
      {
        ...fin,
        budgets: {
          ...(fin.budgets || {}),
          [ym]: { ...curBudget, [listKey]: nextList }
        }
      },
      `${labelNoun} "${name}" ${doneAdj} (${formatYMShort(ym)})`,
      `${labelNoun} "${name}" ${doneAdj}!`
    );
  },

  async copyPreviousMonthFixedExpenses() {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const ym = UI.finBudgetMonth || UI.finSelectedMonth;
    const prevYM = addMonthsToYM(ym, -1);
    const prevBudget = fin.budgets?.[prevYM];
    const hasPrevExp = Boolean(prevBudget && Array.isArray(prevBudget.fixedExpenses) && prevBudget.fixedExpenses.length > 0);
    const hasPrevInc = Boolean(prevBudget && Array.isArray(prevBudget.fixedIncomes) && prevBudget.fixedIncomes.length > 0);
    const hasPrevLim = Boolean(prevBudget && prevBudget.categoryLimits && Object.keys(prevBudget.categoryLimits).length > 0);

    if (!hasPrevExp && !hasPrevInc && !hasPrevLim) {
      showToast(`Não há receitas fixas, gastos fixos ou metas cadastrados em ${formatYMShort(prevYM)} para copiar.`, 'info');
      return;
    }

    const curBudget = fin.budgets?.[ym] || { categoryLimits: {}, fixedExpenses: [], fixedIncomes: [] };
    const existingExpNames = new Set((curBudget.fixedExpenses || []).map((x) => x.name.toLowerCase()));
    const existingIncNames = new Set((curBudget.fixedIncomes || []).map((x) => x.name.toLowerCase()));

    const copiedExp = (prevBudget.fixedExpenses || [])
      .filter((x) => !existingExpNames.has(x.name.toLowerCase()))
      .map((x, idx) => ({
        ...x,
        id: generateId(`fix_${ym}_${idx}_`),
        launchedTxId: ''
      }));

    const copiedInc = (prevBudget.fixedIncomes || [])
      .filter((x) => !existingIncNames.has(x.name.toLowerCase()))
      .map((x, idx) => ({
        ...x,
        id: generateId(`fixinc_${ym}_${idx}_`),
        launchedTxId: ''
      }));

    const mergedLimits = { ...(prevBudget.categoryLimits || {}), ...(curBudget.categoryLimits || {}) };

    await window.AppActions.persistFinanceState(
      {
        ...fin,
        budgets: {
          ...(fin.budgets || {}),
          [ym]: {
            categoryLimits: mergedLimits,
            fixedExpenses: [...(curBudget.fixedExpenses || []), ...copiedExp],
            fixedIncomes: [...(curBudget.fixedIncomes || []), ...copiedInc]
          }
        }
      },
      `Planejamento fixo e metas copiados de ${formatYMShort(prevYM)} para ${formatYMShort(ym)}`,
      `Copiado de ${formatYMShort(prevYM)}: ${copiedInc.length} receita(s) fixa(s) e ${copiedExp.length} gasto(s) fixo(s)!`
    );
  },

  async launchFinFixedAsTransaction(fixedId, fixedKind = 'expense') {
    if (session.isModalSubmitting) return;
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const ym = UI.finBudgetMonth || UI.finSelectedMonth;
    const curBudget = fin.budgets?.[ym] || { categoryLimits: {}, fixedExpenses: [], fixedIncomes: [] };
    const isInc = fixedKind === 'income' || Boolean((curBudget.fixedIncomes || []).some((f) => f.id === fixedId));
    const listKey = isInc ? 'fixedIncomes' : 'fixedExpenses';
    const fe = (curBudget[listKey] || []).find((f) => f.id === fixedId);
    if (!fe) return;

    const labelNoun = isInc ? 'Receita fixa' : 'Gasto fixo';
    const alreadyExists = fe.launchedTxId && (fin.transactions || []).some((t) => t.id === fe.launchedTxId);
    const performLaunch = async () => {
      if (session.isModalSubmitting) return;
      session.isModalSubmitting = true;
      try {
        const [yNum, mNum] = ym.split('-').map(Number);
        const maxDay = new Date(yNum, mNum, 0).getDate();
        const dayClamped = String(Math.min(fe.dueDay || (isInc ? 5 : 10), maxDay)).padStart(2, '0');
        const txDate = `${ym}-${dayClamped}`;
        const newTxId = generateId(isInc ? 'tx_fixinc_' : 'tx_fix_');

        const txObj = {
          id: newTxId,
          kind: isInc ? 'income' : 'expense',
          subType: 'regular',
          date: txDate,
          ym,
          amount: round2(fe.amount),
          description: `${fe.name}`,
          accountId: fe.accountId || fin.accounts[0]?.id || '',
          toAccountId: '',
          categoryId: fe.categoryId || '',
          status: 'pending',
          fitid: '',
          source: isInc ? 'fixed_income' : 'fixed_expense',
          notes: `${labelNoun} mensal (${formatYMShort(ym)})`
        };

        const nextFixed = (curBudget[listKey] || []).map((item) =>
          item.id === fixedId ? { ...item, launchedTxId: newTxId } : item
        );

        await window.AppActions.persistFinanceState(
          {
            ...fin,
            transactions: [...(fin.transactions || []), txObj],
            budgets: {
              ...(fin.budgets || {}),
              [ym]: { ...curBudget, [listKey]: nextFixed }
            }
          },
          `${labelNoun} "${fe.name}" lançada no extrato de ${formatYMShort(ym)}`,
          `${labelNoun} "${fe.name}" registrada em Lançamentos!`
        );
      } finally {
        session.isModalSubmitting = false;
      }
    };

    if (alreadyExists) {
      UI.confirmModal = {
        title: `"${fe.name}" já possui lançamento neste mês`,
        message: `Este item fixo já possui um lançamento vinculado em ${formatYMShort(ym)}. Deseja gerar mais um lançamento mesmo assim?`,
        confirmLabel: 'Sim, lançar novamente',
        onConfirm: async () => {
          UI.confirmModal = null;
          await performLaunch();
        }
      };
      triggerRender();
      return;
    }

    await performLaunch();
  },

  confirmDeleteFinFixed(fixedId, fixedKind = 'expense') {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const ym = UI.finBudgetMonth || UI.finSelectedMonth;
    const curBudget = fin.budgets?.[ym] || { categoryLimits: {}, fixedExpenses: [], fixedIncomes: [] };
    const isInc = fixedKind === 'income' || Boolean((curBudget.fixedIncomes || []).some((f) => f.id === fixedId));
    const listKey = isInc ? 'fixedIncomes' : 'fixedExpenses';
    const fe = (curBudget[listKey] || []).find((f) => f.id === fixedId);
    if (!fe) return;

    const labelLower = isInc ? 'receita fixa' : 'gasto fixo';
    UI.confirmModal = {
      title: `Excluir ${labelLower} "${fe.name}"?`,
      message: `Remover "${fe.name}" (${formatBRL(fe.amount)}) da lista de ${isInc ? 'receitas fixas' : 'gastos fixos'} de ${formatYMShort(ym)}?`,
      confirmLabel: `Remover ${labelLower}`,
      onConfirm: async () => {
        UI.confirmModal = null;
        const nextFixed = (curBudget[listKey] || []).filter((x) => x.id !== fixedId);
        await window.AppActions.persistFinanceState(
          {
            ...fin,
            budgets: {
              ...(fin.budgets || {}),
              [ym]: { ...curBudget, [listKey]: nextFixed }
            }
          },
          `${isInc ? 'Receita fixa' : 'Gasto fixo'} "${fe.name}" removido`,
          isInc ? 'Receita fixa removida.' : 'Gasto fixo removido.'
        );
      }
    };
    triggerRender();
  },

  // --- CATEGORIAS SEPARADAS POR NATUREZA (RECEITAS E DESPESAS) ---
  openFinCategoryModal(catId = null, defaultKind = 'expense') {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const existing = catId ? (fin.categories || []).find((c) => c.id === catId) : null;

    UI.finCategoryModal = {
      mode: existing ? 'edit' : 'create',
      data: existing
        ? { ...existing }
        : {
            id: '',
            name: '',
            kind: defaultKind === 'income' ? 'income' : 'expense',
            color: defaultKind === 'income' ? 'emerald' : 'teal'
          }
    };
    triggerRender();
  },

  closeFinCategoryModal() {
    UI.finCategoryModal = null;
    triggerRender();
  },

  async submitFinCategoryModal(e) {
    e.preventDefault();
    if (!UI.finCategoryModal) return;
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);

    const name = (document.getElementById('fcat-name')?.value || '').trim();
    const kind = document.getElementById('fcat-kind')?.value === 'income' ? 'income' : 'expense';
    const color = document.getElementById('fcat-color')?.value || 'teal';

    if (!name) {
      showToast('Informe o nome da categoria.', 'error');
      return;
    }

    const isCreate = UI.finCategoryModal.mode === 'create';
    const catId = isCreate ? generateId(`cat_${kind}_`) : sanitizeSafeId(UI.finCategoryModal.data.id, 'cat_');
    const catObj = { id: catId, name, kind, color };

    const nextCats = isCreate
      ? [...(fin.categories || []), catObj]
      : (fin.categories || []).map((c) => (c.id === catId ? catObj : c));

    UI.finCategoryModal = null;
    await window.AppActions.persistFinanceState(
      { ...fin, categories: nextCats },
      isCreate ? `Categoria de ${kind === 'income' ? 'Receita' : 'Despesa'} "${name}" criada` : `Categoria "${name}" atualizada`,
      isCreate ? `Categoria "${name}" criada!` : `Categoria "${name}" atualizada!`
    );
  },

  confirmDeleteFinCategory(catId) {
    ensureFinanceSeededOnAccess(session.appState);
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO);
    const cat = (fin.categories || []).find((c) => c.id === catId);
    if (!cat) return;

    UI.confirmModal = {
      title: `Excluir categoria "${cat.name}"?`,
      message: `Os lançamentos já registrados nesta categoria não serão apagados — passarão apenas a aparecer como "Sem Categoria".`,
      confirmLabel: 'Excluir categoria',
      onConfirm: async () => {
        UI.confirmModal = null;
        const nextCats = (fin.categories || []).filter((c) => c.id !== catId);
        if (UI.finCategoryFilter === catId) UI.finCategoryFilter = 'all';
        await window.AppActions.persistFinanceState(
          { ...fin, categories: nextCats },
          `Categoria "${cat.name}" removida`,
          `Categoria "${cat.name}" excluída.`
        );
      }
    };
    triggerRender();
  },

  // --- EXPORTAÇÃO DE RELATÓRIOS DO CONTROLE FINANCEIRO (CSV & PDF A4) ---
  exportFinanceReportCSV() {
    const rep = buildFinanceReportPayload();
    const headers = [
      'Data', 'Competência', 'Natureza', 'Subtipo', 'Descrição', 'Conta Origem',
      'Conta Destino', 'Fora do Orçamento', 'Categoria', 'Status', 'Origem', 'Valor (R$)'
    ];
    const kindMap = { income: 'Receita (Entrada)', expense: 'Despesa (Saída)', transfer: 'Transferência' };
    const rows = rep.periodTxs.map((t) => [
      formatDateBR(t.date),
      formatYMShort(t.ym),
      escapeCSVCell(t.isPairedTransfer ? `Transferência Vinculada (${t.kind === 'expense' ? 'Saída' : 'Entrada'})` : (kindMap[t.kind] || t.kind)),
      escapeCSVCell(t.isPairedTransfer ? 'Par Vinculado' : (getTxSubTypeLabel(t.subType) || 'Normal')),
      escapeCSVCell(t.description || ''),
      escapeCSVCell(t.accountName || ''),
      escapeCSVCell(t.isPairedTransfer ? t.pairedAccountName : (t.toAccountName || '')),
      t.accountExcluded ? 'Sim' : 'Não',
      escapeCSVCell(t.categoryName || ''),
      t.status === 'paid' ? 'Conciliado' : 'Não conciliado',
      t.source === 'ofx' ? 'OFX' : t.source === 'fixed_expense' ? 'Gasto Fixo' : 'Manual',
      (t.kind === 'expense' ? -t.amount : t.amount).toFixed(2).replace('.', ',')
    ]);

    const csv = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safePeriod = rep.periodLabel.replace(/[^a-zA-Z0-9]/g, '_');
    a.download = `agicontrol_relatorio_financeiro_${safePeriod}_${UI.todayISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Relatório Financeiro CSV exportado com sucesso!');
  },

  printFinanceReportPDF() {
    const rep = buildFinanceReportPayload();
    try {
      const pdfDoc = generateVectorFinanceReportPDF(rep);
      if (pdfDoc) {
        const safePeriod = rep.periodLabel.replace(/[^a-zA-Z0-9]/g, '_');
        pdfDoc.save(`AgiControl_Relatorio_Financeiro_${safePeriod}_${UI.todayISO}.pdf`);
        showToast('PDF Vetorial A4 do Controle Financeiro baixado!', 'success');
        return;
      }
    } catch (err) {
      console.error('Erro ao gerar PDF financeiro:', err);
    }
    const printContainer = document.getElementById('print-only-statement');
    if (printContainer) {
      printContainer.innerHTML = renderFinanceReportPrintFallbackHTML(rep);
    }
    window.print();
  },

  openEncryptedExportModal() {
    UI.vaultPasswordModal = {
      mode: 'encrypt_export',
      envelope: null,
      filename: `cofre_backup_${UI.currentUsername || 'carteira'}_${UI.todayISO}.vault.json`,
      error: '',
      busy: false
    };
    triggerRender();
  },

  closeVaultPasswordModal() {
    UI.vaultPasswordModal = null;
    triggerRender();
  },

  async submitVaultPasswordModal(e) {
    if (e) e.preventDefault();
    const modal = UI.vaultPasswordModal;
    if (!modal) return;
    const pass = (document.getElementById('vpm-password-input')?.value || '').trim();
    if (!pass) {
      modal.error = 'Informe a senha para continuar.';
      triggerRender();
      return;
    }

    modal.busy = true;
    modal.error = '';
    triggerRender();

    try {
      if (modal.mode === 'encrypt_export') {
        if (pass.length < 4) {
          modal.busy = false;
          modal.error = 'Escolha uma senha de pelo menos 4 caracteres para proteger o backup.';
          triggerRender();
          return;
        }
        const env = await encryptStateToEnvelope(session.appState, pass);
        const blob = new Blob([JSON.stringify(env, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = modal.filename || `cofre_backup_${UI.todayISO}.vault.json`;
        a.click();
        URL.revokeObjectURL(url);
        UI.vaultPasswordModal = null;
        triggerRender();
        showToast('Backup Criptografado (.vault.json) exportado com sucesso!');
        return;
      }

      if (modal.mode === 'decrypt_import' && modal.envelope) {
        const decryptedState = await decryptEnvelopeToState(modal.envelope, pass);
        UI.vaultPasswordModal = null;
        await persistState(
          decryptedState,
          `Carteira restaurada via Backup Criptografado (${modal.filename || '.vault.json'})`,
          `Backup descriptografado e salvo na sua conta (${decryptedState.people.length} cliente(s) e ${decryptedState.loans.length} contrato(s))!`
        );
        return;
      }
    } catch (err) {
      console.error('Erro ao processar senha do backup:', err);
      if (UI.vaultPasswordModal) {
        UI.vaultPasswordModal.busy = false;
        UI.vaultPasswordModal.error =
          'Senha incorreta para este arquivo .vault.json! Digite a mesma Senha Mestra usada quando você exportou o backup.';
      }
      triggerRender();
    }
  },

  async exportEncryptedBackupJSON() {
    window.AppActions.openEncryptedExportModal();
  },

  exportBackupJSON() {
    const blob = new Blob([JSON.stringify(session.appState, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_carteira_${UI.currentUsername || 'usuario'}_${UI.todayISO}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON exportado! Guarde em local seguro.', 'success');
  },

  triggerImportJSON() {
    document.getElementById('hidden-json-file')?.click();
  },

  handleImportJSON(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const fileName = file.name || 'backup.json';
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);

        // Se o arquivo for um Backup Criptografado (.vault.json com AES-256-GCM):
        if (isEncryptedVaultEnvelope(parsed)) {
          // Tenta primeiro chave automática por UID; se foi gerado com Senha Mestra (versões v8/v9 ou senha customizada), abre modal pedindo a senha!
          try {
            const autoDec = await decryptEnvelopeToState(parsed, UI.currentUserUid);
            if (autoDec) {
              await persistState(
                autoDec,
                `Carteira restaurada via Backup Criptografado (${fileName})`,
                'Backup criptografado importado e salvo na sua conta!'
              );
              return;
            }
          } catch {
            UI.accountModalOpen = false;
            UI.vaultPasswordModal = {
              mode: 'decrypt_import',
              envelope: parsed,
              filename: fileName,
              error: '',
              busy: false
            };
            triggerRender();
            return;
          }
        }

        // Se for um JSON padrão aberto:
        const norm = normalizeOrMigrateState(parsed.data || parsed);
        if (!norm) {
          showToast('Arquivo JSON inválido ou formato não reconhecido.', 'error');
          return;
        }
        UI.accountModalOpen = false;
        await persistState(
          norm,
          `Carteira restaurada via Backup JSON (${fileName})`,
          `Backup importado com sucesso (${norm.people.length} cliente(s) e ${norm.loans.length} contrato(s))!`
        );
      } catch {
        showToast('Erro ao ler o arquivo JSON. Verifique se o arquivo é válido.', 'error');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  },

  exportGeneralCSV() {
    const recPort = computePortfolio('all', 'receivables');
    const payPort = computePortfolio('all', 'payables');
    const headers = [
      'Tipo Fluxo', 'Cliente / Banco', 'Contato / Conta', 'Contrato', 'Nº Parcela', 'Competência',
      'Vencimento', 'Valor Original (R$)', 'Valor Efetivo (R$)', 'Amortização Principal (R$)', 'Juros (R$)',
      'Status', 'Data Pagamento', 'Observação'
    ];
    const stMap = { paid: 'Pago', upcoming: 'A Vencer', today: 'Vence Hoje', overdue: 'Atrasado' };
    const buildRow = (i, flowLabel) => [
      escapeCSVCell(flowLabel),
      escapeCSVCell(i.personName || ''),
      escapeCSVCell(i.personPhone || ''),
      escapeCSVCell(i.loanName || ''),
      escapeCSVCell(i.label),
      formatYMShort(i.ym),
      formatDateBR(i.dueDate),
      (Number(i.scheduledAmount ?? i.amount) || 0).toFixed(2).replace('.', ','),
      i.amount.toFixed(2).replace('.', ','),
      (Number(i.amortizationPart) || 0).toFixed(2).replace('.', ','),
      (Number(i.interestPart) || 0).toFixed(2).replace('.', ','),
      stMap[i.status] || i.status,
      i.paid ? formatDateBR(i.receivedDate) : '',
      escapeCSVCell(i.note || '')
    ];

    const rows = [
      ...recPort.scopedInstallments.map((i) => buildRow(i, 'A Receber (Cliente)')),
      ...payPort.scopedInstallments.map((i) => buildRow(i, 'A Pagar (Meu Banco)'))
    ];

    const csv = '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agicontrol_planilha_${UI.currentUsername || 'carteira'}_${UI.todayISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Planilha CSV completa (Clientes + Bancos) exportada!');
  },

  confirmClearEmptyVault() {
    UI.confirmModal = {
      title: 'Zerar Minha Carteira?',
      message: 'Atenção: isso removerá todos os clientes, contratos e parcelas salvos na sua conta atual. Recomendamos exportar um Backup JSON antes se quiser guardar uma cópia.',
      confirmLabel: 'Sim, zerar minha carteira',
      onConfirm: async () => {
        UI.confirmModal = null;
        const emptyState = createInitialPortfolioState();
        await persistState(emptyState, 'Carteira zerada manualmente pelo usuário', 'Sua carteira foi zerada com sucesso.');
      }
    };
    triggerRender();
  }
};

export function attachGlobalActions() {
  window.AppActions = AppActions;
}
