// ============================================================================
// AgiControl v1.1.3 — Motor de Empréstimos (Clientes & Bancos), Price & Cofre
// ============================================================================
import { LOCAL_USER_CACHE_PREFIX, PBKDF2_ITERATIONS } from './config.js?v=1.1.3';
import {
  sanitizeSafeId,
  round2,
  calculateImplicitRate,
  getTodayISO,
  diffDaysISO,
  buildDueDateFromStart,
  bytesToBase64,
  base64ToBytes,
  deriveAesGcmKey,
  isEncryptedVaultEnvelope
} from './utils.js?v=1.1.3';
import { UI, session } from './state.js?v=1.1.3';
import { normalizeFinanceState } from './engine-finance.js?v=1.1.3';

export function normalizeContractRecord(l, defaultColor = 'teal') {
  const instArr = Array.isArray(l.installments) ? l.installments : [];
  const fallbackPmt = Number(l.installmentValue) || (instArr[0]?.amount || 0);
  const safeLoanId = sanitizeSafeId(l.id, 'loan_');
  return {
    id: safeLoanId,
    personId: sanitizeSafeId(l.personId, 'p_'),
    name: l.name || 'Empréstimo',
    principal: Number(l.principal) || 0,
    installmentValue: Number(l.installmentValue) || 0,
    installmentsCount: instArr.length || (Number(l.installmentsCount) || 1),
    interestRate: l.interestRate !== undefined && l.interestRate !== null && l.interestRate !== ''
      ? Number(l.interestRate)
      : round2(calculateImplicitRate(
          Number(l.principal) || 0,
          fallbackPmt,
          instArr.length || (Number(l.installmentsCount) || 1)
        )),
    startDate: l.startDate || (instArr[0]?.dueDate || '2026-04-10'),
    dueDay: Number(l.dueDay) || 10,
    color: l.color || defaultColor,
    notes: l.notes || '',
    installments: instArr.map((inst, idx) => {
      const amt = Number(inst.amount) || 0;
      const sched = inst.scheduledAmount !== undefined && inst.scheduledAmount !== null
        ? Number(inst.scheduledAmount)
        : (fallbackPmt > 0 && inst.paid ? fallbackPmt : amt);
      return {
        id: sanitizeSafeId(inst.id || `inst_${safeLoanId}_${idx + 1}`, 'inst_'),
        number: Number(inst.number) || (idx + 1),
        ym: inst.ym || String(inst.dueDate || '2026-04-10').slice(0, 7),
        dueDate: inst.dueDate || `${inst.ym || '2026-04'}-10`,
        scheduledAmount: sched > 0 ? sched : amt,
        amount: amt,
        paid: Boolean(inst.paid),
        receivedDate: inst.paid ? (inst.receivedDate || inst.dueDate || '') : '',
        note: inst.note || ''
      };
    })
  };
}

export function normalizeEntityRecord(p, fallbackName = 'Cliente', defaultColor = 'teal') {
  return {
    id: sanitizeSafeId(p.id, 'p_'),
    name: p.name || fallbackName,
    phone: p.phone || '',
    document: p.document || '',
    color: p.color || defaultColor,
    notes: p.notes || '',
    createdAt: p.createdAt || new Date().toISOString()
  };
}

export function normalizeOrMigrateState(raw) {
  if (!raw || typeof raw !== 'object') return null;

  if (Array.isArray(raw.people) && Array.isArray(raw.loans)) {
    const rawCreditors = Array.isArray(raw.creditors) ? raw.creditors : [];
    const rawPayables = Array.isArray(raw.payables) ? raw.payables : [];
    return {
      version: 3,
      revision: Math.max(0, Math.floor(Number(raw.revision) || 0)),
      people: raw.people.map((p) => normalizeEntityRecord(p, 'Cliente', 'teal')),
      loans: raw.loans.map((l) => normalizeContractRecord(l, 'teal')),
      creditors: rawCreditors.map((c) => normalizeEntityRecord(c, 'Banco / Credor', 'indigo')),
      payables: rawPayables.map((d) => normalizeContractRecord(d, 'indigo')),
      finance: raw.finance ? normalizeFinanceState(raw.finance, getTodayISO()) : null,
      updatedAt: raw.updatedAt || new Date().toISOString(),
      lastAction: raw.lastAction || 'Sincronizado da nuvem'
    };
  }

  if (Array.isArray(raw.contracts) && Array.isArray(raw.schedule)) {
    const sortedSched = [...raw.schedule].sort((a, b) => String(a.ym).localeCompare(String(b.ym)));
    const migratedLoans = raw.contracts.map((c) => {
      const activeRows = sortedSched.filter((r) => (Number(r.amounts?.[c.id]) || 0) > 0);
      const installments = activeRows.map((r, idx) => {
        const amt = Number(r.amounts[c.id]) || 0;
        return {
          id: `mig_${c.id}_${idx + 1}`,
          number: idx + 1,
          ym: r.ym,
          dueDate: r.dueDate || `${r.ym}-${String(c.dueDay || 10).padStart(2, '0')}`,
          scheduledAmount: amt,
          amount: amt,
          paid: Boolean(r.paid),
          receivedDate: r.paid ? (r.receivedDate || r.dueDate || '') : '',
          note: r.note || ''
        };
      });
      return {
        id: c.id,
        personId: 'p_legacy_1',
        name: c.name,
        principal: Number(c.principal) || 0,
        installmentValue: Number(c.installmentValue) || (installments[0]?.amount || 0),
        installmentsCount: installments.length,
        interestRate: round2(calculateImplicitRate(
          Number(c.principal) || 0,
          Number(c.installmentValue) || (installments[0]?.amount || 0),
          installments.length
        )),
        startDate: installments[0]?.dueDate || `${c.startMonth || '2026-04'}-10`,
        dueDay: Number(c.dueDay) || 10,
        color: c.color || 'teal',
        notes: c.notes || '',
        installments
      };
    });

    return {
      version: 3,
      people: [
        {
          id: 'p_legacy_1',
          name: raw.clientName || 'Cliente 1',
          phone: '',
          document: '',
          color: 'teal',
          notes: 'Migrado automaticamente',
          createdAt: new Date().toISOString()
        }
      ],
      loans: migratedLoans,
      creditors: [],
      payables: [],
      updatedAt: raw.updatedAt || new Date().toISOString(),
      lastAction: 'Carteira legada migrada para AgiControl'
    };
  }

  return null;
}

export async function encryptStateToEnvelope(stateObj, password) {
  const secret = password || UI.currentUserUid || 'vault_backup_key';
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(secret, salt, PBKDF2_ITERATIONS);
  const encoded = new TextEncoder().encode(JSON.stringify(stateObj));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return {
    encryptedVault: true,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    v: 4,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
    updatedAt: stateObj.updatedAt || new Date().toISOString()
  };
}

export async function decryptEnvelopeToState(envelope, password) {
  if (!isEncryptedVaultEnvelope(envelope)) throw new Error('NOT_ENCRYPTED_ENVELOPE');
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const iter = Number(envelope.iter) || PBKDF2_ITERATIONS;
  const key = await deriveAesGcmKey(password, salt, iter);
  try {
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    const jsonStr = new TextDecoder().decode(plainBuf);
    const parsed = JSON.parse(jsonStr);
    const norm = normalizeOrMigrateState(parsed);
    if (!norm) throw new Error('DECRYPTED_INVALID_SCHEMA');
    return norm;
  } catch {
    throw new Error('WRONG_PASSWORD_OR_CORRUPTED');
  }
}

export function loadUserLocalCache(uid) {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(`${LOCAL_USER_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    return normalizeOrMigrateState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function ensureValidSelections() {
  const peopleArr = session.appState.people || [];
  const creditorsArr = session.appState.creditors || [];
  const peopleIds = peopleArr.map((p) => p.id);
  const creditorIds = creditorsArr.map((c) => c.id);

  if (UI.contextPersonId !== 'all' && !peopleIds.includes(UI.contextPersonId)) {
    UI.contextPersonId = 'all';
  }
  if (!peopleIds.includes(UI.clientsSelectedPersonId)) {
    UI.clientsSelectedPersonId = peopleIds[0] || '';
  }
  if (!peopleIds.includes(UI.reportPersonId)) {
    UI.reportPersonId = peopleIds[0] || '';
  }
  if (UI.schedPerson !== 'all' && !peopleIds.includes(UI.schedPerson)) {
    UI.schedPerson = 'all';
  }

  if (UI.contextCreditorId !== 'all' && !creditorIds.includes(UI.contextCreditorId)) {
    UI.contextCreditorId = 'all';
  }
  if (!creditorIds.includes(UI.selectedCreditorId)) {
    UI.selectedCreditorId = creditorIds[0] || '';
  }
  if (UI.reportCreditorId !== 'all' && !creditorIds.includes(UI.reportCreditorId)) {
    UI.reportCreditorId = 'all';
  }
  if (UI.schedCreditor !== 'all' && !creditorIds.includes(UI.schedCreditor)) {
    UI.schedCreditor = 'all';
  }
}

// ============================================================================
// MOTOR FINANCEIRO DUPLO (CLIENTES A RECEBER ⇄ BANCOS A PAGAR + AMORTIZAÇÃO PRICE)
// ============================================================================
export function getInstallmentStatus(inst) {
  if (inst.paid) return 'paid';
  if (inst.dueDate < UI.todayISO) return 'overdue';
  if (inst.dueDate === UI.todayISO) return 'today';
  return 'upcoming';
}

let portfolioMemoSignature = '';
const portfolioMemoMap = new Map();

export function computePortfolio(filterEntityId = 'all', modeOverride = null) {
  const activeMode = modeOverride || UI.portfolioMode || 'receivables';
  const stateSig = `${session.appState.revision || 0}::${session.appState.updatedAt || ''}::${UI.todayISO || ''}::${(session.appState.people || []).length}::${(session.appState.loans || []).length}::${(session.appState.creditors || []).length}::${(session.appState.payables || []).length}`;
  if (portfolioMemoSignature !== stateSig) {
    portfolioMemoSignature = stateSig;
    portfolioMemoMap.clear();
  }
  const cacheKey = `${activeMode}::${filterEntityId}`;
  if (portfolioMemoMap.has(cacheKey)) {
    return portfolioMemoMap.get(cacheKey);
  }

  const isPay = activeMode === 'payables';

  const allPeople = isPay ? (session.appState.creditors || []) : (session.appState.people || []);
  const allLoans = isPay ? (session.appState.payables || []) : (session.appState.loans || []);
  const peopleMap = new Map(allPeople.map((p) => [p.id, p]));

  const enrichedLoans = allLoans.map((loan) => {
    const person = peopleMap.get(loan.personId) || {
      id: loan.personId,
      name: isPay ? 'Banco Removido' : 'Cliente Removido',
      color: isPay ? 'indigo' : 'teal'
    };
    const sortedInst = [...(loan.installments || [])].sort(
      (a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number
    );
    const count = sortedInst.length;
    const principal = Number(loan.principal) || 0;

    // Soma nominal original das parcelas (para manter a taxa Price original consistente mesmo após descontos de antecipação)
    const nominalContractedTotal = sortedInst.reduce(
      (s, i) => s + (Number(i.scheduledAmount ?? i.amount) || 0),
      0
    );
    const contractedTotal = sortedInst.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const projectedProfit = Math.max(0, contractedTotal - principal);

    const nominalAvgPmt = count > 0 ? nominalContractedTotal / count : (Number(loan.installmentValue) || 0);
    const avgPmt = count > 0 ? contractedTotal / count : (Number(loan.installmentValue) || 0);
    const computedRate = calculateImplicitRate(principal, nominalAvgPmt, count || 1);
    const savedRate = Number(loan.interestRate);
    const hasSavedRate = loan.interestRate !== undefined && loan.interestRate !== null && String(loan.interestRate).trim() !== '' && Number.isFinite(savedRate) && savedRate >= 0;
    const implicitRate = hasSavedRate ? savedRate : computedRate;
    const monthlyRateDec = implicitRate / 100;

    let runningPrincipal = principal;
    let paidCount = 0;
    let paidAmount = 0;
    let paidAmortization = 0;
    let paidInterest = 0;
    let totalDiscountSaved = 0;
    let overdueCount = 0;
    let overdueAmount = 0;
    let runningScheduled = 0;

    const installments = sortedInst.map((inst, idx) => {
      const schedAmt = Number(inst.scheduledAmount ?? inst.amount) || 0;
      const amt = Number(inst.amount) || 0;
      runningScheduled += amt;

      // Decomposição Price desta parcela (Amortização do Principal vs Juros)
      let schedInterest = 0;
      let schedAmort = 0;
      if (principal > 0 && count > 0) {
        if (monthlyRateDec > 0) {
          schedInterest = runningPrincipal * monthlyRateDec;
          schedAmort = Math.max(0, schedAmt - schedInterest);
        } else {
          schedAmort = principal / count;
          schedInterest = Math.max(0, schedAmt - schedAmort);
        }
        const isLastInst = idx === count - 1;
        if (isLastInst || schedAmort > runningPrincipal) {
          schedAmort = runningPrincipal;
        }
        runningPrincipal = Math.max(0, runningPrincipal - schedAmort);
        if (isLastInst && monthlyRateDec > 0 && schedAmt > schedAmort) {
          schedInterest = Math.max(0, schedAmt - schedAmort);
        }
      }

      // Quando há desconto de antecipação no pagamento, a amortização do principal é preservada e o desconto reduz os juros!
      const amortizationPart = round2(amt < schedAmort ? amt : schedAmort);
      const interestPart = idx === count - 1
        ? round2(Math.max(0, amt - amortizationPart))
        : round2(Math.max(0, amt - amortizationPart));
      const discountSaved = inst.paid && schedAmt > amt + 0.005 ? round2(schedAmt - amt) : 0;

      const status = getInstallmentStatus(inst);
      let punctualityDays = null;

      if (inst.paid) {
        paidCount += 1;
        paidAmount += amt;
        paidAmortization += amortizationPart;
        paidInterest += interestPart;
        totalDiscountSaved += discountSaved;
        if (inst.receivedDate) punctualityDays = diffDaysISO(inst.dueDate, inst.receivedDate);
      } else if (status === 'overdue') {
        overdueCount += 1;
        overdueAmount += amt;
        punctualityDays = diffDaysISO(inst.dueDate, UI.todayISO);
      }

      return {
        ...inst,
        scheduledAmount: schedAmt,
        amount: amt,
        amortizationPart,
        interestPart,
        discountSaved,
        principalBalanceAfter: round2(runningPrincipal),
        number: idx + 1,
        totalInstallments: count,
        label: `${String(idx + 1).padStart(2, '0')}/${String(count).padStart(2, '0')}`,
        loanId: loan.id,
        loanName: loan.name,
        loanColor: loan.color || (isPay ? 'indigo' : 'teal'),
        personId: person.id,
        personName: person.name,
        personPhone: person.phone || '',
        status,
        punctualityDays,
        remainingLoanAfter: Math.max(0, contractedTotal - runningScheduled)
      };
    });

    const remainingAmount = round2(Math.max(0, contractedTotal - paidAmount));
    const remainingCount = Math.max(0, count - paidCount);
    const remainingPrincipal = remainingCount === 0
      ? 0
      : round2(Math.max(0, principal - paidAmortization));
    const remainingInterest = round2(Math.max(0, remainingAmount - remainingPrincipal));
    const pct = contractedTotal > 0 ? (paidAmount / contractedTotal) * 100 : 0;
    const startYM = installments[0]?.ym || String(loan.startDate || '2026-04-10').slice(0, 7);
    const endYM = installments[installments.length - 1]?.ym || startYM;
    const nextInst = installments.find((i) => !i.paid) || null;

    let lifecycleStatus = 'Em Andamento';
    if (count > 0 && paidCount === count) lifecycleStatus = 'Quitado';
    else if (overdueCount > 0) lifecycleStatus = 'Em Atraso';
    else if (paidCount === 0) lifecycleStatus = 'A Iniciar';

    return {
      ...loan,
      personName: person.name,
      installmentsCount: count,
      avgPmt,
      nominalContractedTotal: round2(nominalContractedTotal),
      contractedTotal: round2(contractedTotal),
      principal,
      projectedProfit: round2(projectedProfit),
      implicitRate,
      paidCount,
      remainingCount,
      paidAmount: round2(paidAmount),
      paidAmortization: round2(paidAmortization),
      paidInterest: round2(paidInterest),
      totalDiscountSaved: round2(totalDiscountSaved),
      remainingAmount,
      remainingPrincipal,
      remainingInterest,
      overdueCount,
      overdueAmount: round2(overdueAmount),
      pct,
      startYM,
      endYM,
      nextInst,
      lifecycleStatus,
      installments
    };
  });

  const peopleSummaries = allPeople.map((person) => {
    const pLoans = enrichedLoans.filter((l) => l.personId === person.id);
    const pInsts = pLoans.flatMap((l) => l.installments).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const totalPrincipal = pLoans.reduce((s, l) => s + l.principal, 0);
    const totalContracted = pLoans.reduce((s, l) => s + l.contractedTotal, 0);
    const totalPaid = pLoans.reduce((s, l) => s + l.paidAmount, 0);
    const totalPaidAmortization = pLoans.reduce((s, l) => s + l.paidAmortization, 0);
    const totalPaidInterest = pLoans.reduce((s, l) => s + l.paidInterest, 0);
    const totalDiscountSaved = pLoans.reduce((s, l) => s + l.totalDiscountSaved, 0);
    const totalRemaining = Math.max(0, totalContracted - totalPaid);
    const totalRemainingPrincipal = pLoans.reduce((s, l) => s + l.remainingPrincipal, 0);
    const totalProfit = Math.max(0, totalContracted - totalPrincipal);
    const pct = totalContracted > 0 ? (totalPaid / totalContracted) * 100 : 0;

    const activeLoansCount = pLoans.filter((l) => l.remainingCount > 0).length;
    const overdueInsts = pInsts.filter((i) => i.status === 'overdue');
    const unpaidInsts = pInsts.filter((i) => !i.paid);

    let nextDueGroup = null;
    if (unpaidInsts.length > 0) {
      const firstDate = unpaidInsts[0].dueDate;
      const sameDateItems = unpaidInsts.filter((i) => i.dueDate === firstDate);
      nextDueGroup = {
        dueDate: firstDate,
        ym: unpaidInsts[0].ym,
        total: sameDateItems.reduce((s, x) => s + x.amount, 0),
        items: sameDateItems,
        status: sameDateItems.some((x) => x.status === 'overdue')
          ? 'overdue'
          : firstDate === UI.todayISO
          ? 'today'
          : 'upcoming'
      };
    }

    const monthMap = new Map();
    pInsts.forEach((inst) => {
      if (!monthMap.has(inst.ym)) {
        monthMap.set(inst.ym, {
          ym: inst.ym,
          dueDate: inst.dueDate,
          items: [],
          total: 0,
          amortizationTotal: 0,
          interestTotal: 0,
          paidAmount: 0
        });
      }
      const m = monthMap.get(inst.ym);
      m.items.push(inst);
      m.total += inst.amount;
      m.amortizationTotal += inst.amortizationPart;
      m.interestTotal += inst.interestPart;
      if (inst.paid) m.paidAmount += inst.amount;
    });

    let runningPersonCum = 0;
    const monthlyConsolidated = Array.from(monthMap.values())
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .map((m, idx) => {
        runningPersonCum += m.total;
        const allPaid = m.items.every((i) => i.paid);
        const somePaid = m.items.some((i) => i.paid);
        const hasOverdue = m.items.some((i) => i.status === 'overdue');
        const isToday = !allPaid && m.items.some((i) => i.dueDate === UI.todayISO);
        const latestRecDate = m.items.map((i) => i.receivedDate).filter(Boolean).sort().pop() || '';
        const notesCombined = Array.from(new Set(m.items.map((i) => i.note).filter(Boolean))).join(' • ');

        return {
          index: idx + 1,
          ...m,
          allPaid,
          somePaid,
          status: allPaid ? 'paid' : hasOverdue ? 'overdue' : isToday ? 'today' : 'upcoming',
          receivedDate: latestRecDate,
          notesCombined,
          remainingAfter: Math.max(0, totalContracted - runningPersonCum)
        };
      });

    return {
      ...person,
      loans: pLoans,
      installments: pInsts,
      monthlyConsolidated,
      loansCount: pLoans.length,
      activeLoansCount,
      totalPrincipal: round2(totalPrincipal),
      totalContracted: round2(totalContracted),
      totalPaid: round2(totalPaid),
      totalPaidAmortization: round2(totalPaidAmortization),
      totalPaidInterest: round2(totalPaidInterest),
      totalDiscountSaved: round2(totalDiscountSaved),
      totalRemaining: round2(totalRemaining),
      totalRemainingPrincipal: round2(totalRemainingPrincipal),
      totalProfit: round2(totalProfit),
      pct,
      overdueCount: overdueInsts.length,
      overdueAmount: round2(overdueInsts.reduce((s, i) => s + i.amount, 0)),
      nextDueGroup
    };
  });

  const scopedLoans = filterEntityId === 'all'
    ? enrichedLoans
    : enrichedLoans.filter((l) => l.personId === filterEntityId);

  const scopedInstallments = scopedLoans
    .flatMap((l) => l.installments)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.personName.localeCompare(b.personName));

  const totalPrincipal = round2(scopedLoans.reduce((s, l) => s + l.principal, 0));
  const totalContracted = round2(scopedLoans.reduce((s, l) => s + l.contractedTotal, 0));
  const totalReceived = round2(scopedLoans.reduce((s, l) => s + l.paidAmount, 0));
  const totalPaidAmortization = round2(scopedLoans.reduce((s, l) => s + l.paidAmortization, 0));
  const totalPaidInterest = round2(scopedLoans.reduce((s, l) => s + l.paidInterest, 0));
  const totalDiscountSaved = round2(scopedLoans.reduce((s, l) => s + l.totalDiscountSaved, 0));
  const totalRemaining = round2(Math.max(0, totalContracted - totalReceived));
  const totalRemainingPrincipal = round2(scopedLoans.reduce((s, l) => s + l.remainingPrincipal, 0));
  const totalRemainingInterest = round2(scopedLoans.reduce((s, l) => s + l.remainingInterest, 0));
  const totalProfit = round2(Math.max(0, totalContracted - totalPrincipal));
  const progressPct = totalContracted > 0 ? (totalReceived / totalContracted) * 100 : 0;

  const overdueInsts = scopedInstallments.filter((i) => i.status === 'overdue');
  const unpaidScoped = scopedInstallments.filter((i) => !i.paid);

  let nextReceivableGroup = null;
  if (unpaidScoped.length > 0) {
    const first = unpaidScoped[0];
    const samePersonAndDate = unpaidScoped.filter(
      (i) => i.personId === first.personId && i.dueDate === first.dueDate
    );
    nextReceivableGroup = {
      personId: first.personId,
      personName: first.personName,
      dueDate: first.dueDate,
      ym: first.ym,
      total: round2(samePersonAndDate.reduce((s, x) => s + x.amount, 0)),
      amortizationTotal: round2(samePersonAndDate.reduce((s, x) => s + x.amortizationPart, 0)),
      interestTotal: round2(samePersonAndDate.reduce((s, x) => s + x.interestPart, 0)),
      items: samePersonAndDate,
      status: samePersonAndDate.some((x) => x.status === 'overdue')
        ? 'overdue'
        : first.dueDate === UI.todayISO
        ? 'today'
        : 'upcoming'
    };
  }

  const chartMonthMap = new Map();
  scopedInstallments.forEach((inst) => {
    if (!chartMonthMap.has(inst.ym)) {
      chartMonthMap.set(inst.ym, {
        ym: inst.ym,
        year: inst.ym.split('-')[0],
        paid: 0,
        pending: 0,
        overdue: 0,
        total: 0,
        amortization: 0,
        interest: 0,
        items: []
      });
    }
    const cm = chartMonthMap.get(inst.ym);
    cm.total += inst.amount;
    cm.amortization += inst.amortizationPart;
    cm.interest += inst.interestPart;
    cm.items.push(inst);
    if (inst.paid) cm.paid += inst.amount;
    else if (inst.status === 'overdue') cm.overdue += inst.amount;
    else cm.pending += inst.amount;
  });
  const monthlyChart = Array.from(chartMonthMap.values()).sort((a, b) => a.ym.localeCompare(b.ym));

  const yearMap = new Map();
  monthlyChart.forEach((m) => {
    if (!yearMap.has(m.year)) {
      yearMap.set(m.year, { year: m.year, total: 0, paid: 0, remaining: 0, monthsCount: 0 });
    }
    const y = yearMap.get(m.year);
    y.total += m.total;
    y.paid += m.paid;
    y.remaining += (m.pending + m.overdue);
    y.monthsCount += 1;
  });
  const yearlySummary = Array.from(yearMap.values()).sort((a, b) => a.year.localeCompare(b.year));

  const resultObj = {
    mode: activeMode,
    isPay,
    peopleSummaries,
    allLoans: enrichedLoans,
    scopedLoans,
    scopedInstallments,
    monthlyChart,
    yearlySummary,
    availableYears: Array.from(new Set(enrichedLoans.flatMap((l) => l.installments.map((i) => i.ym.split('-')[0])))).sort(),
    totalPrincipal,
    totalContracted,
    totalReceived,
    totalPaidAmortization,
    totalPaidInterest,
    totalDiscountSaved,
    totalRemaining,
    totalRemainingPrincipal,
    totalRemainingInterest,
    totalProfit,
    progressPct,
    paidInstCount: scopedInstallments.filter((i) => i.paid).length,
    totalInstCount: scopedInstallments.length,
    overdueCount: overdueInsts.length,
    overdueAmount: round2(overdueInsts.reduce((s, i) => s + i.amount, 0)),
    nextReceivableGroup
  };
  portfolioMemoMap.set(cacheKey, resultObj);
  return resultObj;
}

export function computeSimulator() {
  const pv = Math.max(0, Number(UI.simPrincipal) || 0);
  const n = Math.max(1, Math.min(180, Math.round(Number(UI.simMonths) || 1)));
  const startDate = UI.simStartDate || '2027-01-10';

  let pmt = 0;
  let effectiveRatePct = 0;

  if (UI.simMode === 'price') {
    effectiveRatePct = Math.max(0, Number(UI.simRate) || 0);
    const i = effectiveRatePct / 100;
    if (pv > 0) {
      pmt = i === 0 ? pv / n : (pv * i) / (1 - Math.pow(1 + i, -n));
    }
  } else {
    pmt = Math.max(0, Number(UI.simFixedPmt) || 0);
    effectiveRatePct = calculateImplicitRate(pv, pmt, n);
  }

  const i = effectiveRatePct / 100;
  let balance = pv;
  let totalInterest = 0;
  const rows = [];

  for (let k = 1; k <= n; k++) {
    const startBal = balance;
    const interest = i > 0 ? startBal * i : Math.max(0, (pmt * n - pv) / n);
    const amort = Math.max(0, pmt - interest);
    const endBal = Math.max(0, startBal - amort);
    totalInterest += Math.max(0, pmt - (pv / n));

    const { ym, dueDate } = buildDueDateFromStart(startDate, k - 1);
    rows.push({
      number: k,
      ym,
      dueDate,
      startBalance: startBal,
      pmt,
      interest,
      amortization: amort,
      endBalance: k === n ? 0 : endBal
    });
    balance = endBal;
  }

  const totalReceivable = pmt * n;
  const grossProfit = Math.max(0, totalReceivable - pv);
  const roiPct = pv > 0 ? (grossProfit / pv) * 100 : 0;

  return { pv, n, startDate, pmt, effectiveRatePct, totalReceivable, grossProfit, roiPct, rows };
}
