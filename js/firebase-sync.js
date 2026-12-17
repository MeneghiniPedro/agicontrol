// ============================================================================
// AgiControl v1.2.1 — Motor Firebase Authentication & Cloud Firestore (OCC/Chunks)
// ============================================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  verifyBeforeUpdateEmail,
  signOut,
  updatePassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  onSnapshot,
  writeBatch,
  runTransaction
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import {
  FIREBASE_CONFIG,
  USERNAME_INTERNAL_DOMAIN,
  FIRESTORE_INLINE_MAX_CHARS,
  FIRESTORE_CHUNK_SIZE_CHARS
} from './config.js?v=1.2.1';
import {
  normalizeUsernameSlug,
  isValidRealEmail,
  extractDisplayUsername,
  formatDateTimeBR
} from './utils.js?v=1.2.1';
import {
  UI,
  session,
  createInitialPortfolioState,
  triggerRender,
  renderAuthFallbackHTML,
  clearFinanceTxSelection,
  isCurrentUserAdmin,
  showToast,
  saveUserLocalCache,
  saveWelcomeDismissedLocal,
  loadWelcomeDismissedLocal
} from './state.js?v=1.2.1';
import {
  normalizeOrMigrateState,
  loadUserLocalCache,
  ensureValidSelections
} from './engine-loans.js?v=1.2.1';
import { ensureFinanceSeededOnAccess } from './engine-finance.js?v=1.2.1';

export function cleanupFirestoreSubscriptions() {
  if (typeof session.portfolioUnsubscribe === 'function') {
    try { session.portfolioUnsubscribe(); } catch (ignore) {}
  }
  if (typeof session.userRoleUnsubscribe === 'function') {
    try { session.userRoleUnsubscribe(); } catch (ignore) {}
  }
  session.portfolioUnsubscribe = null;
  session.userRoleUnsubscribe = null;
  session.firestorePortfolioRef = null;
  session.firestoreUserDocRef = null;
}

export function mapFirebaseAuthError(err, mode = 'login') {
  const code = String(err?.code || '');
  if (code === 'auth/email-already-in-use') {
    return mode === 'register'
      ? 'Este e-mail ou nome de usuário já está em uso. Tente outro ou clique em "Entrar".'
      : 'Este endereço de e-mail já está vinculado a outra conta.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return mode === 'reset'
      ? 'Não encontramos uma conta com este e-mail de recuperação.'
      : 'Usuário/e-mail ou senha incorretos.';
  }
  if (code === 'auth/weak-password') {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (code === 'auth/invalid-email') {
    return mode === 'reset' || mode === 'register'
      ? 'Informe um endereço de e-mail válido (ex: nome@dominio.com).'
      : 'Usuário ou e-mail inválido. Use letras, números, ponto, traço ou underline (mín. 3 caracteres) ou seu e-mail.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Esta operação requer habilitação no console do Firebase (Authentication → Settings / Sign-in method).';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domínio atual ainda não autorizado no Firebase Authentication → Settings → Domínios autorizados.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Falha de conexão com a internet ao comunicar com o Firebase.';
  }
  if (mode === 'reset') {
    return `Não foi possível enviar o e-mail de redefinição (${code || 'verifique o endereço'}).`;
  }
  return mode === 'register'
    ? `Não foi possível concluir o cadastro (${code || 'erro desconhecido'}).`
    : `Não foi possível entrar (${code || 'erro desconhecido'}).`;
}

// Inicializa conexão com o Firebase e escuta sessão em tempo real
export function initFirebaseEngine() {
  if (session.firebaseApp) return;
  try {
    session.firebaseApp = initializeApp(FIREBASE_CONFIG);
    session.firestoreAuth = getAuth(session.firebaseApp);
    session.firestoreDb = getFirestore(session.firebaseApp);
  } catch (initErr) {
    console.error('Erro ao inicializar SDK Firebase:', initErr);
    UI.authInitializing = false;
    UI.vaultError = 'Erro ao inicializar o Firebase neste navegador.';
    triggerRender();
    return;
  }

  onAuthStateChanged(session.firestoreAuth, async (user) => {
    cleanupFirestoreSubscriptions();

    if (!user) {
      session.firestoreUser = null;
      session.appState = createInitialPortfolioState();
      UI.authInitializing = false;
      UI.vaultUnlocked = false;
      UI.vaultBusy = false;
      session.remoteSyncConfirmed = false;
      session.lastKnownRemoteRevision = 0;
      UI.currentUserUid = '';
      UI.currentUsername = '';
      UI.currentUserEmail = '';
      UI.hasRecoveryEmail = false;
      UI.currentUserRole = 'user';
      UI.userPasswordNotice = null;
      UI.adminUsersList = [];
      UI.adminUsersLoaded = false;
      UI.adminPasswordModal = null;
      UI.adminDeleteUserModal = null;
      UI.welcomeModalOpen = false;
      UI.welcomeStep = 0;
      clearFinanceTxSelection();
      UI.appModule = 'loans';
      UI.activeTab = 'dashboard';
      triggerRender();
      return;
    }

    await attachAuthenticatedUserSession(user);
  });
}


export function withTimeout(promise, ms = 8000, label = 'TIMEOUT') {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(label)), ms))
  ]);
}

export function buildLightweightPortfolioStats(stateObj, approxBytes = 0, chunksCount = 0) {
  const s = stateObj || {};
  const fin = s.finance || {};
  return {
    peopleCount: Array.isArray(s.people) ? s.people.length : 0,
    loansCount: Array.isArray(s.loans) ? s.loans.length : 0,
    creditorsCount: Array.isArray(s.creditors) ? s.creditors.length : 0,
    payablesCount: Array.isArray(s.payables) ? s.payables.length : 0,
    finAccountsCount: Array.isArray(fin.accounts) ? fin.accounts.length : 0,
    finTxCount: Array.isArray(fin.transactions) ? fin.transactions.length : 0,
    approxBytes: Math.max(0, Number(approxBytes) || 0),
    chunksCount: Math.max(0, Number(chunksCount) || 0),
    revision: Math.max(0, Number(s.revision) || 0),
    updatedAt: s.updatedAt || new Date().toISOString(),
    lastAction: String(s.lastAction || '').slice(0, 120)
  };
}

export function canonicalUsernameKey(rawUsername) {
  const slug = normalizeUsernameSlug(rawUsername).replace(/[^a-z0-9._-]/g, '');
  return slug.length >= 3 ? slug : '';
}

export async function syncUsernameDirectoryIndex(uid, displayUsername, currentAuthEmail, pendingAuthEmail = '') {
  if (!session.firestoreDb || !uid || !displayUsername || !currentAuthEmail) return;
  const slug = canonicalUsernameKey(displayUsername);
  const cleanAuthEmail = String(currentAuthEmail).trim().toLowerCase();
  if (!slug || !cleanAuthEmail) return;

  try {
    const uIdxRef = doc(session.firestoreDb, 'usernames', slug);
    const existingSnap = await withTimeout(getDoc(uIdxRef), 6000, 'UNAME_INDEX_GET_TIMEOUT');
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() || {};
      if (existingData.uid && existingData.uid !== uid) {
        console.warn(`Conflito de índice de username "${slug}": pertence a outro UID.`);
        return;
      }
    }

    // Mantém estritamente os campos permitidos em firestore.rules: ['uid', 'authEmail', 'pendingAuthEmail', 'updatedAt']
    const payload = {
      uid,
      authEmail: cleanAuthEmail,
      updatedAt: new Date().toISOString()
    };
    const cleanPending = String(pendingAuthEmail || '').trim().toLowerCase();
    if (cleanPending && cleanPending !== cleanAuthEmail && isValidRealEmail(cleanPending)) {
      payload.pendingAuthEmail = cleanPending;
    }
    await withTimeout(setDoc(uIdxRef, payload), 6000, 'UNAME_INDEX_SET_TIMEOUT');
  } catch (err) {
    console.warn('Aviso ao sincronizar índice usernames/{usernameLower}:', err);
  }
}

export async function resolveLoginEmailCandidates(rawIdentifier) {
  const trimmed = String(rawIdentifier || '').trim();
  if (!trimmed) return { candidates: [], hasIndexDoc: false };
  if (trimmed.includes('@')) {
    return { candidates: [trimmed.toLowerCase()], hasIndexDoc: false };
  }

  const slug = canonicalUsernameKey(trimmed);
  if (!slug) return { candidates: [], hasIndexDoc: false };

  const candidates = [];
  let hasIndexDoc = false;
  const pushUnique = (em) => {
    const clean = String(em || '').trim().toLowerCase();
    if (clean && clean.includes('@') && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  if (session.firestoreDb) {
    try {
      const snap = await withTimeout(getDoc(doc(session.firestoreDb, 'usernames', slug)), 6000, 'UNAME_LOOKUP_TIMEOUT');
      if (snap.exists()) {
        hasIndexDoc = true;
        const d = snap.data() || {};
        if (d.authEmail) pushUnique(d.authEmail);
        if (d.pendingAuthEmail) pushUnique(d.pendingAuthEmail);
      }
    } catch (err) {
      console.warn('Aviso ao consultar usernames/{usernameLower} no login:', err);
    }
  }

  // Fallback legado para contas sintéticas anteriores ainda não indexadas
  pushUnique(`${slug}${USERNAME_INTERNAL_DOMAIN}`);
  return { candidates, hasIndexDoc };
}

export async function deleteUsernameDirectoryIndexQuietly(username, expectedUid = '') {
  if (!session.firestoreDb || !username) return;
  const slug = canonicalUsernameKey(username);
  if (!slug) return;
  try {
    const ref = doc(session.firestoreDb, 'usernames', slug);
    const snap = await withTimeout(getDoc(ref), 5000, 'UNAME_DEL_GET_TIMEOUT');
    if (!snap.exists()) return;
    const ownerUid = snap.data()?.uid || '';
    if (!expectedUid || ownerUid === expectedUid || isCurrentUserAdmin()) {
      await deleteDoc(ref);
    }
  } catch (err) {
    console.warn('Aviso ao remover documento em usernames/{usernameLower}:', err);
  }
}

export async function syncOwnProfileStatsQuietly(stateObj, approxBytes = 0, chunksCount = 0) {
  if (!session.firestoreUserDocRef || !session.firestoreUser) return;
  try {
    const stats = buildLightweightPortfolioStats(stateObj, approxBytes, chunksCount);
    const realEmail = isValidRealEmail(session.firestoreUser.email) ? session.firestoreUser.email : '';
    const patch = {
      portfolioStats: stats,
      hasRecoveryEmail: Boolean(realEmail),
      updatedAt: new Date().toISOString()
    };
    if (realEmail) patch.recoveryEmail = realEmail;
    await updateDoc(session.firestoreUserDocRef, patch);
  } catch (err) {
    console.warn('Aviso ao atualizar resumo leve de estatísticas do perfil:', err);
  }
}

export async function readPortfolioFromFirestore(uid, portSnap) {
  if (!portSnap || !portSnap.exists()) return null;
  const pData = portSnap.data() || {};
  let rawJsonStr = '';

  if (pData.isChunked && Number(pData.chunksCount) > 0) {
    const totalChunks = Number(pData.chunksCount) || 0;
    const chunkPromises = [];
    for (let i = 0; i < totalChunks; i++) {
      chunkPromises.push(getDoc(doc(session.firestoreDb, 'portfolios', uid, 'chunks', `chunk_${i}`)));
    }
    const chunkSnaps = await withTimeout(Promise.all(chunkPromises), 12000, 'CHUNKS_READ_TIMEOUT');
    const parts = chunkSnaps.map((cs, idx) => {
      if (!cs.exists()) throw new Error(`MISSING_CHUNK_${idx}`);
      return String(cs.data()?.data || '');
    });
    rawJsonStr = parts.join('');
    UI.lastStorageChunks = totalChunks;
  } else if (typeof pData.payloadJSON === 'string') {
    rawJsonStr = pData.payloadJSON;
    UI.lastStorageChunks = 0;
  } else {
    const normDirect = normalizeOrMigrateState(pData);
    if (normDirect) {
      normDirect.revision = Math.max(normDirect.revision || 0, Number(pData.revision) || 0);
    }
    return normDirect;
  }

  UI.lastStorageBytes = new Blob([rawJsonStr]).size;
  const parsedRaw = JSON.parse(rawJsonStr);
  const norm = normalizeOrMigrateState(parsedRaw);
  if (norm) {
    norm.revision = Math.max(norm.revision || 0, Number(pData.revision) || 0);
  }
  return norm;
}

export async function deletePortfolioAndChunks(targetUid) {
  if (!session.firestoreDb || !targetUid) return;
  try {
    const chunksCol = collection(session.firestoreDb, 'portfolios', targetUid, 'chunks');
    const chunksSnap = await getDocs(chunksCol);
    if (!chunksSnap.empty) {
      const batch = writeBatch(session.firestoreDb);
      chunksSnap.forEach((cDoc) => batch.delete(cDoc.ref));
      await batch.commit();
    }
  } catch (ignore) {
    // Se for Admin excluindo outro usuário, Admin não lê chunks alheios por privacidade;
    // tenta apagar índices padrão chunk_0..chunk_19 diretamente com delete permitido
    if (targetUid !== UI.currentUserUid) {
      try {
        const batch = writeBatch(session.firestoreDb);
        for (let i = 0; i < 20; i++) {
          batch.delete(doc(session.firestoreDb, 'portfolios', targetUid, 'chunks', `chunk_${i}`));
        }
        await batch.commit();
      } catch (ign2) {}
    }
  }
  await deleteDoc(doc(session.firestoreDb, 'portfolios', targetUid));
}

export async function attachAuthenticatedUserSession(user) {
  session.firestoreUser = user;
  const uid = user.uid;
  session.remoteSyncConfirmed = false;
  session.lastKnownRemoteRevision = 0;

  UI.currentUserUid = uid;
  UI.currentUserEmail = isValidRealEmail(user.email) ? user.email : '';
  UI.hasRecoveryEmail = Boolean(UI.currentUserEmail);
  UI.syncMode = 'firebase';
  UI.syncStatus = 'connecting';
  UI.syncMessage = 'Carregando sua conta...';

  const fallbackUsername = extractDisplayUsername(session.pendingRegistrationUsername, user.email || '');
  const cachedUserPortfolio = loadUserLocalCache(uid);

  try {
    session.firestoreUserDocRef = doc(session.firestoreDb, 'users', uid);
    session.firestorePortfolioRef = doc(session.firestoreDb, 'portfolios', uid);

    // 1. Garante que o documento de perfil users/{uid} exista (todo novo usuário nasce com role: 'user' e sem adminSecret)
    let userSnap = await withTimeout(getDoc(session.firestoreUserDocRef), 8000, 'USER_DOC_TIMEOUT');
    if (!userSnap.exists()) {
      const newProfile = {
        username: fallbackUsername,
        usernameLower: normalizeUsernameSlug(fallbackUsername),
        role: 'user',
        hasRecoveryEmail: Boolean(UI.currentUserEmail),
        ...(UI.currentUserEmail ? { recoveryEmail: UI.currentUserEmail } : {}),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await withTimeout(setDoc(session.firestoreUserDocRef, newProfile), 8000, 'USER_CREATE_TIMEOUT');
      userSnap = await withTimeout(getDoc(session.firestoreUserDocRef), 8000, 'USER_RELOAD_TIMEOUT');
    }
    session.pendingRegistrationUsername = '';

    const extractNoticeFromProfile = (d) => {
      if (!d) return null;
      if (d.mustChangePassword || d.adminPasswordNotice || d.provisionalPasswordNote) {
        return {
          mustChangePassword: Boolean(d.mustChangePassword),
          provisionalPasswordNote: d.provisionalPasswordNote || '',
          adminPasswordNotice: d.adminPasswordNotice || '',
          updatedAt: d.passwordNoticeUpdatedAt || d.updatedAt || '',
          by: d.passwordNoticeBy || 'Administrador'
        };
      }
      return null;
    };

    const profileData = userSnap.exists() ? userSnap.data() : { role: 'user' };
    UI.currentUsername = profileData.username || fallbackUsername;
    UI.currentUserRole = profileData.role === 'admin' ? 'admin' : 'user';
    UI.userPasswordNotice = extractNoticeFromProfile(profileData);

    // Auto-sincroniza o índice usernames/{usernameLower} -> authEmail (e limpa pendingRecoveryEmail se já confirmado no Auth)
    const currentAuthEmailLower = String(user.email || '').trim().toLowerCase();
    const pendingInProfile = String(profileData.pendingRecoveryEmail || '').trim().toLowerCase();
    const stillPendingEmail = pendingInProfile && pendingInProfile !== currentAuthEmailLower ? pendingInProfile : '';
    syncUsernameDirectoryIndex(uid, UI.currentUsername, currentAuthEmailLower, stillPendingEmail);

    if (UI.currentUserEmail && (profileData.recoveryEmail !== UI.currentUserEmail || profileData.pendingRecoveryEmail)) {
      updateDoc(session.firestoreUserDocRef, {
        hasRecoveryEmail: true,
        recoveryEmail: UI.currentUserEmail,
        ...(pendingInProfile === currentAuthEmailLower ? { pendingRecoveryEmail: deleteField() } : {}),
        updatedAt: new Date().toISOString()
      }).catch(() => {});
    }

    if (!isCurrentUserAdmin() && (UI.activeTab === 'cloud' || UI.activeTab === 'admin')) {
      UI.activeTab = 'dashboard';
    }

    // 2. Carrega cache local imediatamente se disponível e busca atualização real na nuvem
    if (cachedUserPortfolio) {
      session.appState = cachedUserPortfolio;
      ensureValidSelections();
    } else {
      session.appState = createInitialPortfolioState();
    }

    const portSnap = await withTimeout(getDoc(session.firestorePortfolioRef), 8000, 'PORTFOLIO_DOC_TIMEOUT');
    if (!portSnap.exists()) {
      const emptyInitial = {
        ...(cachedUserPortfolio || createInitialPortfolioState()),
        revision: 1
      };
      session.appState = emptyInitial;
      const initJson = JSON.stringify(emptyInitial);
      UI.lastStorageBytes = new Blob([initJson]).size;
      UI.lastStorageChunks = 0;

      await withTimeout(
        setDoc(session.firestorePortfolioRef, {
          ownerUid: uid,
          revision: 1,
          isChunked: false,
          chunksCount: 0,
          approxBytes: UI.lastStorageBytes,
          payloadJSON: initJson,
          updatedAt: emptyInitial.updatedAt,
          lastAction: cachedUserPortfolio ? 'Cache restaurado na nuvem' : 'Conta criada — carteira em branco'
        }),
        8000,
        'PORTFOLIO_CREATE_TIMEOUT'
      );
      session.remoteSyncConfirmed = true;
      session.lastKnownRemoteRevision = 1;
      saveUserLocalCache(uid, emptyInitial);
      syncOwnProfileStatsQuietly(emptyInitial, UI.lastStorageBytes, 0);
    } else {
      const norm = await readPortfolioFromFirestore(uid, portSnap);
      session.appState = norm || cachedUserPortfolio || createInitialPortfolioState();
      session.remoteSyncConfirmed = true;
      session.lastKnownRemoteRevision = Math.max(0, Number(session.appState.revision) || Number(portSnap.data()?.revision) || 0);
      session.appState.revision = session.lastKnownRemoteRevision;
      saveUserLocalCache(uid, session.appState);
      if (!profileData.portfolioStats) {
        syncOwnProfileStatsQuietly(session.appState, UI.lastStorageBytes, UI.lastStorageChunks);
      }
    }

    const preferredMod = profileData.preferredStartModule === 'finance'
      ? 'finance'
      : (profileData.preferredStartModule === 'loans' ? 'loans' : '');

    if (preferredMod === 'finance') {
      UI.appModule = 'finance';
      UI.activeTab = 'fin_dash';
      ensureFinanceSeededOnAccess(session.appState);
    } else if (preferredMod === 'loans') {
      UI.appModule = 'loans';
      UI.activeTab = 'dashboard';
    }

    const isOnboardingDismissed = Boolean(profileData.onboardingDismissed) || loadWelcomeDismissedLocal(uid);
    if (profileData.onboardingDismissed) {
      saveWelcomeDismissedLocal(uid, true);
    }
    if (!isOnboardingDismissed) {
      UI.welcomeModalOpen = true;
      UI.welcomeStep = 0;
      UI.welcomeSelectedModule = preferredMod || UI.appModule || 'loans';
      UI.welcomeDontShowAgain = false;
    }

    ensureValidSelections();
    UI.authInitializing = false;
    UI.vaultUnlocked = true;
    UI.vaultBusy = false;
    UI.vaultError = '';
    UI.syncStatus = 'synced';
    UI.lastSyncedTime = formatDateTimeBR(session.appState.updatedAt);
    UI.syncMessage = 'Salvo no Firebase';
  } catch (err) {
    console.error('Aviso ao sincronizar sessão com Firestore:', err);
    session.pendingRegistrationUsername = '';
    // IMPORTANTE (DAT-02): session.remoteSyncConfirmed permanece FALSE!
    // Libera visualização do cache local se houver, mas bloqueia sobrescrita destrutiva da nuvem até confirmar leitura remota
    session.remoteSyncConfirmed = false;
    if (!UI.currentUsername) UI.currentUsername = fallbackUsername;
    if (cachedUserPortfolio) {
      session.appState = cachedUserPortfolio;
      session.lastKnownRemoteRevision = Math.max(0, Number(cachedUserPortfolio.revision) || 0);
    }
    ensureValidSelections();
    UI.authInitializing = false;
    UI.vaultUnlocked = true;
    UI.vaultBusy = false;
    UI.syncStatus = 'error';
    UI.syncMessage = 'Modo leitura (reconectando...)';
  }

  try {
    triggerRender();
  } catch (renderErr) {
    console.error('Erro ao renderizar painel:', renderErr);
    UI.authInitializing = false;
    UI.vaultUnlocked = false;
    UI.vaultBusy = false;
    UI.vaultError = 'Ocorreu um erro ao exibir sua carteira. Clique em "Voltar para o Login" ou recarregue a página.';
    try {
      const root = document.getElementById('app-root');
      if (root) root.innerHTML = renderAuthFallbackHTML();
    } catch (ignore) {}
  }

  // 3. Escuta em tempo real mudanças no perfil (promoção/rebaixamento Admin e avisos de senha)
  if (session.firestoreUserDocRef) {
    session.userRoleUnsubscribe = onSnapshot(
      session.firestoreUserDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const nextRole = d.role === 'admin' ? 'admin' : 'user';
        const nextName = d.username || UI.currentUsername;
        const nextNotice = (d.mustChangePassword || d.adminPasswordNotice || d.provisionalPasswordNote)
          ? {
              mustChangePassword: Boolean(d.mustChangePassword),
              provisionalPasswordNote: d.provisionalPasswordNote || '',
              adminPasswordNotice: d.adminPasswordNotice || '',
              updatedAt: d.passwordNoticeUpdatedAt || d.updatedAt || '',
              by: d.passwordNoticeBy || 'Administrador'
            }
          : null;
        const prevNoticeJSON = JSON.stringify(UI.userPasswordNotice);
        const nextNoticeJSON = JSON.stringify(nextNotice);
        const changed = nextRole !== UI.currentUserRole || nextName !== UI.currentUsername || prevNoticeJSON !== nextNoticeJSON;

        UI.currentUserRole = nextRole;
        UI.currentUsername = nextName;
        UI.userPasswordNotice = nextNotice;

        if (!isCurrentUserAdmin() && (UI.activeTab === 'cloud' || UI.activeTab === 'admin')) {
          UI.activeTab = 'dashboard';
        }
        if (changed) triggerRender();
      },
      (err) => console.warn('Aviso listener perfil:', err)
    );
  }

  // 4. Escuta em tempo real mudanças na carteira desse usuário entre celular e PC
  if (session.firestorePortfolioRef) {
    session.portfolioUnsubscribe = onSnapshot(
      session.firestorePortfolioRef,
      async (docSnap) => {
        if (session.isSavingInProgress) return;
        if (!docSnap.exists()) return;
        const rawDoc = docSnap.data() || {};
        const incomingRev = Math.max(0, Number(rawDoc.revision) || 0);
        // Evita reprocessar eco idêntico da própria gravação já aplicada localmente
        if (session.remoteSyncConfirmed && incomingRev > 0 && incomingRev === session.lastKnownRemoteRevision && UI.syncStatus === 'synced') {
          return;
        }
        try {
          const norm = await readPortfolioFromFirestore(uid, docSnap);
          if (norm) {
            session.remoteSyncConfirmed = true;
            session.lastKnownRemoteRevision = Math.max(incomingRev, Number(norm.revision) || 0);
            norm.revision = session.lastKnownRemoteRevision;
            session.appState = norm;
            saveUserLocalCache(uid, session.appState);
            ensureValidSelections();
            UI.syncStatus = 'synced';
            UI.lastSyncedTime = formatDateTimeBR(session.appState.updatedAt);
            UI.syncMessage = 'Salvo no Firebase';
            triggerRender();
          }
        } catch (e) {
          console.error('Erro sincronização em tempo real:', e);
        }
      },
      (err) => {
        console.error('Erro listener carteira:', err);
        UI.syncStatus = 'error';
        UI.syncMessage = 'Erro de conexão';
        triggerRender();
      }
    );
  }
}

// Validação da Chave Secreta de Admin diretamente nas Regras do Firestore (system_secrets/admin_key)
export async function promoteCurrentUserToAdminWithSecret(secretCandidate) {
  if (!session.firestoreUser || !session.firestoreUserDocRef) {
    throw new Error('NOT_AUTHENTICATED');
  }
  const cleanSecret = String(secretCandidate || '').trim();
  if (!cleanSecret) {
    throw new Error('EMPTY_SECRET');
  }

  await updateDoc(session.firestoreUserDocRef, {
    role: 'admin',
    adminSecret: cleanSecret,
    promotedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  // Limpa imediatamente o campo adminSecret com tentativa de retry caso a rede oscile (SEC-04)
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await updateDoc(session.firestoreUserDocRef, { adminSecret: deleteField() });
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 400));
    }
  }

  UI.currentUserRole = 'admin';
}

// ============================================================================
// PERSISTÊNCIA TRANSACIONAL COM ANTI-SOBRESCRITA (OCC) E PARTICIONAMENTO > 1 MiB
// ============================================================================
export async function persistState(nextState, actionDescription, toastMessage = 'Alteração salva na nuvem!', forceOverwriteConflict = false) {
  if (!UI.vaultUnlocked || !session.firestoreUser || !session.firestorePortfolioRef) {
    showToast('Faça login na sua conta antes de salvar alterações.', 'error');
    return;
  }

  // Trava crítica anti-perda de dados (DAT-02): se a carga inicial caiu em timeout, tenta sincronizar primeiro antes de permitir gravação!
  if (!session.remoteSyncConfirmed && !forceOverwriteConflict) {
    try {
      UI.syncStatus = 'connecting';
      UI.syncMessage = 'Verificando nuvem...';
      triggerRender();
      const checkSnap = await withTimeout(getDoc(session.firestorePortfolioRef), 7000, 'PRE_SAVE_CHECK_TIMEOUT');
      if (checkSnap.exists()) {
        const remoteState = await readPortfolioFromFirestore(session.firestoreUser.uid, checkSnap);
        const remoteRev = Math.max(0, Number(checkSnap.data()?.revision) || Number(remoteState?.revision) || 0);
        if (remoteRev > session.lastKnownRemoteRevision) {
          session.remoteSyncConfirmed = true;
          session.lastKnownRemoteRevision = remoteRev;
          if (remoteState) {
            session.appState = remoteState;
            saveUserLocalCache(session.firestoreUser.uid, session.appState);
            ensureValidSelections();
          }
          UI.syncStatus = 'synced';
          UI.syncMessage = 'Sincronizado da nuvem';
          triggerRender();
          showToast('Sua carteira existente na nuvem foi carregada para evitar perda de dados! Repita a alteração desejada.', 'info');
          return;
        }
      }
      session.remoteSyncConfirmed = true;
    } catch (preErr) {
      console.error('Bloqueio protetivo: sem confirmação da carteira remota:', preErr);
      UI.syncStatus = 'error';
      UI.syncMessage = 'Sem conexão confirmada';
      triggerRender();
      showToast('Conexão instável: gravação pausada para não sobrescrever seus dados na nuvem. Clique em Reconectar.', 'error');
      return;
    }
  }

  if (session.isSavingInProgress) {
    session.pendingSaveQueue = { state: nextState, desc: actionDescription, toast: toastMessage, force: forceOverwriteConflict };
    triggerRender();
    return;
  }

  session.isSavingInProgress = true;
  UI.syncMode = 'firebase';
  UI.syncStatus = 'saving';
  UI.syncMessage = 'Salvando...';

  const baseRevision = session.lastKnownRemoteRevision;
  const nextRevision = baseRevision + 1;
  const updated = {
    ...nextState,
    version: 3,
    revision: nextRevision,
    updatedAt: new Date().toISOString(),
    lastAction: actionDescription
  };

  session.appState = updated;
  ensureValidSelections();
  triggerRender();

  try {
    const serialized = JSON.stringify(updated);
    const approxBytes = new Blob([serialized]).size;
    const needsChunking = serialized.length > FIRESTORE_INLINE_MAX_CHARS;

    if (!needsChunking) {
      // Gravação atômica via Transação Firestore verificando revisão contra sobrescrita concorrente (PC vs Celular)
      await runTransaction(session.firestoreDb, async (tx) => {
        const remoteDoc = await tx.get(session.firestorePortfolioRef);
        if (remoteDoc.exists() && !forceOverwriteConflict) {
          const rData = remoteDoc.data() || {};
          const rRev = Math.max(0, Number(rData.revision) || 0);
          if (rRev > baseRevision) {
            const conflictErr = new Error('REVISION_CONFLICT');
            conflictErr.remoteRevision = rRev;
            throw conflictErr;
          }
        }
        tx.set(session.firestorePortfolioRef, {
          ownerUid: session.firestoreUser.uid,
          revision: nextRevision,
          isChunked: false,
          chunksCount: 0,
          approxBytes,
          payloadJSON: serialized,
          updatedAt: updated.updatedAt,
          lastAction: updated.lastAction
        });
      });
      UI.lastStorageChunks = 0;
    } else {
      // Carteira extensa (> 700 KB / > 1 MiB): verifica revisão remota e grava blocos atômicos via writeBatch (DAT-01)
      const remoteSnap = await getDoc(session.firestorePortfolioRef);
      const prevChunksCount = remoteSnap.exists() ? (Number(remoteSnap.data()?.chunksCount) || 0) : 0;
      if (remoteSnap.exists() && !forceOverwriteConflict) {
        const rRev = Math.max(0, Number(remoteSnap.data()?.revision) || 0);
        if (rRev > baseRevision) {
          const conflictErr = new Error('REVISION_CONFLICT');
          conflictErr.remoteRevision = rRev;
          throw conflictErr;
        }
      }

      const totalChunks = Math.ceil(serialized.length / FIRESTORE_CHUNK_SIZE_CHARS);
      const batch = writeBatch(session.firestoreDb);

      for (let i = 0; i < totalChunks; i++) {
        const slice = serialized.slice(i * FIRESTORE_CHUNK_SIZE_CHARS, (i + 1) * FIRESTORE_CHUNK_SIZE_CHARS);
        const chunkRef = doc(session.firestoreDb, 'portfolios', session.firestoreUser.uid, 'chunks', `chunk_${i}`);
        batch.set(chunkRef, {
          index: i,
          revision: nextRevision,
          data: slice,
          updatedAt: updated.updatedAt
        });
      }
      // Remove eventuais blocos excedentes antigos se a carteira encolheu após exclusão em massa
      for (let oldIdx = totalChunks; oldIdx < prevChunksCount; oldIdx++) {
        batch.delete(doc(session.firestoreDb, 'portfolios', session.firestoreUser.uid, 'chunks', `chunk_${oldIdx}`));
      }

      batch.set(session.firestorePortfolioRef, {
        ownerUid: session.firestoreUser.uid,
        revision: nextRevision,
        isChunked: true,
        chunksCount: totalChunks,
        approxBytes,
        payloadJSON: '',
        updatedAt: updated.updatedAt,
        lastAction: updated.lastAction
      });

      await batch.commit();
      UI.lastStorageChunks = totalChunks;
    }

    session.remoteSyncConfirmed = true;
    session.lastKnownRemoteRevision = nextRevision;
    UI.lastStorageBytes = approxBytes;
    saveUserLocalCache(session.firestoreUser.uid, updated);
    syncOwnProfileStatsQuietly(updated, approxBytes, UI.lastStorageChunks);

    session.isSavingInProgress = false;
    UI.syncStatus = 'synced';
    UI.lastSyncedTime = formatDateTimeBR(updated.updatedAt);
    UI.syncMessage = 'Salvo no Firebase';
    triggerRender();
    if (toastMessage) showToast(toastMessage, 'success');

    if (session.pendingSaveQueue) {
      const next = session.pendingSaveQueue;
      session.pendingSaveQueue = null;
      await persistState(next.state, next.desc, next.toast, Boolean(next.force));
    }
  } catch (err) {
    session.isSavingInProgress = false;

    if (err && err.message === 'REVISION_CONFLICT') {
      console.warn('Conflito de revisão detectado entre dispositivos:', err);
      UI.syncStatus = 'conflict';
      UI.syncMessage = 'Atualizado em outro aparelho';
      const draftSnapshot = updated;
      UI.confirmModal = {
        title: 'Alteração detectada em outro dispositivo!',
        message: 'Sua conta recebeu uma atualização mais recente em outro celular ou computador enquanto esta tela estava aberta. Para evitar apagar lançamentos feitos lá, escolha se deseja carregar a versão mais nova da nuvem (recomendado) ou forçar a gravação desta tela.',
        confirmLabel: 'Carregar versão da nuvem (Seguro)',
        onConfirm: async () => {
          UI.confirmModal = null;
          await window.AppActions.syncNow();
        }
      };
      // Mantém opção manual caso queira salvar backup JSON da tela atual antes de recarregar
      saveUserLocalCache(session.firestoreUser.uid, draftSnapshot);
      triggerRender();
      return;
    }

    console.error('Erro ao salvar no Firestore:', err);
    UI.syncStatus = 'error';
    UI.syncMessage = 'Erro ao salvar';
    triggerRender();
    showToast('Erro ao sincronizar no Firebase. Verifique sua conexão.', 'error');
  }
}

export {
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
};
