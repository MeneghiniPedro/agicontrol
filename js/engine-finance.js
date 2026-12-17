// ============================================================================
// AgiControl v1.2.0 — Motor do Controle Financeiro, Saldos Datados, Pares & OFX
// ============================================================================
import { COLOR_THEMES, FIN_WIDGET_CATALOG } from './config.js?v=1.2.0';
import {
  getTodayISO,
  sanitizeSafeId,
  round2,
  isValidCalendarISO,
  sanitizeMoney,
  repairMojibakeUTF8,
  decodeOFXEntities,
  parseOFXAmountSafe,
  generateId,
  formatBRL,
  addMonthsToYM
} from './utils.js?v=1.2.0';
import { UI, session } from './state.js?v=1.2.0';

export function createDefaultFinanceState(todayISO = getTodayISO()) {
  const ym = String(todayISO || getTodayISO()).slice(0, 7);
  const startOfMonthISO = `${ym}-01`;
  return {
    accounts: [
      {
        id: 'acc_default_1',
        name: 'Conta Corrente Principal',
        institution: 'Banco Principal',
        accountType: 'checking', // 'checking' | 'credit_card' | 'savings' | 'cash' | 'investment' | 'card'
        initialBalance: 0,
        initialBalanceDate: startOfMonthISO,
        excludeFromBudget: false,
        color: 'teal',
        notes: 'Conta inicial padrão (você pode editar nome, saldo inicial e data)'
      }
    ],
    categories: [
      { id: 'cat_inc_salary', name: 'Salário / Pró-labore', kind: 'income', color: 'emerald' },
      { id: 'cat_inc_services', name: 'Serviços / Renda Extra', kind: 'income', color: 'teal' },
      { id: 'cat_inc_other', name: 'Rendimentos / Outras Receitas', kind: 'income', color: 'blue' },
      { id: 'cat_exp_housing', name: 'Moradia & Aluguel', kind: 'expense', color: 'blue' },
      { id: 'cat_exp_food', name: 'Alimentação & Mercado', kind: 'expense', color: 'amber' },
      { id: 'cat_exp_transport', name: 'Transporte & Combustível', kind: 'expense', color: 'indigo' },
      { id: 'cat_exp_utilities', name: 'Água, Energia & Internet', kind: 'expense', color: 'teal' },
      { id: 'cat_exp_subs', name: 'Assinaturas & Serviços', kind: 'expense', color: 'purple' },
      { id: 'cat_exp_health', name: 'Saúde & Farmácia', kind: 'expense', color: 'rose' },
      { id: 'cat_exp_leisure', name: 'Lazer & Compras', kind: 'expense', color: 'emerald' },
      { id: 'cat_exp_other', name: 'Outras Despesas', kind: 'expense', color: 'slate' }
    ],
    transactions: [],
    budgets: {
      [ym]: {
        categoryLimits: {},
        fixedExpenses: [],
        fixedIncomes: []
      }
    },
    dashboardWidgets: [
      { id: 'w_month_balance', type: 'month_balance', title: FIN_WIDGET_CATALOG.month_balance.title, enabled: true, order: 0 },
      { id: 'w_monthly_forecast', type: 'monthly_forecast', title: FIN_WIDGET_CATALOG.monthly_forecast.title, enabled: true, order: 1 },
      { id: 'w_income_pie', type: 'income_pie', title: FIN_WIDGET_CATALOG.income_pie.title, enabled: true, order: 2 },
      { id: 'w_expense_pie', type: 'expense_pie', title: FIN_WIDGET_CATALOG.expense_pie.title, enabled: true, order: 3 },
      { id: 'w_cashflow_bar', type: 'cashflow_bar', title: FIN_WIDGET_CATALOG.cashflow_bar.title, enabled: true, order: 4 },
      { id: 'w_networth_line', type: 'networth_line', title: FIN_WIDGET_CATALOG.networth_line.title, enabled: true, order: 5 }
    ],
    meta: {
      seededAt: new Date().toISOString()
    }
  };
}

export function normalizeFinanceState(rawFin, fallbackTodayISO = getTodayISO()) {
  if (!rawFin || typeof rawFin !== 'object') return null;
  const defaults = createDefaultFinanceState(fallbackTodayISO);
  const defaultStartISO = `${String(fallbackTodayISO).slice(0, 7)}-01`;

  const accounts = Array.isArray(rawFin.accounts)
    ? rawFin.accounts.map((a, idx) => ({
        id: sanitizeSafeId(a.id || `acc_${idx + 1}`, 'acc_'),
        name: a.name || `Conta ${idx + 1}`,
        institution: a.institution || '',
        accountType: ['checking', 'savings', 'cash', 'investment', 'card', 'credit_card'].includes(a.accountType)
          ? a.accountType
          : 'checking',
        initialBalance: round2(Number(a.initialBalance) || 0),
        initialBalanceDate:
          a.initialBalanceDate && /^\d{4}-\d{2}-\d{2}$/.test(String(a.initialBalanceDate))
            ? String(a.initialBalanceDate)
            : defaultStartISO,
        excludeFromBudget: Boolean(a.excludeFromBudget),
        color: COLOR_THEMES[a.color] ? a.color : 'teal',
        notes: a.notes || ''
      }))
    : [];

  const categories = Array.isArray(rawFin.categories)
    ? rawFin.categories.map((c, idx) => ({
        id: sanitizeSafeId(c.id || `cat_${idx + 1}`, 'cat_'),
        name: c.name || `Categoria ${idx + 1}`,
        kind: c.kind === 'income' ? 'income' : 'expense',
        color: COLOR_THEMES[c.color] ? c.color : (c.kind === 'income' ? 'emerald' : 'teal')
      }))
    : [];

  const rawNormalizedTxs = Array.isArray(rawFin.transactions)
    ? rawFin.transactions.map((t, idx) => {
        const kind = ['income', 'expense', 'transfer'].includes(t.kind) ? t.kind : 'expense';
        const rawDtCandidate = String(t.date || '').slice(0, 10);
        const dt = isValidCalendarISO(rawDtCandidate)
          ? rawDtCandidate
          : (isValidCalendarISO(fallbackTodayISO) ? fallbackTodayISO : getTodayISO());
        const subType = ['regular', 'refund', 'adjustment'].includes(t.subType) ? t.subType : 'regular';
        const hasPair = kind !== 'transfer' && t.transferPairId && t.pairedTxId;
        return {
          id: sanitizeSafeId(t.id || `tx_${idx + 1}`, 'tx_'),
          kind,
          subType: hasPair ? 'regular' : subType,
          date: dt,
          ym: dt.slice(0, 7),
          amount: sanitizeMoney(t.amount, { min: 0, max: 999999999.99 }).value,
          description:
            repairMojibakeUTF8(t.description) ||
            (kind === 'transfer'
              ? 'Transferência entre contas'
              : subType === 'adjustment'
              ? 'Ajuste de Saldo'
              : subType === 'refund'
              ? 'Estorno / Reembolso'
              : 'Lançamento'),
          accountId: t.accountId ? sanitizeSafeId(t.accountId, 'acc_') : (accounts[0]?.id || ''),
          toAccountId: kind === 'transfer' && t.toAccountId ? sanitizeSafeId(t.toAccountId, 'acc_') : '',
          categoryId: kind === 'transfer' || hasPair || !t.categoryId ? '' : sanitizeSafeId(t.categoryId, 'cat_'),
          transferPairId: hasPair ? sanitizeSafeId(t.transferPairId, 'pair_') : '',
          pairedTxId: hasPair ? sanitizeSafeId(t.pairedTxId, 'tx_') : '',
          pairedAccountId: hasPair && t.pairedAccountId ? sanitizeSafeId(t.pairedAccountId, 'acc_') : '',
          status: t.status === 'pending' ? 'pending' : 'paid',
          fitid: t.fitid ? String(t.fitid).trim() : '',
          source: t.source || 'manual',
          notes: repairMojibakeUTF8(t.notes || '')
        };
      })
    : [];

  // Auto-saneamento de pares amarrados (Modelo B): limpa vínculos caso a outra ponta não exista ou não seja recíproca
  const txLookupById = new Map(rawNormalizedTxs.map((tx) => [tx.id, tx]));
  const accIdSet = new Set(accounts.map((a) => a.id));
  const transactions = rawNormalizedTxs.map((tx) => {
    if (!tx.transferPairId || !tx.pairedTxId) return tx;
    const partner = txLookupById.get(tx.pairedTxId);
    const validReciprocal =
      partner &&
      partner.id !== tx.id &&
      partner.transferPairId === tx.transferPairId &&
      partner.pairedTxId === tx.id &&
      ((tx.kind === 'expense' && partner.kind === 'income') || (tx.kind === 'income' && partner.kind === 'expense')) &&
      tx.accountId !== partner.accountId &&
      (accIdSet.has(tx.accountId) || accIdSet.has(partner.accountId));

    if (!validReciprocal) {
      return { ...tx, transferPairId: '', pairedTxId: '', pairedAccountId: '' };
    }
    return {
      ...tx,
      pairedAccountId: partner.accountId
    };
  });

  const budgets = {};
  if (rawFin.budgets && typeof rawFin.budgets === 'object') {
    Object.entries(rawFin.budgets).forEach(([ymKey, bVal]) => {
      if (!bVal || typeof bVal !== 'object' || !/^\d{4}-\d{2}$/.test(ymKey)) return;
      const catLimits = {};
      if (bVal.categoryLimits && typeof bVal.categoryLimits === 'object') {
        Object.entries(bVal.categoryLimits).forEach(([cId, lim]) => {
          const num = round2(Number(lim) || 0);
          if (num > 0) catLimits[cId] = num;
        });
      }
      const fixedExpenses = Array.isArray(bVal.fixedExpenses)
        ? bVal.fixedExpenses.map((fe, idx) => ({
            id: sanitizeSafeId(fe.id || `fix_${ymKey}_${idx + 1}`, 'fix_'),
            name: fe.name || 'Gasto Fixo',
            amount: Math.max(0, round2(Number(fe.amount) || 0)),
            categoryId: fe.categoryId || '',
            accountId: fe.accountId || (accounts[0]?.id || ''),
            dueDay: Math.max(1, Math.min(31, Math.round(Number(fe.dueDay) || 10))),
            active: fe.active !== false,
            launchedTxId: fe.launchedTxId || ''
          }))
        : [];
      const fixedIncomes = Array.isArray(bVal.fixedIncomes)
        ? bVal.fixedIncomes.map((fi, idx) => ({
            id: sanitizeSafeId(fi.id || `fixinc_${ymKey}_${idx + 1}`, 'fixinc_'),
            name: fi.name || 'Receita Fixa',
            amount: Math.max(0, round2(Number(fi.amount) || 0)),
            categoryId: fi.categoryId || '',
            accountId: fi.accountId || (accounts[0]?.id || ''),
            dueDay: Math.max(1, Math.min(31, Math.round(Number(fi.dueDay) || 5))),
            active: fi.active !== false,
            launchedTxId: fi.launchedTxId || ''
          }))
        : [];
      budgets[ymKey] = { categoryLimits: catLimits, fixedExpenses, fixedIncomes };
    });
  }

  const forecastWidgetSeeded = Boolean(rawFin.meta?.forecastWidgetSeeded);
  let widgets = [];
  if (Array.isArray(rawFin.dashboardWidgets) && rawFin.dashboardWidgets.length > 0) {
    widgets = rawFin.dashboardWidgets
      .filter((w) => w && FIN_WIDGET_CATALOG[w.type])
      .map((w, idx) => ({
        id: sanitizeSafeId(w.id || `w_${w.type}_${idx}`, 'w_'),
        type: w.type,
        title: w.title || FIN_WIDGET_CATALOG[w.type].title,
        enabled: w.enabled !== false,
        order: typeof w.order === 'number' ? w.order : idx
      }))
      .sort((a, b) => a.order - b.order);

    // Migração suave v1.2.0: disponibiliza o novo dash de Previsão do Mês automaticamente em carteiras existentes
    if (!forecastWidgetSeeded && !widgets.some((w) => w.type === 'monthly_forecast')) {
      const insertAt = widgets.length > 0 ? 1 : 0;
      widgets.splice(insertAt, 0, {
        id: 'w_monthly_forecast',
        type: 'monthly_forecast',
        title: FIN_WIDGET_CATALOG.monthly_forecast.title,
        enabled: true,
        order: insertAt
      });
      widgets = widgets.map((w, idx) => ({ ...w, order: idx }));
    }
  } else {
    widgets = defaults.dashboardWidgets.map((w) => ({ ...w }));
  }

  return {
    accounts,
    categories,
    transactions,
    budgets,
    dashboardWidgets: widgets,
    meta: {
      seededAt: rawFin.meta?.seededAt || new Date().toISOString(),
      forecastWidgetSeeded: true
    }
  };
}

// Inicializa conta e categorias padrão SOMENTE quando o usuário acessa o Controle Financeiro
// pela primeira vez e ainda não possui contas ou categorias cadastradas
export function ensureFinanceSeededOnAccess(stateObj) {
  if (!stateObj || typeof stateObj !== 'object') return false;
  const today = UI.todayISO || getTodayISO();
  const curFin = normalizeFinanceState(stateObj.finance, today);
  const hasAccounts = Boolean(curFin && curFin.accounts.length > 0);
  const hasCategories = Boolean(curFin && curFin.categories.length > 0);
  if (curFin && hasAccounts && hasCategories) {
    stateObj.finance = curFin;
    return false;
  }

  const seeded = createDefaultFinanceState(today);
  stateObj.finance = {
    ...seeded,
    accounts: hasAccounts ? curFin.accounts : seeded.accounts,
    categories: hasCategories ? curFin.categories : seeded.categories,
    transactions: curFin?.transactions || [],
    budgets: curFin && Object.keys(curFin.budgets || {}).length > 0 ? curFin.budgets : seeded.budgets,
    dashboardWidgets: curFin?.dashboardWidgets?.length ? curFin.dashboardWidgets : seeded.dashboardWidgets,
    meta: { seededAt: curFin?.meta?.seededAt || new Date().toISOString(), forecastWidgetSeeded: true }
  };
  return true;
}

export function evaluateTransferPairCandidate(selectedTxs) {
  const list = Array.isArray(selectedTxs) ? selectedTxs : [];
  if (list.length !== 2) {
    return { canPair: false, reason: 'Selecione exatamente 2 lançamentos para amarrar uma transferência.' };
  }
  const [a, b] = list;
  if (a.kind === 'transfer' || b.kind === 'transfer' || a.transferPairId || b.transferPairId) {
    return { canPair: false, reason: 'Um dos itens selecionados já está registrado ou vinculado como transferência.' };
  }
  const hasOppositeKinds = (a.kind === 'expense' && b.kind === 'income') || (a.kind === 'income' && b.kind === 'expense');
  if (!hasOppositeKinds) {
    return { canPair: false, reason: 'Selecione 1 lançamento de Saída (-) e 1 lançamento de Entrada (+).' };
  }
  if (!a.accountId || !b.accountId || a.accountId === b.accountId) {
    return { canPair: false, reason: 'Os dois lançamentos precisam pertencer a contas bancárias diferentes.' };
  }
  if (Math.abs(round2(a.amount) - round2(b.amount)) >= 0.005 || round2(a.amount) <= 0) {
    return {
      canPair: false,
      reason: `Os valores precisam ser iguais (${formatBRL(a.amount)} vs. ${formatBRL(b.amount)}).`
    };
  }
  const outTx = a.kind === 'expense' ? a : b;
  const inTx = a.kind === 'income' ? a : b;
  return { canPair: true, reason: '', outTx, inTx };
}

export function getAccountTypeLabel(type) {
  const map = {
    checking: 'Conta Corrente',
    credit_card: 'Cartão de Crédito',
    savings: 'Poupança / Reserva',
    cash: 'Dinheiro / Carteira',
    investment: 'Investimentos / Caixinha',
    card: 'Conta Digital / Outros'
  };
  return map[type] || 'Conta Corrente';
}

export function getTxSubTypeLabel(subType) {
  if (subType === 'refund') return 'Estorno / Reembolso';
  if (subType === 'adjustment') return 'Ajuste de Saldo';
  return '';
}

export function parseOFXFileContent(ofxText) {
  const text = String(ofxText || '');
  if (!/<STMTTRN[\s>]/i.test(text)) {
    return {
      bankName: '',
      transactions: [],
      error: 'Nenhuma transação (<STMTTRN>) encontrada neste arquivo. Confirme se selecionou um extrato bancário válido no formato .OFX.'
    };
  }

  const orgMatch = text.match(/<ORG>([^<\r\n]+)/i);
  const fidMatch = text.match(/<BANKID>([^<\r\n]+)/i);
  const rawBankName = orgMatch ? orgMatch[1].trim() : (fidMatch ? `Banco ${fidMatch[1].trim()}` : '');
  const bankName = repairMojibakeUTF8(decodeOFXEntities(rawBankName));

  const rawBlocks = text.split(/<STMTTRN(?:\s[^>]*)?>/i).slice(1);
  const items = [];
  let skippedCount = 0;

  rawBlocks.forEach((chunk, idx) => {
    const endPos = chunk.search(/<\/STMTTRN>/i);
    const block = endPos >= 0 ? chunk.slice(0, endPos) : chunk;

    const readTag = (tag) => {
      const m = block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i'));
      return m ? repairMojibakeUTF8(decodeOFXEntities(m[1])).trim() : '';
    };

    const rawAmt = readTag('TRNAMT');
    const numAmt = parseOFXAmountSafe(rawAmt);
    if (!Number.isFinite(numAmt) || Math.abs(numAmt) < 0.005) {
      skippedCount += 1;
      return;
    }

    const rawDate = readTag('DTPOSTED');
    const digits = rawDate.replace(/\D/g, '');
    const candidateDate = digits.length >= 8
      ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`
      : '';
    const isoDate = isValidCalendarISO(candidateDate)
      ? candidateDate
      : (UI.todayISO || getTodayISO());

    const fitid = readTag('FITID');
    const trnType = readTag('TRNTYPE').toUpperCase();
    const nameVal = readTag('NAME');
    const memoVal = readTag('MEMO');

    // Se o banco omitiu o sinal negativo e informou TRNTYPE explicitamente de débito, respeita o débito
    const debitTypes = new Set(['DEBIT', 'PAYMENT', 'FEE', 'SRVCHG', 'ATM', 'POS', 'DIRECTDEBIT']);
    const resolvedKind = numAmt < 0
      ? 'expense'
      : (debitTypes.has(trnType) ? 'expense' : 'income');

    let description = memoVal || nameVal || trnType || `Lançamento OFX #${idx + 1}`;
    if (
      nameVal &&
      memoVal &&
      !memoVal.toLowerCase().includes(nameVal.toLowerCase()) &&
      !nameVal.toLowerCase().includes(memoVal.toLowerCase())
    ) {
      description = `${nameVal} — ${memoVal}`;
    }
    description = description.replace(/\s+/g, ' ').trim().slice(0, 160);

    items.push({
      tempId: generateId(`ofx_${idx}_`),
      kind: resolvedKind,
      subType: 'regular',
      amount: round2(Math.abs(numAmt)),
      date: isoDate,
      ym: isoDate.slice(0, 7),
      description,
      fitid,
      trnType
    });
  });

  if (items.length === 0) {
    return {
      bankName,
      transactions: [],
      skippedCount,
      error: 'O arquivo OFX foi lido, mas não continha lançamentos válidos com valor diferente de zero.'
    };
  }

  items.sort((a, b) => b.date.localeCompare(a.date));
  return { bankName, transactions: items, skippedCount, error: '' };
}

export function computeAccountBalanceAtDate(acc, allTxs, upToDateISO = '9999-12-31') {
  const initBal = round2(Number(acc.initialBalance) || 0);
  const baseDate = acc.initialBalanceDate || '1970-01-01';
  // Se estamos consultando um mês anterior à data base estipulada para esta conta, ainda não existia saldo base
  if (upToDateISO < baseDate) {
    return {
      activeAtDate: false,
      initialBalance: initBal,
      inflows: 0,
      outflows: 0,
      transfersIn: 0,
      transfersOut: 0,
      unreconciledCount: 0,
      ignoredBeforeInitCount: 0,
      balance: 0
    };
  }

  let inflows = 0;
  let outflows = 0;
  let transfersIn = 0;
  let transfersOut = 0;
  let unreconciledCount = 0;
  let ignoredBeforeInitCount = 0;

  for (let i = 0; i < allTxs.length; i++) {
    const tx = allTxs[i];
    if (tx.date > upToDateISO) continue;
    const isPairedTr = Boolean(tx.transferPairId && tx.pairedTxId);

    if (tx.accountId === acc.id) {
      if (tx.date < baseDate) {
        ignoredBeforeInitCount += 1;
      } else {
        if (tx.status === 'pending') unreconciledCount += 1;
        if (isPairedTr) {
          if (tx.kind === 'income') transfersIn += tx.amount;
          else if (tx.kind === 'expense') transfersOut += tx.amount;
        } else if (tx.kind === 'income') {
          inflows += tx.amount;
        } else if (tx.kind === 'expense') {
          outflows += tx.amount;
        } else if (tx.kind === 'transfer') {
          transfersOut += tx.amount;
        }
      }
    }

    if (tx.kind === 'transfer' && tx.toAccountId === acc.id) {
      if (tx.date < baseDate) {
        ignoredBeforeInitCount += 1;
      } else {
        if (tx.status === 'pending') unreconciledCount += 1;
        transfersIn += tx.amount;
      }
    }
  }

  const balance = round2(initBal + inflows - outflows + transfersIn - transfersOut);
  return {
    activeAtDate: true,
    initialBalance: initBal,
    inflows: round2(inflows),
    outflows: round2(outflows),
    transfersIn: round2(transfersIn),
    transfersOut: round2(transfersOut),
    netTransfers: round2(transfersIn - transfersOut),
    unreconciledCount,
    ignoredBeforeInitCount,
    balance
  };
}

let financeMemoSignature = '';
const financeMemoMap = new Map();

export function computeFinanceOverview(referenceMonthYM = null) {
  const today = UI.todayISO || getTodayISO();
  const currentYM = today.slice(0, 7);
  const targetYM = referenceMonthYM || UI.finSelectedMonth || currentYM;
  const budgetYMKey = UI.finBudgetMonth || targetYM;
  const rawFinRef = session.appState.finance;
  const txLen = Array.isArray(rawFinRef?.transactions) ? rawFinRef.transactions.length : 0;
  const accLen = Array.isArray(rawFinRef?.accounts) ? rawFinRef.accounts.length : 0;
  const catLen = Array.isArray(rawFinRef?.categories) ? rawFinRef.categories.length : 0;
  const finSig = `${session.appState.revision || 0}::${session.appState.updatedAt || ''}::${today}::${txLen}::${accLen}::${catLen}`;
  if (financeMemoSignature !== finSig) {
    financeMemoSignature = finSig;
    financeMemoMap.clear();
  }
  const finCacheKey = `${targetYM}::${budgetYMKey}`;
  if (financeMemoMap.has(finCacheKey)) {
    return financeMemoMap.get(finCacheKey);
  }
  const fin = normalizeFinanceState(session.appState.finance, today) || createDefaultFinanceState(today);

  const accounts = fin.accounts || [];
  const categories = fin.categories || [];
  const rawTxs = fin.transactions || [];
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const rawTxById = new Map(rawTxs.map((t) => [t.id, t]));

  // 1. Enriquece todas as transações com nomes, status de par amarrado (Modelo B), data do saldo inicial e exclusão do orçamento
  const enrichedTxs = [...rawTxs]
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)))
    .map((tx) => {
      const fromAcc = accMap.get(tx.accountId) || null;
      const isPairedTransfer = Boolean(tx.transferPairId && tx.pairedTxId);
      const partnerTx = isPairedTransfer ? (rawTxById.get(tx.pairedTxId) || null) : null;
      const pairedAcc = isPairedTransfer
        ? (accMap.get(partnerTx?.accountId || tx.pairedAccountId) || null)
        : null;
      const toAcc = tx.kind === 'transfer' ? (accMap.get(tx.toAccountId) || null) : null;

      const pairedAccountName = pairedAcc ? pairedAcc.name : (isPairedTransfer ? 'Outra Conta' : '');
      const cat = tx.kind === 'transfer'
        ? { id: '', name: 'Transferência entre Contas', kind: 'transfer', color: 'indigo' }
        : isPairedTransfer
        ? {
            id: '',
            name: tx.kind === 'expense' ? `⇄ Transf. p/ ${pairedAccountName}` : `⇄ Transf. de ${pairedAccountName}`,
            kind: 'transfer',
            color: 'indigo'
          }
        : (catMap.get(tx.categoryId) || { id: '', name: 'Sem Categoria', kind: tx.kind, color: 'slate' });

      const beforeFromInitDate = Boolean(fromAcc && tx.date < (fromAcc.initialBalanceDate || '1970-01-01'));
      const beforeToInitDate = Boolean(toAcc && tx.date < (toAcc.initialBalanceDate || '1970-01-01'));

      return {
        ...tx,
        isPairedTransfer,
        pairedAccountName,
        pairedDate: partnerTx?.date || '',
        accountName: fromAcc ? fromAcc.name : 'Conta Removida',
        accountColor: fromAcc ? fromAcc.color : 'slate',
        accountExcluded: Boolean(fromAcc?.excludeFromBudget),
        accountInitDate: fromAcc?.initialBalanceDate || '',
        toAccountName: toAcc ? toAcc.name : (tx.kind === 'transfer' ? 'Conta Removida' : ''),
        toAccountExcluded: Boolean(toAcc?.excludeFromBudget),
        categoryName: cat.name,
        categoryColor: cat.color || 'slate',
        beforeFromInitDate,
        beforeToInitDate
      };
    });

  // 2. Saldos atuais por conta (Conciliados + Não conciliados integram o saldo respeitando initialBalanceDate!)
  const accountsWithBalances = accounts.map((acc) => {
    const calc = computeAccountBalanceAtDate(acc, rawTxs, '9999-12-31');
    const monthTxsForAcc = rawTxs.filter(
      (t) => t.ym === targetYM && t.date >= (acc.initialBalanceDate || '1970-01-01') && !(t.transferPairId && t.pairedTxId)
    );
    const monthIn = round2(
      monthTxsForAcc.filter((t) => t.kind === 'income' && t.accountId === acc.id).reduce((s, t) => s + t.amount, 0)
    );
    const monthOut = round2(
      monthTxsForAcc.filter((t) => t.kind === 'expense' && t.accountId === acc.id).reduce((s, t) => s + t.amount, 0)
    );
    return {
      ...acc,
      ...calc,
      currentBalance: calc.balance,
      monthIncome: monthIn,
      monthExpense: monthOut
    };
  });

  const includedAccounts = accountsWithBalances.filter((a) => !a.excludeFromBudget);
  const excludedAccounts = accountsWithBalances.filter((a) => a.excludeFromBudget);
  const includedAccountIds = new Set(includedAccounts.map((a) => a.id));

  const totalBudgetBalance = round2(includedAccounts.reduce((s, a) => s + a.currentBalance, 0));
  const totalExcludedBalance = round2(excludedAccounts.reduce((s, a) => s + a.currentBalance, 0));
  const totalAllAccountsBalance = round2(totalBudgetBalance + totalExcludedBalance);

  // Mapa rápido de categorias para verificar se um Estorno (refund) pertence a categoria de Despesa
  const catKindMap = new Map(categories.map((c) => [c.id, c.kind]));

  // 3. Totais do Mês Selecionado (Conciliados + Não conciliados nas contas NO ORÇAMENTO após initialBalanceDate)
  const monthTxsAll = enrichedTxs.filter((t) => t.ym === targetYM);
  const monthTxsBudget = monthTxsAll.filter((t) => includedAccountIds.has(t.accountId) && !t.beforeFromInitDate);

  const isRefundIntoExpenseCat = (t) =>
    !t.isPairedTransfer &&
    t.subType === 'refund' &&
    t.kind === 'income' &&
    t.categoryId &&
    catKindMap.get(t.categoryId) === 'expense';

  const isOperationalIncome = (t) =>
    !t.isPairedTransfer &&
    t.kind === 'income' &&
    t.subType !== 'adjustment' &&
    !isRefundIntoExpenseCat(t);

  const isOperationalExpense = (t) =>
    !t.isPairedTransfer &&
    t.kind === 'expense' &&
    t.subType !== 'adjustment';

  const monthIncome = round2(
    monthTxsBudget.filter(isOperationalIncome).reduce((s, t) => s + t.amount, 0)
  );
  const grossMonthExpense = round2(
    monthTxsBudget.filter(isOperationalExpense).reduce((s, t) => s + t.amount, 0)
  );
  const monthRefundsOnExpense = round2(
    monthTxsBudget.filter(isRefundIntoExpenseCat).reduce((s, t) => s + t.amount, 0)
  );
  const monthExpense = round2(Math.max(0, grossMonthExpense - monthRefundsOnExpense));
  const monthAdjustmentsNet = round2(
    monthTxsBudget
      .filter((t) => !t.isPairedTransfer && t.subType === 'adjustment')
      .reduce((s, t) => s + (t.kind === 'income' ? t.amount : -t.amount), 0)
  );
  const monthPendingIncome = round2(
    monthTxsBudget.filter((t) => isOperationalIncome(t) && t.status === 'pending').reduce((s, t) => s + t.amount, 0)
  );
  const monthPendingExpense = round2(
    monthTxsBudget.filter((t) => isOperationalExpense(t) && t.status === 'pending').reduce((s, t) => s + t.amount, 0)
  );

  const countedTransferPairIds = new Set();
  let monthTransfersAcc = 0;
  monthTxsAll.forEach((t) => {
    if (t.kind === 'transfer' && !t.beforeFromInitDate && !t.beforeToInitDate) {
      if (includedAccountIds.has(t.accountId) || includedAccountIds.has(t.toAccountId)) {
        monthTransfersAcc += t.amount;
      }
    } else if (t.isPairedTransfer && !t.beforeFromInitDate) {
      const touchesIncluded = includedAccountIds.has(t.accountId) || includedAccountIds.has(t.pairedAccountId);
      if (touchesIncluded && !countedTransferPairIds.has(t.transferPairId)) {
        countedTransferPairIds.add(t.transferPairId);
        monthTransfersAcc += t.amount;
      }
    }
  });
  const monthTransfers = round2(monthTransfersAcc);

  const monthOffBudgetNetFlow = round2(
    monthTxsAll.reduce((s, t) => {
      if (t.kind === 'transfer' && !t.beforeFromInitDate && !t.beforeToInitDate) {
        const fromIn = includedAccountIds.has(t.accountId);
        const toIn = includedAccountIds.has(t.toAccountId);
        if (fromIn && !toIn) return s - t.amount;
        if (!fromIn && toIn) return s + t.amount;
      } else if (t.isPairedTransfer && !t.beforeFromInitDate) {
        const thisIn = includedAccountIds.has(t.accountId);
        const partnerIn = includedAccountIds.has(t.pairedAccountId);
        if (thisIn && !partnerIn) {
          return t.kind === 'expense' ? s - t.amount : s + t.amount;
        }
      }
      return s;
    }, 0)
  );
  const monthNetResult = round2(monthIncome - monthExpense);
  const monthSavingsRatePct = monthIncome > 0 ? ((monthIncome - monthExpense) / monthIncome) * 100 : 0;

  // 4. Distribuição por Categoria no Mês (Gráficos de Pizza de Receitas e Despesas)
  const incByCatMap = new Map();
  const expByCatMap = new Map();
  monthTxsBudget.forEach((t) => {
    if (t.isPairedTransfer || t.subType === 'adjustment') return;
    if (isRefundIntoExpenseCat(t)) {
      const key = t.categoryId;
      const catObj = catMap.get(key);
      if (!expByCatMap.has(key)) {
        expByCatMap.set(key, { id: key, name: catObj?.name || t.categoryName, color: catObj?.color || t.categoryColor, total: 0, count: 0 });
      }
      const entry = expByCatMap.get(key);
      entry.total = round2(entry.total - t.amount);
      return;
    }
    if (t.kind === 'income') {
      const key = t.categoryId || '__uncat_inc';
      if (!incByCatMap.has(key)) {
        incByCatMap.set(key, { id: key, name: t.categoryName, color: t.categoryColor, total: 0, count: 0 });
      }
      const entry = incByCatMap.get(key);
      entry.total = round2(entry.total + t.amount);
      entry.count += 1;
    } else if (t.kind === 'expense') {
      const key = t.categoryId || '__uncat_exp';
      if (!expByCatMap.has(key)) {
        expByCatMap.set(key, { id: key, name: t.categoryName, color: t.categoryColor, total: 0, count: 0 });
      }
      const entry = expByCatMap.get(key);
      entry.total = round2(entry.total + t.amount);
      entry.count += 1;
    }
  });

  const incomeByCategory = Array.from(incByCatMap.values())
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((c) => ({ ...c, pct: monthIncome > 0 ? (c.total / monthIncome) * 100 : 0 }));

  const expenseByCategory = Array.from(expByCatMap.values())
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total)
    .map((c) => ({ ...c, pct: monthExpense > 0 ? (c.total / monthExpense) * 100 : 0 }));

  // 5. Série Histórica Mensal (Fluxo de Caixa Mensal + Evolução de Patrimônio exata por data base)
  const monthsPool = new Set([
    currentYM,
    targetYM,
    addMonthsToYM(currentYM, -1),
    addMonthsToYM(currentYM, -2),
    addMonthsToYM(currentYM, -3),
    addMonthsToYM(currentYM, -4),
    addMonthsToYM(currentYM, -5)
  ]);
  accounts.forEach((a) => {
    if (a.initialBalanceDate) monthsPool.add(a.initialBalanceDate.slice(0, 7));
  });
  rawTxs.forEach((t) => {
    if (t.ym) monthsPool.add(t.ym);
  });
  Object.keys(fin.budgets || {}).forEach((bYm) => {
    if (/^\d{4}-\d{2}$/.test(bYm)) monthsPool.add(bYm);
  });

  const sortedMonthsAsc = Array.from(monthsPool).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();

  const monthlySeries = sortedMonthsAsc.map((ym) => {
    const endOfYM = `${ym}-31`;
    const rowsInYM = enrichedTxs.filter(
      (t) => t.ym === ym && includedAccountIds.has(t.accountId) && !t.beforeFromInitDate
    );
    const inc = round2(rowsInYM.filter(isOperationalIncome).reduce((s, t) => s + t.amount, 0));
    const gExp = round2(rowsInYM.filter(isOperationalExpense).reduce((s, t) => s + t.amount, 0));
    const refExp = round2(rowsInYM.filter(isRefundIntoExpenseCat).reduce((s, t) => s + t.amount, 0));
    const exp = round2(Math.max(0, gExp - refExp));
    const net = round2(inc - exp);

    // Patrimônio acumulado das contas NO ORÇAMENTO ao fim de `ym` (respeitando initialBalanceDate!)
    let budgetNetWorthAtYM = 0;
    let allAccountsNetWorthAtYM = 0;
    accounts.forEach((acc) => {
      const snap = computeAccountBalanceAtDate(acc, rawTxs, endOfYM);
      if (snap.activeAtDate) {
        allAccountsNetWorthAtYM += snap.balance;
        if (!acc.excludeFromBudget) {
          budgetNetWorthAtYM += snap.balance;
        }
      }
    });

    return {
      ym,
      income: inc,
      expense: exp,
      net,
      netWorth: round2(budgetNetWorthAtYM),
      allNetWorth: round2(allAccountsNetWorthAtYM)
    };
  });

  // Últimos 12 meses para visualização limpa nos gráficos de série
  const chartSeries = monthlySeries.slice(-12);

  // 6. Orçamento Mensal, Gastos Fixos & Receitas Fixas para a competência selecionada
  const budgetYM = UI.finBudgetMonth || targetYM;
  const rawBudgetForTarget = fin.budgets?.[targetYM] || { categoryLimits: {}, fixedExpenses: [], fixedIncomes: [] };
  const rawBudgetForTab = fin.budgets?.[budgetYM] || { categoryLimits: {}, fixedExpenses: [], fixedIncomes: [] };

  const enrichFixedList = (list, fixedKind = 'expense') =>
    (list || []).map((fe) => {
      const cat = catMap.get(fe.categoryId);
      const acc = accMap.get(fe.accountId);
      const linkedTxExists = Boolean(fe.launchedTxId && rawTxs.some((t) => t.id === fe.launchedTxId));
      return {
        ...fe,
        fixedKind,
        categoryName: cat ? cat.name : 'Sem Categoria',
        categoryColor: cat ? cat.color : (fixedKind === 'income' ? 'emerald' : 'slate'),
        accountName: acc ? acc.name : (accounts[0]?.name || 'Conta Principal'),
        isAccInBudget: fe.accountId ? includedAccountIds.has(fe.accountId) : true,
        isLaunched: linkedTxExists
      };
    });

  const targetMonthFixedExpenses = enrichFixedList(rawBudgetForTarget.fixedExpenses, 'expense');
  const targetMonthFixedTotal = round2(
    targetMonthFixedExpenses.filter((fe) => fe.active !== false).reduce((s, fe) => s + fe.amount, 0)
  );
  const targetMonthFixedIncomes = enrichFixedList(rawBudgetForTarget.fixedIncomes, 'income');
  const targetMonthFixedIncomeTotal = round2(
    targetMonthFixedIncomes.filter((fi) => fi.active !== false).reduce((s, fi) => s + fi.amount, 0)
  );

  // Projeção do Mês (Realizado no orçamento + itens fixos ativos ainda não lançados nas contas do orçamento)
  const targetMonthPendingFixedExpenses = round2(
    targetMonthFixedExpenses
      .filter((fe) => fe.active !== false && !fe.isLaunched && fe.isAccInBudget)
      .reduce((s, fe) => s + fe.amount, 0)
  );
  const targetMonthPendingFixedIncomes = round2(
    targetMonthFixedIncomes
      .filter((fi) => fi.active !== false && !fi.isLaunched && fi.isAccInBudget)
      .reduce((s, fi) => s + fi.amount, 0)
  );
  const projectedMonthIncome = round2(monthIncome + targetMonthPendingFixedIncomes);
  const projectedMonthExpense = round2(monthExpense + targetMonthPendingFixedExpenses);
  const projectedMonthNet = round2(projectedMonthIncome - projectedMonthExpense);

  const budgetTabFixedExpenses = enrichFixedList(rawBudgetForTab.fixedExpenses, 'expense');
  const budgetTabFixedTotal = round2(
    budgetTabFixedExpenses.filter((fe) => fe.active !== false).reduce((s, fe) => s + fe.amount, 0)
  );
  const budgetTabFixedIncomes = enrichFixedList(rawBudgetForTab.fixedIncomes, 'income');
  const budgetTabFixedIncomeTotal = round2(
    budgetTabFixedIncomes.filter((fi) => fi.active !== false).reduce((s, fi) => s + fi.amount, 0)
  );

  const buildCategoryBudgetProgress = (ymForCalc, limitsMap) => {
    const rowsInYM = enrichedTxs.filter(
      (t) => t.ym === ymForCalc && !t.isPairedTransfer && includedAccountIds.has(t.accountId) && !t.beforeFromInitDate && t.subType !== 'adjustment'
    );
    return categories
      .filter((c) => c.kind === 'expense')
      .map((c) => {
        const limit = round2(Number(limitsMap?.[c.id]) || 0);
        const catExp = rowsInYM.filter((t) => t.kind === 'expense' && t.categoryId === c.id).reduce((s, t) => s + t.amount, 0);
        const catRef = rowsInYM.filter((t) => t.kind === 'income' && t.subType === 'refund' && t.categoryId === c.id).reduce((s, t) => s + t.amount, 0);
        const spent = round2(Math.max(0, catExp - catRef));
        const pct = limit > 0 ? (spent / limit) * 100 : 0;
        const remaining = round2(limit - spent);
        return {
          categoryId: c.id,
          categoryName: c.name,
          color: c.color || 'teal',
          limit,
          spent,
          pct,
          remaining,
          overBudget: limit > 0 && spent > limit,
          nearLimit: limit > 0 && spent <= limit && pct >= 80
        };
      });
  };

  const targetCategoryBudgets = buildCategoryBudgetProgress(targetYM, rawBudgetForTarget.categoryLimits);
  const budgetTabCategoryRows = buildCategoryBudgetProgress(budgetYM, rawBudgetForTab.categoryLimits);

  const totalBudgetTabLimit = round2(budgetTabCategoryRows.reduce((s, r) => s + r.limit, 0));
  const totalBudgetTabSpentOnLimited = round2(
    budgetTabCategoryRows.filter((r) => r.limit > 0).reduce((s, r) => s + r.spent, 0)
  );

  // Contagem de transações por categoria para a aba Categorias
  const txCountByCat = new Map();
  rawTxs.forEach((t) => {
    if (!t.categoryId) return;
    txCountByCat.set(t.categoryId, (txCountByCat.get(t.categoryId) || 0) + 1);
  });

  const availableMonthsDesc = [...sortedMonthsAsc, addMonthsToYM(currentYM, 1)]
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .sort()
    .reverse();

  const availableYearsDesc = Array.from(new Set(availableMonthsDesc.map((m) => m.slice(0, 4)))).sort().reverse();

  const finOverviewResult = {
    fin,
    targetYM,
    budgetYM,
    availableMonthsDesc,
    availableYearsDesc,
    accounts: accountsWithBalances,
    includedAccounts,
    excludedAccounts,
    includedAccountIds,
    categories,
    incomeCategories: categories.filter((c) => c.kind === 'income'),
    expenseCategories: categories.filter((c) => c.kind === 'expense'),
    txCountByCat,
    transactions: enrichedTxs,
    monthTxsAll,
    monthTxsBudget,
    totalBudgetBalance,
    totalExcludedBalance,
    totalAllAccountsBalance,
    monthIncome,
    monthExpense,
    monthPendingIncome,
    monthPendingExpense,
    monthTransfers,
    monthOffBudgetNetFlow,
    monthAdjustmentsNet,
    monthNetResult,
    monthSavingsRatePct,
    incomeByCategory,
    expenseByCategory,
    monthlySeries,
    chartSeries,
    targetMonthFixedExpenses,
    targetMonthFixedTotal,
    targetMonthFixedIncomes,
    targetMonthFixedIncomeTotal,
    targetMonthPendingFixedExpenses,
    targetMonthPendingFixedIncomes,
    projectedMonthIncome,
    projectedMonthExpense,
    projectedMonthNet,
    targetCategoryBudgets,
    budgetTabFixedExpenses,
    budgetTabFixedTotal,
    budgetTabFixedIncomes,
    budgetTabFixedIncomeTotal,
    budgetTabCategoryRows,
    totalBudgetTabLimit,
    totalBudgetTabSpentOnLimited,
    dashboardWidgets: fin.dashboardWidgets || []
  };
  financeMemoMap.set(finCacheKey, finOverviewResult);
  return finOverviewResult;
}
