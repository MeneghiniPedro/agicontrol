// ============================================================================
// AgiControl v1.2.0 — Telas Compartilhadas (Auth, Backup, Admin, Nuvem & Modais)
// ============================================================================
import {
  APP_VERSION,
  FIREBASE_CONFIG,
  COLOR_THEMES,
  FIN_WIDGET_CATALOG,
  renderAgiControlLogoSVG
} from './config.js?v=1.2.0';
import {
  escapeHTML,
  formatBRL,
  formatPct,
  formatDateBR,
  formatYMShort,
  formatDateTimeBR,
  getInitials,
  round2,
  calculateImplicitRate
} from './utils.js?v=1.2.0';
import {
  UI,
  session,
  isCurrentUserAdmin,
  isFinanceModule,
  isPayablesMode
} from './state.js?v=1.2.0';
import { computePortfolio } from './engine-loans.js?v=1.2.0';
import { createDefaultFinanceState, normalizeFinanceState, computeFinanceOverview, getAccountTypeLabel } from './engine-finance.js?v=1.2.0';

export function renderStatusBadge(status, extraDays = null) {
  if (status === 'paid') {
    return `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800">
      <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> Pago
    </span>`;
  }
  if (status === 'overdue') {
    const dTxt = extraDays && extraDays > 0 ? ` (${extraDays}d)` : '';
    return `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800">
      <i data-lucide="alert-triangle" class="w-3.5 h-3.5"></i> Atrasado${dTxt}
    </span>`;
  }
  if (status === 'today') {
    return `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800">
      <i data-lucide="bell-ring" class="w-3.5 h-3.5"></i> Vence Hoje
    </span>`;
  }
  return `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800">
    <i data-lucide="clock" class="w-3.5 h-3.5"></i> A Vencer
  </span>`;
}

export function renderCloudStatusPill() {
  if (UI.syncStatus === 'saving' || UI.syncStatus === 'connecting') {
    return `
      <div class="h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800 shrink-0" title="${escapeHTML(UI.syncMessage || 'Salvando...')}">
        <span class="w-3.5 h-3.5 rounded-full border-2 border-blue-600 dark:border-blue-300 border-t-transparent animate-spin shrink-0"></span>
        <span class="lg:hidden">Salvando</span>
        <span class="hidden lg:inline">${escapeHTML(UI.syncMessage || 'Salvando...')}</span>
      </div>`;
  }
  if (UI.syncStatus === 'synced') {
    return `
      <div class="h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800 shrink-0" title="Sincronizado na nuvem">
        <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
        <span class="lg:hidden">Salvo</span>
        <span class="hidden lg:inline">Sincronizado</span>
        <button type="button" onclick="AppActions.syncNow()" title="Sincronizar agora" class="p-0.5 rounded hover:bg-emerald-200/60 dark:hover:bg-emerald-800/50 cursor-pointer flex items-center justify-center">
          <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>
        </button>
      </div>`;
  }
  return `
    <button type="button" onclick="AppActions.syncNow()" title="Tentar sincronizar novamente" class="h-8 inline-flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold bg-rose-50 text-rose-700 border border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 cursor-pointer shrink-0">
      <i data-lucide="refresh-cw" class="w-3.5 h-3.5 shrink-0"></i>
      <span>Reconectar</span>
    </button>`;
}


export function renderBackupTab() {
  const recPort = computePortfolio('all', 'receivables');
  const payPort = computePortfolio('all', 'payables');
  const isCloudSynced = UI.syncStatus === 'synced';
  const lastUpdateStr = formatDateTimeBR(session.appState.updatedAt) || 'Agora';

  return `
    <div class="space-y-6">
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-start gap-3.5">
            <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <i data-lucide="database-backup" class="w-5 h-5"></i>
            </div>
            <div>
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">Gerenciamento de Dados • ${escapeHTML(UI.currentUsername)} • v${APP_VERSION}</span>
              <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">Central de Backups, Exportação & Restauração</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">Os backups incluem automaticamente sua carteira de <strong>Empréstimos (Clientes + Meus Bancos)</strong> e todos os dados do <strong>Controle Financeiro</strong>.</p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" onclick="AppActions.syncNow()" class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Sincronizar Nuvem
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs tabular-nums">
          <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 block">Clientes (A Receber)</span>
            <strong class="text-base font-extrabold text-slate-900 dark:text-white mt-1 block">${(session.appState.people || []).length} cliente(s) • ${(session.appState.loans || []).length} contrato(s)</strong>
            <span class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">Contratado: ${formatBRL(recPort.totalContracted)}</span>
          </div>

          <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">Meus Bancos (A Pagar)</span>
            <strong class="text-base font-extrabold text-slate-900 dark:text-white mt-1 block">${(session.appState.creditors || []).length} banco(s) • ${(session.appState.payables || []).length} dívida(s)</strong>
            <span class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">Contratado: ${formatBRL(payPort.totalContracted)}</span>
          </div>

          <div class="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">Sincronização & Armazenamento</span>
            <strong class="text-base font-extrabold ${isCloudSynced ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-400'} mt-1 block">${isCloudSynced ? `Salvo na Nuvem (Rev. #${session.appState.revision || 1})` : 'Sincronizando...'}</strong>
            <span class="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-0.5 block">
              ${UI.lastStorageBytes > 0 ? `${(UI.lastStorageBytes / 1024).toFixed(1)} KB${UI.lastStorageChunks > 0 ? ` (${UI.lastStorageChunks} blocos escaláveis)` : ''} • ` : ''}${escapeHTML(lastUpdateStr)}
            </span>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-5">
          <div class="space-y-2">
            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 text-[11px] font-extrabold uppercase tracking-wider">
              <i data-lucide="download" class="w-3.5 h-3.5"></i> Exportar Dados
            </div>
            <h4 class="text-base font-extrabold text-slate-900 dark:text-white">Salvar Cópia de Segurança no Dispositivo</h4>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Baixe todos os seus clientes, bancos, contratos e histórico de parcelas em formato JSON, Cofre Criptografado (<code>.vault.json</code>) ou planilha CSV/Excel.
            </p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onclick="AppActions.exportBackupJSON()"
              class="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold shadow-sm cursor-pointer text-center"
            >
              <i data-lucide="file-json" class="w-4 h-4"></i>
              <span>Baixar JSON</span>
            </button>

            <button
              type="button"
              onclick="AppActions.exportEncryptedBackupJSON()"
              class="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-extrabold shadow-sm cursor-pointer text-center"
            >
              <i data-lucide="lock" class="w-4 h-4 text-teal-400"></i>
              <span>Backup Cifrado</span>
            </button>

            <button
              type="button"
              onclick="AppActions.exportGeneralCSV()"
              class="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-extrabold cursor-pointer text-center"
            >
              <i data-lucide="file-spreadsheet" class="w-4 h-4 text-emerald-600 dark:text-emerald-400"></i>
              <span>Planilha CSV</span>
            </button>
          </div>
        </div>

        <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-5">
          <div class="space-y-2">
            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
              <i data-lucide="upload" class="w-3.5 h-3.5"></i> Restaurar Backup
            </div>
            <h4 class="text-base font-extrabold text-slate-900 dark:text-white">Importar Arquivo de Backup (<code>.json</code> ou <code>.vault.json</code>)</h4>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Compatível com arquivos <strong>JSON abertos</strong> e cofres criptografados <strong><code>.vault.json</code></strong> (incluindo backups das versões anteriores).
            </p>
          </div>

          <div class="space-y-2.5">
            <button
              type="button"
              onclick="AppActions.triggerImportJSON()"
              class="w-full py-3.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <i data-lucide="upload-cloud" class="w-4 h-4"></i>
              <span>Selecionar Arquivo de Backup (.json / .vault.json)</span>
            </button>
          </div>
        </div>
      </div>

      <div class="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-6 border border-rose-200/80 dark:border-rose-900/60 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="flex items-start gap-3">
          <div class="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <i data-lucide="trash-2" class="w-5 h-5"></i>
          </div>
          <div>
            <h4 class="text-sm font-extrabold text-slate-900 dark:text-white">Zerar Carteira da Minha Conta</h4>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Apaga todos os registros atualmente cadastrados na sua conta para recomeçar em branco. Exporte um backup antes se desejar guardar o histórico.
            </p>
          </div>
        </div>
        <button
          type="button"
          onclick="AppActions.confirmClearEmptyVault()"
          class="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-xs cursor-pointer"
        >
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          <span>Zerar Minha Carteira</span>
        </button>
      </div>
    </div>
  `;
}

// ============================================================================

export function renderAdminPanelTab() {
  if (!isCurrentUserAdmin()) {
    return `
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800">
        <p class="text-sm font-extrabold text-rose-600">Acesso restrito ao Administrador.</p>
      </div>
    `;
  }

  const allUsers = UI.adminUsersList || [];
  const totalUsers = allUsers.length;
  const adminsCount = allUsers.filter((u) => u.role === 'admin').length;
  const regularCount = Math.max(0, totalUsers - adminsCount);
  const pendingNoticesCount = allUsers.filter(
    (u) => u.mustChangePassword || u.provisionalPasswordNote || u.adminPasswordNotice
  ).length;
  const activePortfoliosCount = allUsers.filter(
    (u) =>
      (u.portfolio?.peopleCount || 0) +
        (u.portfolio?.loansCount || 0) +
        (u.portfolio?.creditorsCount || 0) +
        (u.portfolio?.payablesCount || 0) >
      0
  ).length;

  const q = (UI.adminSearch || '').trim().toLowerCase();
  const filteredUsers = allUsers.filter((u) => {
    const hasNotice = Boolean(u.mustChangePassword || u.provisionalPasswordNote || u.adminPasswordNotice);
    if (UI.adminRoleFilter === 'admin' && u.role !== 'admin') return false;
    if (UI.adminRoleFilter === 'user' && u.role !== 'user') return false;
    if (UI.adminRoleFilter === 'notice' && !hasNotice) return false;
    if (q) {
      const hay = `${u.username} ${u.uid} ${u.internalEmail} ${u.role}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return `
    <div class="space-y-6">
      <!-- CABEÇALHO DO PAINEL ADMINISTRADOR -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-start gap-3.5">
            <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <i data-lucide="user-cog" class="w-5 h-5"></i>
            </div>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">Gestão Central de Contas • AgiControl</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">ADMIN: ${escapeHTML(UI.currentUsername)}</span>
              </div>
              <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">Painel Administrador — Usuários Cadastrados</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">
                Visualize perfis cadastrados no Firestore, altere permissões (<code>Usuário</code> ⇄ <code>Admin</code>), registre avisos/senhas provisórias e remova perfis e carteiras.
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onclick="AppActions.loadAdminUsersDirectory(true)"
              ${UI.adminUsersLoading ? 'disabled' : ''}
              class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-60"
            >
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5 ${UI.adminUsersLoading ? 'animate-spin' : ''}"></i>
              <span>${UI.adminUsersLoading ? 'Carregando...' : 'Atualizar Usuários'}</span>
            </button>
            <button
              type="button"
              onclick="AppActions.setTab('cloud')"
              class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <i data-lucide="shield-check" class="w-3.5 h-3.5"></i>
              <span>Nuvem e Segurança</span>
            </button>
          </div>
        </div>

        <!-- 4 KPIs DO DIRETÓRIO DE USUÁRIOS -->
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 text-xs tabular-nums">
          <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Contas no Firestore</span>
            <strong class="text-xl font-extrabold text-slate-900 dark:text-white mt-1 block">${totalUsers} conta(s)</strong>
            <span class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">${UI.adminLastLoadedAt ? `Atualizado: ${escapeHTML(UI.adminLastLoadedAt)}` : 'Sincronizado com Firestore'}</span>
          </div>

          <div class="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/70">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 block">Níveis de Permissão</span>
            <strong class="text-xl font-extrabold text-amber-900 dark:text-amber-200 mt-1 block">${adminsCount} Admin • ${regularCount} Usuário(s)</strong>
            <span class="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5 block">Controle de acesso por UID</span>
          </div>

          <div class="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/70">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">Carteiras com Dados</span>
            <strong class="text-xl font-extrabold text-emerald-900 dark:text-emerald-200 mt-1 block">${activePortfoliosCount} ativa(s)</strong>
            <span class="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-0.5 block">Com clientes ou bancos salvos</span>
          </div>

          <div class="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/70">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300 block">Avisos de Senha</span>
            <strong class="text-xl font-extrabold text-indigo-900 dark:text-indigo-200 mt-1 block">${pendingNoticesCount} pendente(s)</strong>
            <span class="text-[11px] text-indigo-800/80 dark:text-indigo-300/80 mt-0.5 block">Solicitações ativas p/ usuários</span>
          </div>
        </div>

        <!-- Nota Transparente sobre Firebase Authentication Web SDK -->
        <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex items-start gap-3 text-xs">
          <i data-lucide="key-round" class="w-4 h-4 text-amber-500 shrink-0 mt-0.5"></i>
          <div class="text-slate-600 dark:text-slate-300 leading-relaxed">
            <strong class="text-slate-900 dark:text-white">Como funciona a integração Firestore + Firebase Auth no navegador:</strong>
            Este painel gerencia os perfis (<code>users</code>) e métricas agregadas leves sem acessar os dados financeiros privados (<code>portfolios</code>) dos usuários. Por segurança nativa do SDK Web do Firebase (sem backend/Cloud Functions), senhas de terceiros não são sobrescritas diretamente no Auth pelo navegador — use o botão <strong>Aviso / Senha</strong> para registrar uma orientação/senha provisória que aparece para o usuário assim que ele entrar. Ao <strong>Excluir</strong> um usuário por aqui, os dados dele no Firestore são apagados na hora; caso deseje liberar o mesmo nome de usuário para novo cadastro, remova também o login correspondente na aba <em>Authentication → Users</em> do Console do Firebase (quando o próprio usuário exclui a própria conta em <em>Minha Conta</em>, o login já é liberado automaticamente).
          </div>
        </div>
      </div>

      ${UI.adminUsersError ? `
        <div class="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-start gap-2.5">
          <i data-lucide="alert-triangle" class="w-4 h-4 shrink-0 mt-0.5"></i>
          <span>${escapeHTML(UI.adminUsersError)}</span>
        </div>
      ` : ''}

      <!-- BARRA DE FILTROS E BUSCA DE USUÁRIOS -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1.5">
          ${[
            { id: 'all', label: `Todos (${totalUsers})` },
            { id: 'admin', label: `Admins (${adminsCount})` },
            { id: 'user', label: `Usuários (${regularCount})` },
            { id: 'notice', label: `Aviso Senha (${pendingNoticesCount})` }
          ].map((f) => `
            <button
              type="button"
              onclick="AppActions.setUI('adminRoleFilter', '${f.id}')"
              class="px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                UI.adminRoleFilter === f.id
                  ? 'bg-slate-900 text-white dark:bg-teal-600'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
              }"
            >${f.label}</button>
          `).join('')}
        </div>

        <div class="flex items-center gap-2">
          <input
            id="admin-search-input"
            type="text"
            value="${escapeHTML(UI.adminSearch)}"
            oninput="AppActions.setSearchUI('adminSearch', this.value)"
            placeholder="Buscar por nome de usuário ou UID..."
            class="w-full sm:w-72 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>
      </div>

      <!-- LISTA DE USUÁRIOS (TABELA DESKTOP + CARDS MOBILE) -->
      ${UI.adminUsersLoading && !UI.adminUsersLoaded ? `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center border border-slate-200 dark:border-slate-800 space-y-3">
          <div class="w-8 h-8 mx-auto rounded-full border-2 border-teal-600 border-t-transparent animate-spin"></div>
          <p class="text-xs font-extrabold text-slate-600 dark:text-slate-300">Consultando usuários e carteiras no Firestore...</p>
        </div>
      ` : filteredUsers.length === 0 ? `
        <div class="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800">
          <p class="text-sm font-bold text-slate-600 dark:text-slate-300">Nenhum usuário encontrado com os filtros selecionados.</p>
        </div>
      ` : `
        <!-- Tabela Desktop (lg+) -->
        <div class="hidden lg:block bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-extrabold uppercase text-slate-500">
                  <th class="py-3.5 px-4">Usuário & Identificação</th>
                  <th class="py-3.5 px-3">Permissão</th>
                  <th class="py-3.5 px-3">Resumo da Carteira</th>
                  <th class="py-3.5 px-3">Cadastro / Última Ativ.</th>
                  <th class="py-3.5 px-3">Status de Senha</th>
                  <th class="py-3.5 px-4 text-right">Gerenciar Conta</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                ${filteredUsers.map((u) => {
                  const isMe = u.uid === UI.currentUserUid;
                  const isUserAdm = u.role === 'admin';
                  const hasNotice = Boolean(u.mustChangePassword || u.provisionalPasswordNote || u.adminPasswordNotice);
                  const p = u.portfolio || {};
                  const isRowBusy = UI.adminActionBusyUid === u.uid;

                  return `
                    <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${isMe ? 'bg-teal-50/30 dark:bg-teal-950/15' : ''}">
                      <td class="py-3.5 px-4">
                        <div class="flex items-center gap-3">
                          <div class="w-9 h-9 rounded-xl bg-gradient-to-br ${isUserAdm ? 'from-amber-500 to-orange-600' : 'from-teal-600 to-emerald-600'} text-white flex items-center justify-center font-extrabold text-xs shrink-0">
                            ${escapeHTML(getInitials(u.username))}
                          </div>
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5 flex-wrap">
                              <strong class="text-sm font-extrabold text-slate-900 dark:text-white">${escapeHTML(u.username)}</strong>
                              ${isMe ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 border border-teal-300 dark:border-teal-800">Você</span>` : ''}
                              ${!u.hasUserDoc ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">Sem Perfil</span>` : ''}
                            </div>
                            <div class="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                              <code class="truncate max-w-[170px]" title="${escapeHTML(u.uid)}">UID: ${escapeHTML(u.uid)}</code>
                              <button type="button" onclick="AppActions.copyTextQuick('${escapeHTML(u.uid)}', 'UID copiado!')" title="Copiar UID completo" class="text-teal-600 dark:text-teal-400 hover:underline cursor-pointer">
                                <i data-lucide="copy" class="w-3 h-3"></i>
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td class="py-3.5 px-3">
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase ${
                          isUserAdm
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        }">
                          <i data-lucide="${isUserAdm ? 'shield-check' : 'users'}" class="w-3 h-3"></i>
                          ${isUserAdm ? 'Admin' : 'Usuário'}
                        </span>
                      </td>

                      <td class="py-3.5 px-3">
                        <div class="font-bold text-slate-800 dark:text-slate-200">
                          ${p.peopleCount || 0} cliente(s) • ${p.loansCount || 0} emprést.
                        </div>
                        <div class="text-[11px] text-slate-500 mt-0.5">
                          ${p.creditorsCount || 0} banco(s) • ${p.payablesCount || 0} dívida(s)
                        </div>
                      </td>

                      <td class="py-3.5 px-3">
                        <div class="text-slate-700 dark:text-slate-200 font-semibold">
                          ${u.createdAt ? `Criado: ${escapeHTML(formatDateTimeBR(u.createdAt))}` : 'Data não reg.'}
                        </div>
                        <div class="text-[11px] text-slate-400 mt-0.5 truncate max-w-[180px]" title="${escapeHTML(p.lastAction || '')}">
                          ${u.updatedAt ? `Ativ.: ${escapeHTML(formatDateTimeBR(u.updatedAt))}` : '—'}
                        </div>
                      </td>

                      <td class="py-3.5 px-3">
                        ${hasNotice ? `
                          <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-extrabold text-[11px]">
                            <i data-lucide="bell-ring" class="w-3 h-3"></i>
                            Aviso Ativo
                          </span>
                          ${u.provisionalPasswordNote ? `<span class="block text-[10px] text-slate-500 mt-0.5">Ref: <code>${escapeHTML(u.provisionalPasswordNote)}</code></span>` : ''}
                        ` : `
                          <span class="text-slate-400 font-medium">Normal</span>
                        `}
                      </td>

                      <td class="py-3.5 px-4 text-right">
                        <div class="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onclick="AppActions.openAdminPasswordNoticeModal('${escapeHTML(u.uid)}')"
                            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 text-[11px] font-extrabold cursor-pointer"
                            title="Registrar aviso de troca de senha ou senha provisória"
                          >
                            <i data-lucide="key-round" class="w-3.5 h-3.5"></i>
                            <span>Aviso / Senha</span>
                          </button>

                          ${!isMe ? `
                            <button
                              type="button"
                              ${isRowBusy ? 'disabled' : ''}
                              onclick="AppActions.confirmToggleAdminUserRole('${escapeHTML(u.uid)}')"
                              class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                              title="${isUserAdm ? 'Rebaixar para Usuário Comum' : 'Promover para Administrador'}"
                            >
                              <i data-lucide="shield-check" class="w-3.5 h-3.5 ${isUserAdm ? 'text-slate-400' : 'text-amber-500'}"></i>
                              <span>${isUserAdm ? 'Tornar User' : 'Tornar Admin'}</span>
                            </button>

                            <button
                              type="button"
                              onclick="AppActions.openAdminDeleteUserModal('${escapeHTML(u.uid)}')"
                              class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800/70 text-[11px] font-extrabold cursor-pointer"
                              title="Excluir perfil e carteira deste usuário no Firestore"
                            >
                              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                              <span>Excluir</span>
                            </button>
                          ` : `
                            <button
                              type="button"
                              onclick="AppActions.openAccountModal()"
                              class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[11px] font-extrabold cursor-pointer"
                            >
                              <i data-lucide="user-cog" class="w-3.5 h-3.5"></i>
                              <span>Minha Conta</span>
                            </button>
                          `}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Cards Mobile (< lg) -->
        <div class="lg:hidden grid grid-cols-1 md:grid-cols-2 gap-3.5">
          ${filteredUsers.map((u) => {
            const isMe = u.uid === UI.currentUserUid;
            const isUserAdm = u.role === 'admin';
            const hasNotice = Boolean(u.mustChangePassword || u.provisionalPasswordNote || u.adminPasswordNotice);
            const p = u.portfolio || {};

            return `
              <div class="bg-white dark:bg-slate-900 rounded-2xl p-4 border ${isMe ? 'border-teal-400 dark:border-teal-700' : 'border-slate-200/80 dark:border-slate-800'} shadow-sm space-y-3.5">
                <div class="flex items-start justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-10 h-10 rounded-xl bg-gradient-to-br ${isUserAdm ? 'from-amber-500 to-orange-600' : 'from-teal-600 to-emerald-600'} text-white flex items-center justify-center font-extrabold text-xs shrink-0">
                      ${escapeHTML(getInitials(u.username))}
                    </div>
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <h4 class="text-sm font-extrabold text-slate-900 dark:text-white truncate">${escapeHTML(u.username)}</h4>
                        ${isMe ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">Você</span>` : ''}
                      </div>
                      <div class="flex items-center gap-1 text-[11px] text-slate-400">
                        <code class="truncate max-w-[150px]">${escapeHTML(u.uid)}</code>
                        <button type="button" onclick="AppActions.copyTextQuick('${escapeHTML(u.uid)}', 'UID copiado!')" class="text-teal-600 dark:text-teal-400 cursor-pointer">
                          <i data-lucide="copy" class="w-3 h-3"></i>
                        </button>
                      </div>
                    </div>
                  </div>

                  <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase shrink-0 ${
                    isUserAdm
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }">${isUserAdm ? 'Admin' : 'Usuário'}</span>
                </div>

                <div class="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs tabular-nums">
                  <div>
                    <span class="text-[10px] text-slate-400 block">Carteira Clientes</span>
                    <strong class="text-slate-800 dark:text-slate-200">${p.peopleCount || 0} cli • ${p.loansCount || 0} emp</strong>
                  </div>
                  <div>
                    <span class="text-[10px] text-slate-400 block">Meus Bancos</span>
                    <strong class="text-slate-800 dark:text-slate-200">${p.creditorsCount || 0} bco • ${p.payablesCount || 0} dív</strong>
                  </div>
                </div>

                ${hasNotice ? `
                  <div class="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200">
                    <strong class="font-extrabold block">🔔 Aviso de Senha Ativo</strong>
                    ${u.provisionalPasswordNote ? `<span class="block mt-0.5">Senha/Ref: <code>${escapeHTML(u.provisionalPasswordNote)}</code></span>` : ''}
                  </div>
                ` : ''}

                <div class="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onclick="AppActions.openAdminPasswordNoticeModal('${escapeHTML(u.uid)}')"
                    class="flex-1 py-2 px-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <i data-lucide="key-round" class="w-3.5 h-3.5"></i> Aviso / Senha
                  </button>
                  ${!isMe ? `
                    <button
                      type="button"
                      onclick="AppActions.confirmToggleAdminUserRole('${escapeHTML(u.uid)}')"
                      class="py-2 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
                    >
                      ${isUserAdm ? 'Tornar User' : 'Tornar Admin'}
                    </button>
                    <button
                      type="button"
                      onclick="AppActions.openAdminDeleteUserModal('${escapeHTML(u.uid)}')"
                      class="py-2 px-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> Excluir
                    </button>
                  ` : `
                    <button
                      type="button"
                      onclick="AppActions.openAccountModal()"
                      class="py-2 px-3 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-xs font-extrabold cursor-pointer"
                    >
                      Minha Conta
                    </button>
                  `}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    </div>
  `;
}

// ============================================================================
// ABA 8: NUVEM E SEGURANÇA (EXCLUSIVA DO ADMINISTRADOR)
// ============================================================================
export function renderCloudSecurityTab() {
  if (!isCurrentUserAdmin()) {
    return `
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800">
        <p class="text-sm font-extrabold text-rose-600">Acesso restrito ao Administrador.</p>
      </div>
    `;
  }

  const isCloudSynced = UI.syncStatus === 'synced';
  const syncLabel = isCloudSynced
    ? `Firebase Firestore Ativo${UI.lastSyncedTime ? ` (${UI.lastSyncedTime})` : ''}`
    : (UI.syncMessage || 'Sincronizando...');

  return `
    <div class="space-y-6">
      <!-- PAINEL EXCLUSIVO ADMIN: INFRAESTRUTURA FIREBASE & SEGURANÇA -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-start gap-3.5">
            <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <i data-lucide="shield-check" class="w-5 h-5"></i>
            </div>
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">Painel Exclusivo do Administrador</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800">ADMIN: ${escapeHTML(UI.currentUsername)}</span>
              </div>
              <h3 class="text-lg font-extrabold text-slate-900 dark:text-white mt-0.5">Infraestrutura na Nuvem & Segurança do Sistema</h3>
              <p class="text-xs text-slate-500 dark:text-slate-400">Esta aba é invisível e inacessível para todos os usuários comuns cadastrados no sistema.</p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="AppActions.setTab('admin')" class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold shadow-xs cursor-pointer">
              <i data-lucide="users" class="w-3.5 h-3.5"></i> Painel Administrador
            </button>
            <button type="button" onclick="AppActions.openAccountModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold shadow-xs cursor-pointer">
              <i data-lucide="user-cog" class="w-3.5 h-3.5"></i> Minha Conta & Senha
            </button>
            <button type="button" onclick="AppActions.syncNow()" class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Sincronizar Firebase
            </button>
            <button type="button" onclick="AppActions.setTab('backup')" class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer">
              <i data-lucide="database-backup" class="w-3.5 h-3.5"></i> Ir para Aba Backup
            </button>
          </div>
        </div>

        <!-- Indicadores da Infraestrutura Firebase -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
          <div class="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">Banco de Dados na Nuvem</span>
            <strong class="text-sm font-extrabold text-emerald-950 dark:text-emerald-100 mt-1 block truncate">${escapeHTML(syncLabel)}</strong>
            <span class="text-[11px] text-emerald-700/90 dark:text-emerald-300/80 mt-0.5 block">Projeto: <code>${escapeHTML(FIREBASE_CONFIG.projectId)}</code></span>
          </div>

          <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Isolamento Multi-Usuários</span>
            <strong class="text-sm font-extrabold text-slate-900 dark:text-white mt-1 block">Security Rules por UID</strong>
            <span class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">Validação de Admin via <code>system_secrets/admin_key</code></span>
          </div>

          <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Identificação da Conta Admin</span>
            <strong class="text-sm font-extrabold text-teal-700 dark:text-teal-300 mt-1 block">${escapeHTML(UI.currentUsername)} (Admin)</strong>
            <span class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block truncate">UID: <code>${escapeHTML(UI.currentUserUid)}</code></span>
          </div>
        </div>
      </div>

      <!-- ARQUITETURA MODULAR ES MODULES • GITHUB PAGES -->
      <div class="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div class="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div class="space-y-1.5">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Arquitetura Modular v${APP_VERSION} • ES Modules (Zero Build)</span>
            <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Hospedagem Estática Direta no GitHub Pages</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              O AgiControl opera em arquitetura modular nativa (<code>index.html</code>, <code>css/styles.css</code> e <code>js/*.js</code>) conectada ao projeto <code>${escapeHTML(FIREBASE_CONFIG.projectId)}</code>, sem dados pessoais no código-fonte. Para publicar atualizações, basta enviar os arquivos ao seu repositório GitHub com o domínio autorizado em <em>Firebase Authentication → Settings → Domínios autorizados</em>.
            </p>
          </div>
          <span class="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
            <i data-lucide="layers" class="w-3.5 h-3.5"></i>
            12 Módulos ES Ativos
          </span>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// MODAIS INTERATIVOS (SEM USO DE alert() OU confirm())
// ============================================================================
export function renderModals() {
  let html = '';

  // 0. Gaveta / Menu Mobile (Exclusivo Mobile < lg — Agrupa Perfil, Ações Secundárias, Sync, Tema e Logout)
  if (UI.mobileMenuOpen) {
    const isAdm = isCurrentUserAdmin();
    const isPay = isPayablesMode();
    const isSynced = UI.syncStatus === 'synced';
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 lg:hidden flex justify-end bg-slate-950/60 backdrop-blur-xs" onclick="if(event.target===this) AppActions.toggleMobileMenu(false)">
        <div class="w-80 max-w-[86vw] h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col justify-between overflow-y-auto">
          <div class="p-5 space-y-5">
            <!-- Topo do Menu Mobile -->
            <div class="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div class="flex items-center gap-2.5">
                ${renderAgiControlLogoSVG('w-9 h-9')}
                <div>
                  <h3 class="text-base font-extrabold text-slate-900 dark:text-white leading-tight">AgiControl</h3>
                  <p class="text-[11px] font-bold ${isPay ? 'text-indigo-600 dark:text-indigo-400' : 'text-teal-600 dark:text-teal-400'}">
                    ${isPay ? 'Visão: Meus Bancos' : 'Visão: Clientes'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onclick="AppActions.toggleMobileMenu(false)"
                class="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >✕</button>
            </div>

            <!-- Cartão de Perfil Completo -->
            <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 space-y-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white flex items-center justify-center font-extrabold text-sm shrink-0">
                  ${escapeHTML(getInitials(UI.currentUsername))}
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <strong class="text-sm font-extrabold text-slate-900 dark:text-white break-all">${escapeHTML(UI.currentUsername)}</strong>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      isAdm
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                    }">${isAdm ? 'Admin' : 'Usuário'}</span>
                  </div>
                  <span class="text-[11px] text-slate-500 dark:text-slate-400 block">Sessão ativa na nuvem</span>
                </div>
              </div>
              <button
                type="button"
                onclick="AppActions.toggleMobileMenu(false); AppActions.openAccountModal();"
                class="w-full py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <i data-lucide="user-cog" class="w-3.5 h-3.5 text-teal-600"></i>
                Minha Conta & Senha
              </button>
            </div>

            <!-- Seletor Principal de Módulo no Menu Mobile -->
            <div class="space-y-2">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block">Ambiente do Sistema</span>
              <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onclick="AppActions.setAppModule('loans')"
                  class="py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                    !isFinanceModule() ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs' : 'text-slate-500'
                  }"
                >
                  <i data-lucide="briefcase" class="w-3.5 h-3.5"></i> Empréstimos
                </button>
                <button
                  type="button"
                  onclick="AppActions.setAppModule('finance')"
                  class="py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                    isFinanceModule() ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-500'
                  }"
                >
                  <i data-lucide="wallet" class="w-3.5 h-3.5"></i> Financeiro
                </button>
              </div>
            </div>

            ${isFinanceModule() ? `
              <div class="space-y-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block">Ações Financeiras</span>
                <div class="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onclick="AppActions.toggleMobileMenu(false); AppActions.openFinAccountModal();"
                    class="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i data-lucide="landmark" class="w-3.5 h-3.5"></i>
                    <span>+ Conta</span>
                  </button>
                  <button
                    type="button"
                    onclick="AppActions.toggleMobileMenu(false); AppActions.openFinTxModal(null, 'expense');"
                    class="p-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                    <span>+ Lançar</span>
                  </button>
                </div>
              </div>
            ` : `
              <!-- Cadastros Rápidos Empréstimos -->
              <div class="space-y-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block">Cadastros Rápidos</span>
                <div class="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onclick="AppActions.openCreatePersonModal()"
                    class="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i data-lucide="${isPay ? 'landmark' : 'user-plus'}" class="w-3.5 h-3.5"></i>
                    <span>${isPay ? '+ Banco' : '+ Pessoa'}</span>
                  </button>
                  <button
                    type="button"
                    onclick="AppActions.openCreateLoanModal()"
                    class="p-2.5 rounded-xl ${isPay ? 'bg-indigo-600 text-white' : 'bg-teal-600 text-white'} text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <i data-lucide="plus" class="w-3.5 h-3.5"></i>
                    <span>${isPay ? '+ Dívida' : '+ Contrato'}</span>
                  </button>
                </div>
              </div>

              <!-- Alternar Carteira pelo Menu -->
              <div class="space-y-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block">Modo de Visão</span>
                <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onclick="AppActions.setPortfolioMode('receivables'); AppActions.toggleMobileMenu(false);"
                    class="py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                      !isPay ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs' : 'text-slate-500'
                    }"
                  >
                    <i data-lucide="users" class="w-3.5 h-3.5"></i> Clientes
                  </button>
                  <button
                    type="button"
                    onclick="AppActions.setPortfolioMode('payables'); AppActions.toggleMobileMenu(false);"
                    class="py-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                      isPay ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs' : 'text-slate-500'
                    }"
                  >
                    <i data-lucide="landmark" class="w-3.5 h-3.5"></i> Bancos
                  </button>
                </div>
              </div>
            ` }

            <!-- Status da Nuvem Firebase -->
            <div class="p-3.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/70 space-y-2">
              <div class="flex items-center justify-between text-xs">
                <span class="font-extrabold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full ${isSynced ? 'bg-emerald-500' : 'bg-amber-500'}"></span>
                  ${isSynced ? 'Firebase Sincronizado' : escapeHTML(UI.syncMessage || 'Conectando...')}
                </span>
              </div>
              ${UI.lastSyncedTime ? `<p class="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">Última sincronização: ${escapeHTML(UI.lastSyncedTime)}</p>` : ''}
              <button
                type="button"
                onclick="AppActions.syncNow(); AppActions.toggleMobileMenu(false);"
                class="w-full py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Sincronizar Agora
              </button>
            </div>

            <!-- Aparência -->
            <button
              type="button"
              onclick="AppActions.toggleDarkMode()"
              class="w-full py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-between cursor-pointer"
            >
              <span class="inline-flex items-center gap-2">
                <i data-lucide="${UI.darkMode ? 'sun' : 'moon'}" class="w-4 h-4"></i>
                <span>Tema: ${UI.darkMode ? 'Escuro' : 'Claro'}</span>
              </span>
              <span class="text-[11px] text-teal-600 dark:text-teal-400 font-extrabold">Alternar</span>
            </button>
          </div>

          <!-- Rodapé do Menu Mobile -->
          <div class="p-5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <div class="text-center text-[11px] font-bold text-slate-400">
              <span>© 2026 AgiControl • v${APP_VERSION}</span>
            </div>
            <button
              type="button"
              onclick="AppActions.logoutAccount()"
              class="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <i data-lucide="log-out" class="w-4 h-4"></i>
              Sair da Conta
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // 1. Modal Nova / Editar Pessoa (Cliente) ou Banco / Credor
  if (UI.personModal) {
    const p = UI.personModal.data;
    const isPay = UI.personModal.flowType === 'payable';
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold">
                ${UI.personModal.mode === 'create'
                  ? (isPay ? 'Cadastrar Novo Banco / Credor' : 'Cadastrar Nova Pessoa / Cliente')
                  : (isPay ? 'Editar Banco / Credor' : 'Editar Dados do Cliente')}
              </h3>
              <p class="text-xs text-slate-500">
                ${isPay
                  ? 'Adicione a instituição para controlar empréstimos tomados, parcelas e amortização'
                  : 'Adicione à sua carteira para vincular empréstimos e gerar extratos'}
              </p>
            </div>
            <button type="button" onclick="AppActions.closePersonModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>
          <form onsubmit="AppActions.submitPersonModal(event)" class="p-6 space-y-4">
            <div>
              <label class="block text-xs font-bold mb-1">${isPay ? 'Nome do Banco / Instituição *' : 'Nome Completo / Apelido *'}</label>
              <input id="pm-name" type="text" required value="${escapeHTML(p.name)}" placeholder="${isPay ? 'Ex: Nubank, Itaú, Caixa...' : 'Ex: João Silva'}" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">${isPay ? 'Agência / Conta / Contato (Opc.)' : 'WhatsApp (Opcional)'}</label>
                <input id="pm-phone" type="text" value="${escapeHTML(p.phone || '')}" placeholder="${isPay ? 'Ex: Débito Automático C/C' : '(19) 99999-9999'}" class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">${isPay ? 'Nº Contrato / CNPJ (Opcional)' : 'CPF / Documento (Opcional)'}</label>
                <input id="pm-doc" type="text" value="${escapeHTML(p.document || '')}" placeholder="${isPay ? 'Ex: Contrato #4821' : '000.000.000-00'}" class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold mb-1">Cor de Identificação</label>
              <select id="pm-color" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                ${Object.entries(COLOR_THEMES).map(([k, v]) => `<option value="${k}" ${p.color === k ? 'selected' : ''}>${v.name}</option>`).join('')}
              </select>
            </div>

            <div>
              <label class="block text-xs font-bold mb-1">Observações (Opcional)</label>
              <input id="pm-notes" type="text" value="${escapeHTML(p.notes || '')}" placeholder="${isPay ? 'Ex: Melhor data p/ amortizar, IOF incluso...' : 'Ex: Chave Pix, dia preferencial de pagamento...'}" class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closePersonModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">Cancelar</button>
              <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-extrabold ${isPay ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-teal-600 hover:bg-teal-500'} text-white shadow-sm cursor-pointer">
                ${UI.personModal.mode === 'create'
                  ? (isPay ? 'Salvar Banco' : 'Salvar Cliente')
                  : (isPay ? 'Atualizar Banco' : 'Atualizar Cliente')}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 2. Modal Novo/Editar Empréstimo (A Receber de Cliente OU Tomado de Banco — Tabela Price Bidirecional)
  if (UI.loanModal) {
    const d = UI.loanModal.data;
    const isPay = UI.loanModal.flowType === 'payable';
    const entityList = isPay ? (session.appState.creditors || []) : (session.appState.people || []);
    const showNewPersonFields = d.personId === '__new__' || entityList.length === 0;
    const pvNum = Math.max(0, Number(d.principal) || 0);
    const pmtNum = Math.max(0, Number(d.installmentValue) || 0);
    const nNum = Math.max(0, Math.round(Number(d.installmentsCount) || 0));
    const rateNum = d.interestRate !== undefined && d.interestRate !== ''
      ? Number(d.interestRate)
      : round2(calculateImplicitRate(pvNum, pmtNum, nNum || 1));

    const initTotal = pmtNum * nNum;
    const initInterest = pvNum > 0 ? initTotal - pvNum : 0;
    const initEffRate = (pvNum > 0 && pmtNum > 0 && nNum >= 1) ? calculateImplicitRate(pvNum, pmtNum, nNum) : rateNum;
    const initRoi = pvNum > 0 ? (initInterest / pvNum) * 100 : 0;

    const renderAutoPill = (fieldKey) => {
      const isLocked = UI.loanModal.lockedField === fieldKey;
      const isAuto = UI.loanModal.autoCalculatedField === fieldKey;
      const cls = isLocked
        ? 'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-700 cursor-pointer'
        : isAuto
        ? 'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300 border border-teal-300 dark:border-teal-700 cursor-pointer'
        : 'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer';
      const txt = isLocked ? '⚡ Fixo Auto' : isAuto ? '✨ Auto' : 'Auto';
      return `<button type="button" id="lm-auto-badge-${fieldKey}" onclick="AppActions.toggleLoanFieldTarget('${fieldKey}')" title="Clique se quiser fixar este campo para ser calculado automaticamente" class="${cls}">${txt}</button>`;
    };

    const wrapRing = (fieldKey) => {
      if (UI.loanModal.lockedField === fieldKey) return 'ring-2 ring-indigo-500/50';
      if (UI.loanModal.autoCalculatedField === fieldKey) return 'ring-2 ring-teal-500/40';
      return '';
    };

    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span class="text-[10px] font-extrabold uppercase tracking-wider ${isPay ? 'text-indigo-600 dark:text-indigo-400' : 'text-teal-600 dark:text-teal-400'} block">
                ${isPay ? 'Meus Bancos • Empréstimo Tomado (A Pagar)' : 'Carteira de Clientes • Empréstimo Concedido (A Receber)'}
              </span>
              <h3 class="text-base font-extrabold">
                ${UI.loanModal.mode === 'create'
                  ? (isPay ? 'Registrar Novo Empréstimo Bancário / Dívida' : 'Novo Contrato de Empréstimo')
                  : 'Editar Contrato'}
              </h3>
            </div>
            <button type="button" onclick="AppActions.closeLoanModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>
          <form onsubmit="AppActions.submitLoanModal(event)" class="p-6 space-y-4">
            <div>
              <label class="block text-xs font-bold mb-1">${isPay ? 'Banco / Instituição Credora *' : 'Pessoa / Cliente *'}</label>
              <select id="lm-person" onchange="AppActions.onLoanModalPersonSelectChange(this.value)" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                ${entityList.map((p) => `<option value="${p.id}" ${d.personId === p.id ? 'selected' : ''}>${escapeHTML(p.name)}</option>`).join('')}
                <option value="__new__" ${showNewPersonFields ? 'selected' : ''}>${isPay ? '+ Cadastrar novo banco agora...' : '+ Cadastrar nova pessoa agora...'}</option>
              </select>
            </div>

            <div id="lm-new-person-fields" class="${showNewPersonFields ? '' : 'hidden'} p-3.5 rounded-xl ${isPay ? 'bg-indigo-50/60 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800' : 'bg-teal-50/60 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800'} border grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">${isPay ? 'Nome do Banco / Credor *' : 'Nome da Nova Pessoa *'}</label>
                <input id="lm-new-person-name" type="text" value="${escapeHTML(d.newPersonName || '')}" placeholder="${isPay ? 'Ex: Itaú, Nubank, Caixa...' : 'Ex: Ana Paula'}" class="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">${isPay ? 'Conta / Modalidade (Opcional)' : 'WhatsApp (Opcional)'}</label>
                <input id="lm-new-person-phone" type="text" value="${escapeHTML(d.newPersonPhone || '')}" placeholder="${isPay ? 'Ex: Débito Automático' : '(19) 99999-9999'}" class="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="sm:col-span-2">
                <label class="block text-xs font-bold mb-1">Título do Contrato *</label>
                <input id="lm-name" type="text" required value="${escapeHTML(d.name)}" placeholder="${isPay ? 'Ex: Crédito Pessoal / Consignado' : 'Ex: Empréstimo 5k'}" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Cor</label>
                <select id="lm-color" class="w-full px-3 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  ${Object.entries(COLOR_THEMES).map(([k, v]) => `<option value="${k}" ${d.color === k ? 'selected' : ''}>${v.name}</option>`).join('')}
                </select>
              </div>
            </div>

            <!-- GRADE BIDIRECIONAL INTELIGENTE (4 CAMPOS INTERCONECTADOS) -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-extrabold uppercase tracking-wider ${isPay ? 'text-indigo-700 dark:text-indigo-400' : 'text-teal-700 dark:text-teal-400'}">
                  Valores Interconectados (Preencha quaisquer 3 campos)
                </span>
                <span class="text-[11px] text-slate-400 hidden sm:inline">Tabela Price em tempo real</span>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div id="lm-wrap-pv" class="rounded-xl p-0.5 transition-all ${wrapRing('pv')}">
                  <div class="flex items-center justify-between mb-1 px-0.5">
                    <label for="lm-principal" class="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">${isPay ? 'Valor Tomado (R$)' : 'Valor Emprestado (R$)'}</label>
                    ${renderAutoPill('pv')}
                  </div>
                  <input
                    id="lm-principal"
                    type="number"
                    min="0"
                    step="0.01"
                    value="${d.principal}"
                    oninput="AppActions.onLoanFinancialInput('pv')"
                    placeholder="Ex: 10000"
                    class="w-full px-3 py-2.5 rounded-xl text-sm font-extrabold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div id="lm-wrap-pmt" class="rounded-xl p-0.5 transition-all ${wrapRing('pmt')}">
                  <div class="flex items-center justify-between mb-1 px-0.5">
                    <label for="lm-pmt" class="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">Valor da Parcela (R$) *</label>
                    ${renderAutoPill('pmt')}
                  </div>
                  <input
                    id="lm-pmt"
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value="${d.installmentValue}"
                    oninput="AppActions.onLoanFinancialInput('pmt')"
                    placeholder="Ex: 580"
                    class="w-full px-3 py-2.5 rounded-xl text-sm font-extrabold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div id="lm-wrap-n" class="rounded-xl p-0.5 transition-all ${wrapRing('n')}">
                  <div class="flex items-center justify-between mb-1 px-0.5">
                    <label for="lm-count" class="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">Qtd. Parcelas *</label>
                    ${renderAutoPill('n')}
                  </div>
                  <input
                    id="lm-count"
                    type="number"
                    required
                    min="1"
                    max="240"
                    step="1"
                    value="${d.installmentsCount}"
                    oninput="AppActions.onLoanFinancialInput('n')"
                    placeholder="Ex: 24"
                    class="w-full px-3 py-2.5 rounded-xl text-sm font-extrabold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div id="lm-wrap-rate" class="rounded-xl p-0.5 transition-all ${wrapRing('rate')}">
                  <div class="flex items-center justify-between mb-1 px-0.5">
                    <label for="lm-rate" class="text-[11px] font-bold text-teal-700 dark:text-teal-300 truncate">Taxa (% a.m.)</label>
                    ${renderAutoPill('rate')}
                  </div>
                  <input
                    id="lm-rate"
                    type="number"
                    min="0"
                    max="200"
                    step="0.01"
                    value="${rateNum}"
                    oninput="AppActions.onLoanFinancialInput('rate')"
                    placeholder="Ex: 2.15"
                    class="w-full px-3 py-2.5 rounded-xl text-sm font-extrabold tabular-nums bg-teal-50/50 dark:bg-teal-950/30 border border-teal-300 dark:border-teal-800 text-teal-900 dark:text-teal-200 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                  <div>
                    <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total do Contrato</span>
                    <span id="lm-sum-total" class="text-sm font-extrabold text-slate-900 dark:text-white">${formatBRL(initTotal)}</span>
                  </div>
                  <div>
                    <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">${isPay ? 'Custo de Juros' : 'Juros Totais'}</span>
                    <span id="lm-sum-interest" class="text-sm font-extrabold ${initInterest < 0 ? 'text-rose-600 dark:text-rose-400' : isPay ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${(initInterest >= 0 ? '+' : '') + formatBRL(initInterest)}</span>
                  </div>
                  <div>
                    <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Taxa Efetiva (CET)</span>
                    <span id="lm-sum-rate" class="text-sm font-extrabold text-teal-700 dark:text-teal-300">${formatPct(initEffRate, 2)} a.m.</span>
                  </div>
                  <div>
                    <span class="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">${isPay ? 'Acréscimo Total' : 'Retorno Bruto'}</span>
                    <span id="lm-sum-roi" class="text-sm font-extrabold text-indigo-600 dark:text-indigo-400">${formatPct(initRoi, 1)}</span>
                  </div>
                </div>
                <p id="lm-sum-warning" class="${pvNum > 0 && initTotal > 0 && initTotal < pvNum ? '' : 'hidden'} text-[11px] font-bold text-rose-600 dark:text-rose-400 pt-1 border-t border-slate-200 dark:border-slate-700">
                  ⚠️ Atenção: a soma das parcelas está menor que o Principal.
                </p>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Data do 1º Vencimento *</label>
                <input id="lm-startdate" type="date" required value="${escapeHTML(d.startDate)}" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Observações (Opcional)</label>
                <input id="lm-notes" type="text" value="${escapeHTML(d.notes)}" placeholder="${isPay ? 'Ex: Débito automático dia 10' : 'Acordo / taxa'}" class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeLoanModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">Cancelar</button>
              <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-extrabold ${isPay ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-teal-600 hover:bg-teal-500'} text-white shadow-sm cursor-pointer">
                ${UI.loanModal.mode === 'create'
                  ? (isPay ? 'Salvar Dívida / Contrato' : 'Criar Empréstimo')
                  : 'Salvar Alterações'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 3. Modal de Baixa / Pagamento (COM CAMPO EDITÁVEL "VALOR EFETIVAMENTE PAGO" P/ DESCONTOS DE ANTECIPAÇÃO)
  if (UI.paymentModal) {
    const pm = UI.paymentModal;
    const isPay = pm.flowType === 'payable';
    const schedVal = Number(pm.scheduledTotal ?? pm.total) || 0;
    const curVal = Number(pm.customAmount ?? pm.total) || 0;
    const initDiff = round2(schedVal - curVal);

    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold">${escapeHTML(pm.title)}</h3>
              <p class="text-xs text-slate-500">${escapeHTML(pm.subtitle)}</p>
            </div>
            <button type="button" onclick="AppActions.closePaymentModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>
          <form onsubmit="AppActions.submitPaymentModal(event)" class="p-6 space-y-4">
            <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700">
              <div class="flex items-baseline justify-between mb-2">
                <span class="text-xs font-semibold text-slate-500">${isPay ? 'Total a Pagar' : 'Valor a Confirmar'}</span>
                <span id="pay-modal-hero-total" class="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">${formatBRL(curVal)}</span>
              </div>
              <div class="flex flex-wrap gap-1.5">
                ${pm.items.map((it) => `<span class="text-[11px] px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold tabular-nums">${escapeHTML(it.label)}: ${formatBRL(it.scheduledAmount || it.amount)}</span>`).join('')}
              </div>
            </div>

            <!-- Campo editável de Valor Efetivamente Pago / Recebido (suporte direto a desconto de antecipação ou multa) -->
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label for="pay-effective-amount" class="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  ${isPay ? 'Valor Efetivamente Pago (R$)' : 'Valor Efetivamente Recebido (R$)'}
                </label>
                <span class="text-[11px] text-slate-400 tabular-nums">Original: ${formatBRL(schedVal)}</span>
              </div>
              <input
                id="pay-effective-amount"
                type="number"
                required
                min="0.01"
                step="0.01"
                value="${curVal}"
                oninput="AppActions.onPaymentAmountInput(this.value)"
                class="w-full px-3.5 py-2.5 rounded-xl text-sm font-extrabold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <p class="text-[11px] text-slate-400 mt-1">
                ${isPay ? 'Se adiantou a parcela com desconto do banco, informe acima o valor real pago.' : 'Altere acima caso tenha concedido desconto ou cobrado juros.'}
              </p>
              <p id="pay-discount-feedback" class="text-[11px] font-extrabold mt-1 ${initDiff > 0.009 ? 'text-emerald-600 dark:text-emerald-400' : initDiff < -0.009 ? 'text-amber-600 dark:text-amber-400' : 'hidden'}">
                ${initDiff > 0.009
                  ? `✨ Desconto / Economia de juros aplicada: -${formatBRL(initDiff)} (original: ${formatBRL(schedVal)})`
                  : initDiff < -0.009
                  ? `Acréscimo / Multa registrada: +${formatBRL(Math.abs(initDiff))} (original: ${formatBRL(schedVal)})`
                  : ''}
              </p>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="text-xs font-bold">${isPay ? 'Data do Pagamento' : 'Data do Recebimento'}</label>
                <div class="flex items-center gap-1.5">
                  <button type="button" onclick="AppActions.setPaymentDatePreset('${UI.todayISO}')" class="text-[11px] font-bold px-2 py-0.5 rounded bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300 cursor-pointer">Hoje</button>
                  <button type="button" onclick="AppActions.setPaymentDatePreset('${pm.dueDate}')" class="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer">Data Venc.</button>
                </div>
              </div>
              <input id="pay-date-input" type="date" required value="${escapeHTML(pm.receivedDate)}" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div>
              <label class="block text-xs font-bold mb-1.5">Observação (Opcional)</label>
              <input id="pay-note-input" type="text" value="${escapeHTML(pm.note)}" placeholder="${isPay ? 'Ex: Antecipada c/ desconto no app do banco' : 'Ex: Comprovante Pix recebido'}" class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div class="flex items-center justify-between gap-2 pt-2">
              ${pm.isPaid ? `
                <button type="button" onclick="AppActions.undoPaymentModal()" class="px-3.5 py-2.5 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer">
                  Estornar
                </button>
              ` : `<div></div>`}
              <div class="flex items-center gap-2">
                <button type="button" onclick="AppActions.closePaymentModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">Cancelar</button>
                <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm cursor-pointer">Confirmar e Salvar</button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 4. Modal Ajuste Individual de Parcela
  if (UI.editInstModal) {
    const ei = UI.editInstModal;
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-sm font-extrabold">Ajustar Parcela ${ei.label}</h3>
              <p class="text-xs text-slate-500">${escapeHTML(ei.personName)} • ${escapeHTML(ei.loanName)}</p>
            </div>
            <button type="button" onclick="AppActions.closeEditInstallmentModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>
          <form onsubmit="AppActions.submitEditInstallmentModal(event)" class="p-6 space-y-3.5">
            <div>
              <label class="block text-xs font-bold mb-1">Vencimento</label>
              <input id="ei-duedate" type="date" required value="${escapeHTML(ei.dueDate)}" class="w-full px-3.5 py-2 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
            <div>
              <label class="block text-xs font-bold mb-1">Valor da Parcela (R$)</label>
              <input id="ei-amount" type="number" required min="0" step="0.01" value="${ei.amount}" class="w-full px-3.5 py-2 rounded-xl text-sm font-bold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
            <div>
              <label class="block text-xs font-bold mb-1">Observação</label>
              <input id="ei-note" type="text" value="${escapeHTML(ei.note)}" class="w-full px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeEditInstallmentModal()" class="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 cursor-pointer">Cancelar</button>
              <button type="submit" class="px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 text-white cursor-pointer">Salvar Parcela</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5. Modal Minha Conta (Trocar Senha, Atalho Backup & Promoção Admin via Chave Secreta)
  if (UI.accountModalOpen) {
    const isAdm = isCurrentUserAdmin();
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white flex items-center justify-center font-extrabold text-sm shadow-xs">
                ${escapeHTML(getInitials(UI.currentUsername))}
              </div>
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-base font-extrabold text-slate-900 dark:text-white">${escapeHTML(UI.currentUsername)}</h3>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    isAdm
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }">${isAdm ? 'Admin' : 'Usuário'}</span>
                </div>
                <p class="text-[11px] text-slate-500">AgiControl • Conta sincronizada na nuvem</p>
              </div>
            </div>
            <button type="button" onclick="AppActions.closeAccountModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>

          <div class="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
            ${UI.accountMsg ? `
              <div class="p-3.5 rounded-xl text-xs font-bold border ${
                UI.accountMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-200'
              }">
                ${escapeHTML(UI.accountMsg.text)}
              </div>
            ` : ''}

            <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 block">Backups & Restauração</span>
                <span class="text-[11px] text-slate-500">Exporte, importe ou zere sua carteira</span>
              </div>
              <button type="button" onclick="AppActions.closeAccountModal(); AppActions.setTab('backup');" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-extrabold text-teal-700 dark:text-teal-300 cursor-pointer shrink-0">
                Abrir Aba Backup →
              </button>
            </div>

            <div class="p-3.5 rounded-xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-800/70 flex items-center justify-between gap-2">
              <div>
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300 block">Tour dos Módulos</span>
                <span class="text-[11px] text-slate-500 dark:text-slate-400">Reveja a apresentação do sistema</span>
              </div>
              <button type="button" onclick="AppActions.openWelcomeTour(0)" class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-xs font-extrabold text-teal-700 dark:text-teal-300 cursor-pointer shrink-0">
                Ver Boas-Vindas →
              </button>
            </div>

            <div class="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">E-mail de Login & Recuperação de Senha</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  UI.hasRecoveryEmail
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                }">${UI.hasRecoveryEmail ? '✓ Ativo' : 'Não vinculado'}</span>
              </div>
              ${UI.hasRecoveryEmail ? `
                <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  E-mail ativo: <strong class="text-slate-900 dark:text-white">${escapeHTML(UI.currentUserEmail)}</strong>. Você pode entrar tanto com seu usuário (<strong>${escapeHTML(UI.currentUsername)}</strong>) quanto com este e-mail, além de recuperar senha em <em>"Esqueci minha senha"</em>.
                </p>
              ` : `
                <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Sua conta atual usa apenas login por nome de usuário. Vincule abaixo um <strong>e-mail real</strong> para habilitar a recuperação automática em <em>"Esqueci minha senha"</em>:
                </p>
              `}
              <details class="group">
                <summary class="text-[11px] font-extrabold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer list-none inline-flex items-center gap-1">
                  <span>${UI.hasRecoveryEmail ? 'Alterar e-mail de recuperação' : '+ Vincular e-mail de recuperação agora'}</span>
                  <span class="text-[10px] group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <form onsubmit="AppActions.submitLinkRecoveryEmail(event)" class="mt-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <input
                    id="acc-recovery-email-input"
                    type="email"
                    required
                    autocomplete="email"
                    placeholder="Seu e-mail real (ex: nome@gmail.com)"
                    class="w-full px-3 py-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    id="acc-recovery-pass-input"
                    type="password"
                    required
                    autocomplete="current-password"
                    placeholder="Confirme sua senha atual"
                    class="w-full px-3 py-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="submit"
                    ${UI.accountBusy ? 'disabled' : ''}
                    class="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    ${UI.accountBusy ? 'Enviando confirmação...' : 'Enviar Link de Confirmação p/ E-mail'}
                  </button>
                </form>
              </details>
            </div>

            <form onsubmit="AppActions.submitChangeAccountPassword(event)" class="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Alterar Minha Senha</span>
              <div>
                <input id="acc-current-pass" type="password" required autocomplete="current-password" placeholder="Senha atual" class="w-full px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div class="grid grid-cols-2 gap-2">
                <input id="acc-new-pass" type="password" required minlength="6" autocomplete="new-password" placeholder="Nova senha (mín. 6)" class="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
                <input id="acc-confirm-pass" type="password" required minlength="6" autocomplete="new-password" placeholder="Confirmar nova" class="w-full px-3 py-2 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <button type="submit" ${UI.accountBusy ? 'disabled' : ''} class="w-full py-2.5 rounded-xl text-xs font-extrabold bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white cursor-pointer disabled:opacity-50">
                Salvar Nova Senha
              </button>
            </form>

            ${!isAdm ? `
              <details class="group pt-2 border-t border-slate-100 dark:border-slate-800">
                <summary class="text-[11px] font-extrabold text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer list-none flex items-center justify-between">
                  <span class="inline-flex items-center gap-1.5">
                    <i data-lucide="key-round" class="w-3.5 h-3.5"></i>
                    Possui Chave de Administrador?
                  </span>
                  <span class="text-[10px] group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <form onsubmit="AppActions.submitPromoteToAdmin(event)" class="mt-3 p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60 space-y-2.5">
                  <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    Informe a <strong>Chave Secreta de Admin</strong> cadastrada no Firestore para liberar permissões de administrador nesta conta:
                  </p>
                  <input
                    id="admin-secret-key-input"
                    type="password"
                    required
                    placeholder="Digite a Chave Secreta de Admin"
                    class="w-full px-3 py-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700"
                  />
                  <button
                    type="submit"
                    ${UI.accountBusy ? 'disabled' : ''}
                    class="w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    ${UI.accountBusy ? 'Validando no Firebase...' : 'Validar Chave e Tornar Admin'}
                  </button>
                </form>
              </details>
            ` : `
              <div class="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span class="text-emerald-600 dark:text-emerald-400 font-extrabold inline-flex items-center gap-1.5">
                  <i data-lucide="shield-check" class="w-4 h-4"></i> Permissão Admin Ativa
                </span>
                <div class="flex items-center gap-3">
                  <button type="button" onclick="AppActions.closeAccountModal(); AppActions.setTab('admin');" class="text-amber-600 dark:text-amber-400 font-extrabold hover:underline cursor-pointer">
                    Painel Admin →
                  </button>
                  <button type="button" onclick="AppActions.closeAccountModal(); AppActions.setTab('cloud');" class="text-teal-600 dark:text-teal-400 font-extrabold hover:underline cursor-pointer">
                    Nuvem →
                  </button>
                </div>
              </div>
            `}

            <!-- Zona de Perigo: Exclusão Definitiva da Própria Conta -->
            <details class="group pt-2 border-t border-slate-100 dark:border-slate-800">
              <summary class="text-[11px] font-extrabold text-rose-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 cursor-pointer list-none flex items-center justify-between">
                <span class="inline-flex items-center gap-1.5">
                  <i data-lucide="user-x" class="w-3.5 h-3.5"></i>
                  Excluir Minha Conta Permanentemente
                </span>
                <span class="text-[10px] group-open:rotate-180 transition-transform">▼</span>
              </summary>
              <form onsubmit="AppActions.submitDeleteMyAccount(event)" class="mt-3 p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/90 dark:border-rose-800/70 space-y-3">
                <p class="text-[11px] text-rose-900 dark:text-rose-200 leading-relaxed">
                  <strong>Ação irreversível:</strong> Todos os dados da sua conta (<strong>${escapeHTML(UI.currentUsername)}</strong>) serão apagados definitivamente da nuvem e este nome de usuário ficará livre para novo cadastro. Exporte um backup antes caso queira guardar uma cópia.
                </p>
                <div>
                  <label for="acc-delete-confirm-pass" class="block text-[11px] font-extrabold text-rose-800 dark:text-rose-300 mb-1">
                    Confirme sua Senha Atual para Excluir *
                  </label>
                  <input
                    id="acc-delete-confirm-pass"
                    type="password"
                    required
                    autocomplete="current-password"
                    placeholder="Digite sua senha atual"
                    class="w-full px-3 py-2 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <button
                  type="submit"
                  ${UI.accountBusy ? 'disabled' : ''}
                  class="w-full py-2.5 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                >
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                  <span>${UI.accountBusy ? 'Excluindo conta...' : 'Confirmar e Excluir Minha Conta'}</span>
                </button>
              </form>
            </details>

            <!-- Transparência de Privacidade & Direitos de Dados (LGPD) -->
            <details class="group pt-2 border-t border-slate-100 dark:border-slate-800">
              <summary class="text-[11px] font-extrabold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer list-none flex items-center justify-between">
                <span class="inline-flex items-center gap-1.5">
                  <i data-lucide="shield" class="w-3.5 h-3.5 text-teal-600 dark:text-teal-400"></i>
                  Privacidade, Isolamento &amp; Direitos (LGPD)
                </span>
                <span class="text-[10px] group-open:rotate-180 transition-transform">▼</span>
              </summary>
              <div class="mt-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
                <p>• <strong>Isolamento por Conta:</strong> Sua carteira financeira e seus contratos são gravados exclusivamente sob o seu UID autenticado no Google Cloud Firestore, sem acesso por terceiros.</p>
                <p>• <strong>Dados de Terceiros:</strong> Você atua como controlador das informações de clientes/contatos que cadastrar em sua carteira, devendo utilizá-las apenas para fins legítimos de gestão e cobrança.</p>
                <p>• <strong>Portabilidade &amp; Eliminação:</strong> Você pode exportar 100% dos seus dados (JSON, CSV ou <code>.vault.json</code> criptografado com AES-256-GCM) na aba <em>Backup</em> ou eliminar definitivamente sua conta e todos os seus registros na opção acima.</p>
              </div>
            </details>

            <div class="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <button type="button" onclick="AppActions.logoutAccount()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer">
                  <i data-lucide="log-out" class="w-3.5 h-3.5"></i> Sair da Conta
                </button>
                <span class="text-[10px] font-bold text-slate-400">© 2026 AgiControl • v${APP_VERSION}</span>
              </div>
              <button type="button" onclick="AppActions.closeAccountModal()" class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                Fechar
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // 5B. Modal de Senha para Descriptografar / Criptografar Arquivo .vault.json
  if (UI.vaultPasswordModal) {
    const vm = UI.vaultPasswordModal;
    const isDecrypt = vm.mode === 'decrypt_import';
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                <i data-lucide="${isDecrypt ? 'unlock' : 'lock'}" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  ${isDecrypt ? 'Descriptografar Backup (.vault.json)' : 'Proteger Backup com Senha'}
                </h3>
                <p class="text-[11px] text-slate-500 truncate max-w-[260px]">${escapeHTML(vm.filename || '')}</p>
              </div>
            </div>
            <button type="button" onclick="AppActions.closeVaultPasswordModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>

          <form onsubmit="AppActions.submitVaultPasswordModal(event)" class="p-6 space-y-4">
            <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              ${
                isDecrypt
                  ? 'Este arquivo está criptografado com <strong>AES-256-GCM</strong>. Digite a <strong>Senha Mestra</strong> usada quando você gerou este backup para restaurar seus registros:'
                  : 'Defina uma senha para criptografar este arquivo <code>.vault.json</code> com <strong>AES-256-GCM</strong>. Guarde essa senha para restaurá-lo depois:'
              }
            </p>

            ${vm.error ? `
              <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold">
                ${escapeHTML(vm.error)}
              </div>
            ` : ''}

            <div>
              <label for="vpm-password-input" class="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1.5">
                ${isDecrypt ? 'Senha do Arquivo de Backup' : 'Senha para o Backup'}
              </label>
              <input
                id="vpm-password-input"
                type="password"
                required
                autofocus
                placeholder="Digite a senha do backup"
                class="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeVaultPasswordModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" ${vm.busy ? 'disabled' : ''} class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white shadow-sm cursor-pointer disabled:opacity-50">
                ${vm.busy ? 'Processando...' : isDecrypt ? 'Descriptografar e Importar' : 'Exportar .vault.json'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5C. Modal Admin: Registrar Aviso / Senha Provisória no Perfil do Usuário
  if (UI.adminPasswordModal && isCurrentUserAdmin()) {
    const am = UI.adminPasswordModal;
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <i data-lucide="key-round" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  Gerenciar Senha / Aviso — ${escapeHTML(am.username)}
                </h3>
                <p class="text-[11px] text-slate-500 truncate max-w-[280px]">UID: ${escapeHTML(am.uid)}</p>
              </div>
            </div>
            <button type="button" onclick="AppActions.closeAdminPasswordNoticeModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>

          <form onsubmit="AppActions.submitAdminPasswordNoticeModal(event)" class="p-6 space-y-4">
            <div class="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 text-[11px] text-amber-950 dark:text-amber-200 leading-relaxed">
              <strong>Aviso técnico transparente (Firebase Auth):</strong> O SDK Web no navegador não altera diretamente a credencial criptografada de outro usuário no Firebase Authentication sem a sessão dele. Ao salvar abaixo, este aviso e a senha sugerida/provisória aparecerão em destaque para <strong>${escapeHTML(am.username)}</strong> assim que ele acessar o sistema, orientando-o a atualizar a senha em <em>Minha Conta</em>.
              ${am.internalEmail ? `<span class="block mt-1 text-amber-800 dark:text-amber-300">Login interno no Auth: <code>${escapeHTML(am.internalEmail)}</code></span>` : ''}
            </div>

            ${am.error ? `
              <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold">
                ${escapeHTML(am.error)}
              </div>
            ` : ''}

            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label for="adm-prov-pass-input" class="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  Senha Provisória / Sugerida (Opcional)
                </label>
                <button
                  type="button"
                  onclick="AppActions.generateSuggestedTempPassword()"
                  class="text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Gerar Sugestão
                </button>
              </div>
              <input
                id="adm-prov-pass-input"
                type="text"
                value="${escapeHTML(am.provisionalPasswordNote)}"
                placeholder="Ex: Agi@2026 ou orientação de referência"
                class="w-full px-3.5 py-2.5 rounded-xl text-sm font-bold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              />
            </div>

            <div>
              <label for="adm-pass-notice-input" class="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1.5">
                Mensagem Exibida ao Usuário no Topo do Painel
              </label>
              <textarea
                id="adm-pass-notice-input"
                rows="3"
                placeholder="Digite a orientação que o usuário verá ao entrar..."
                class="w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700"
              >${escapeHTML(am.adminPasswordNotice)}</textarea>
            </div>

            <label class="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
              <input
                id="adm-must-change-chk"
                type="checkbox"
                ${am.mustChangePassword ? 'checked' : ''}
                class="w-4 h-4 rounded accent-teal-600"
              />
              <span class="text-xs font-bold text-slate-700 dark:text-slate-200">
                Destacar solicitação para o usuário alterar a senha em "Minha Conta"
              </span>
            </label>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                ${am.busy ? 'disabled' : ''}
                onclick="AppActions.clearAdminUserPasswordNotice('${escapeHTML(am.uid)}')"
                class="px-3.5 py-2 rounded-xl text-xs font-extrabold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
              >
                Limpar Aviso Atual
              </button>

              <div class="flex items-center gap-2">
                <button type="button" onclick="AppActions.closeAdminPasswordNoticeModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                  Cancelar
                </button>
                <button type="submit" ${am.busy ? 'disabled' : ''} class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm cursor-pointer disabled:opacity-50">
                  ${am.busy ? 'Salvando...' : 'Salvar Aviso no Perfil'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5D. Modal Admin: Excluir Perfil e Carteira de Usuário no Firestore
  if (UI.adminDeleteUserModal && isCurrentUserAdmin()) {
    const dm = UI.adminDeleteUserModal;
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-rose-200 dark:border-rose-900/70 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                <i data-lucide="user-x" class="w-5 h-5"></i>
              </div>
              <div>
                <h3 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  Excluir Usuário do Firestore — ${escapeHTML(dm.username)}
                </h3>
                <p class="text-[11px] text-slate-500">Função atual: ${dm.role === 'admin' ? 'Administrador' : 'Usuário Comum'}</p>
              </div>
            </div>
            <button type="button" onclick="AppActions.closeAdminDeleteUserModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>

          <form onsubmit="AppActions.executeAdminDeleteUser(event)" class="p-6 space-y-4">
            <div class="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/80 text-xs text-rose-900 dark:text-rose-200 space-y-1.5">
              <strong class="font-extrabold block">O que será apagado imediatamente no Firestore:</strong>
              <ul class="list-disc list-inside space-y-1 text-[11px]">
                <li>Perfil da conta <code>users/${escapeHTML(dm.uid)}</code></li>
                <li>Carteira completa <code>portfolios/${escapeHTML(dm.uid)}</code> (${dm.peopleCount} cliente(s), ${dm.loansCount} empréstimo(s), ${dm.creditorsCount} banco(s) e ${dm.payablesCount} dívida(s))</li>
              </ul>
            </div>

            <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
              <strong class="text-slate-900 dark:text-white block">Importante sobre liberação do nome de usuário (Firebase Auth):</strong>
              <p>
                Como o SDK Web no navegador não remove credenciais de terceiros da tabela de login do Firebase Authentication, para liberar o nome <strong>${escapeHTML(dm.username)}</strong> para um novo cadastro futuro, exclua também este registro em <em>Firebase Console → Authentication → Users</em>:
              </p>
              <div class="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onclick="AppActions.copyTextQuick('${escapeHTML(dm.uid)}', 'UID copiado para buscar no Firebase Auth!')"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <i data-lucide="copy" class="w-3 h-3 text-teal-600"></i> Copiar UID
                </button>
                ${dm.internalEmail ? `
                  <button
                    type="button"
                    onclick="AppActions.copyTextQuick('${escapeHTML(dm.internalEmail)}', 'E-mail interno copiado!')"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <i data-lucide="copy" class="w-3 h-3 text-teal-600"></i> Copiar Identificador Auth
                  </button>
                ` : ''}
              </div>
            </div>

            ${dm.error ? `
              <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold">
                ${escapeHTML(dm.error)}
              </div>
            ` : ''}

            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeAdminDeleteUserModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                Cancelar
              </button>
              <button type="submit" ${dm.busy ? 'disabled' : ''} class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-500 text-white shadow-sm cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                <span>${dm.busy ? 'Apagando no Firestore...' : 'Confirmar Exclusão no Firestore'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5E. Modal Controle Financeiro: Personalizar / Incluir / Remover Dashboards
  if (UI.finWidgetsModalOpen && isFinanceModule()) {
    const ov = computeFinanceOverview(UI.finSelectedMonth);
    const wList = [...(ov.dashboardWidgets || [])].sort((a, b) => a.order - b.order);

    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold text-slate-900 dark:text-white">Gerenciar Dashboards do Controle Financeiro</h3>
              <p class="text-xs text-slate-500">Remova, reative, altere a ordem ou inclua novos gráficos no seu painel</p>
            </div>
            <button type="button" onclick="AppActions.closeFinWidgetsModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>

          <div class="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
            <div class="space-y-2">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block">Meus Dashboards Atuais</span>
              ${wList.map((w, idx) => {
                const isEn = w.enabled !== false;
                return `
                  <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                    <div class="min-w-0">
                      <strong class="text-slate-900 dark:text-white block truncate">${escapeHTML(w.title)}</strong>
                      <span class="text-[11px] ${isEn ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-400'}">
                        ${isEn ? '● Visível no Dashboard' : '○ Removido / Oculto'}
                      </span>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        ${idx === 0 ? 'disabled' : ''}
                        onclick="AppActions.moveFinWidget('${escapeHTML(w.id)}', 'up')"
                        title="Mover para cima"
                        class="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer disabled:opacity-30"
                      >↑</button>
                      <button
                        type="button"
                        ${idx === wList.length - 1 ? 'disabled' : ''}
                        onclick="AppActions.moveFinWidget('${escapeHTML(w.id)}', 'down')"
                        title="Mover para baixo"
                        class="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer disabled:opacity-30"
                      >↓</button>
                      <button
                        type="button"
                        onclick="AppActions.toggleFinWidget('${escapeHTML(w.id)}', ${!isEn})"
                        class="px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                          isEn
                            ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }"
                      >${isEn ? 'Remover' : 'Incluir'}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 block">+ Catálogo para Incluir Novos Dashes</span>
              <div class="grid grid-cols-1 gap-2">
                ${Object.values(FIN_WIDGET_CATALOG).map((catItem) => `
                  <button
                    type="button"
                    onclick="AppActions.addFinWidgetFromCatalog('${catItem.type}')"
                    class="p-3.5 rounded-xl bg-slate-50 hover:bg-teal-50/70 dark:bg-slate-800/50 dark:hover:bg-teal-950/30 border border-slate-200 dark:border-slate-700 text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <strong class="text-xs font-extrabold text-slate-900 dark:text-white block">+ ${escapeHTML(catItem.title)}</strong>
                      <span class="text-[11px] text-slate-500 leading-snug block mt-0.5">${escapeHTML(catItem.desc)}</span>
                    </div>
                    <span class="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-extrabold shrink-0">Incluir</span>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // 5F. Modal Controle Financeiro: Novo / Editar Lançamento Manual (Entrada, Saída, Transferência, Ajuste/Estorno)
  if (UI.finTxModal) {
    const d = UI.finTxModal.data;
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO) || createDefaultFinanceState(UI.todayISO);
    const isTr = d.kind === 'transfer';
    const isPaired = Boolean(d.transferPairId && d.pairedTxId);
    const partnerAccObj = isPaired ? (fin.accounts || []).find((a) => a.id === d.pairedAccountId) : null;
    const isRefund = d.subType === 'refund';
    const filteredCats = (fin.categories || []).filter((c) =>
      d.kind === 'income'
        ? (isRefund ? true : c.kind === 'income')
        : c.kind === 'expense'
    );

    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                ${UI.finTxModal.mode === 'create' ? 'Novo Lançamento Manual' : 'Editar Lançamento Financeiro'}
              </h3>
              <p class="text-xs text-slate-500">Registre entradas, saídas, transferências entre contas, estornos ou ajustes</p>
            </div>
            <button type="button" onclick="AppActions.closeFinTxModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>

          <form onsubmit="AppActions.submitFinTxModal(event)" class="p-6 space-y-4">
            ${isPaired ? `
              <div class="p-3.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div class="space-y-0.5">
                  <strong class="font-extrabold text-indigo-900 dark:text-indigo-200 block">
                    ⇄ Lançamento amarrado como Transferência
                  </strong>
                  <span class="text-[11px] text-indigo-800/85 dark:text-indigo-300/85 block">
                    Vinculado com <strong>${escapeHTML(partnerAccObj?.name || 'Outra Conta')}</strong>. Alterar o valor atualizará as duas pontas automaticamente.
                  </span>
                </div>
                <button
                  type="button"
                  onclick="AppActions.unlinkFinTxTransferPair('${d.id}', true)"
                  class="shrink-0 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-extrabold cursor-pointer hover:bg-indigo-100/60"
                >
                  <i data-lucide="unlink" class="w-3.5 h-3.5"></i>
                  Desvincular
                </button>
              </div>
            ` : ''}

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Natureza do Lançamento *</label>
                <select id="ftx-kind" ${isPaired ? 'disabled title="Desvincule a transferência antes de alterar a natureza"' : ''} onchange="AppActions.onFinTxModalKindChange(this.value)" class="w-full px-3 py-2.5 rounded-xl text-xs font-extrabold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-60">
                  <option value="expense" ${d.kind === 'expense' ? 'selected' : ''}>Saída (Despesa)</option>
                  <option value="income" ${d.kind === 'income' ? 'selected' : ''}>Entrada (Receita)</option>
                  <option value="transfer" ${d.kind === 'transfer' ? 'selected' : ''}>Transferência entre Contas</option>
                </select>
              </div>

              <div>
                <label class="block text-xs font-bold mb-1">Data do Lançamento *</label>
                <input id="ftx-date" type="date" required value="${escapeHTML(d.date || UI.todayISO)}" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>

            <div>
              <label class="block text-xs font-bold mb-1">Descrição *</label>
              <input id="ftx-desc" type="text" required value="${escapeHTML(d.description || '')}" placeholder="Ex: Supermercado, Recebimento Salário, Energia..." class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Valor (R$) *</label>
                <input id="ftx-amount" type="number" required min="0.01" step="0.01" value="${d.amount}" placeholder="0,00" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-extrabold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>

              <div>
                <label class="block text-xs font-bold mb-1">Conciliação</label>
                <select id="ftx-status" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <option value="pending" ${d.status === 'pending' ? 'selected' : ''}>⏳ Não conciliado</option>
                  <option value="paid" ${d.status !== 'pending' ? 'selected' : ''}>✓ Conciliado</option>
                </select>
              </div>

              ${!isTr && !isPaired ? `
                <div class="col-span-2 sm:col-span-1">
                  <label class="block text-xs font-bold mb-1">Classificação</label>
                  <select id="ftx-subtype" onchange="AppActions.onFinTxModalKindChange(document.getElementById('ftx-kind')?.value || '${d.kind}')" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="regular" ${d.subType === 'regular' ? 'selected' : ''}>Normal</option>
                    <option value="refund" ${d.subType === 'refund' ? 'selected' : ''}>Estorno / Reembolso</option>
                    <option value="adjustment" ${d.subType === 'adjustment' ? 'selected' : ''}>Ajuste de Saldo</option>
                  </select>
                </div>
              ` : ''}
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">${isTr ? 'Conta de Origem (Sai de) *' : 'Conta Bancária *'}</label>
                <select id="ftx-acc" ${isPaired ? 'disabled title="Desvincule a transferência antes de mudar a conta"' : ''} class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 disabled:opacity-60">
                  ${(fin.accounts || []).map((a) => `<option value="${a.id}" ${d.accountId === a.id ? 'selected' : ''}>${escapeHTML(a.name)}${a.excludeFromBudget ? ' [Fora Orç.]' : ''}</option>`).join('')}
                </select>
              </div>

              ${isTr ? `
                <div>
                  <label class="block text-xs font-bold mb-1">Conta de Destino (Entra em) *</label>
                  <select id="ftx-to-acc" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    ${(fin.accounts || []).map((a) => `<option value="${a.id}" ${d.toAccountId === a.id ? 'selected' : ''}>${escapeHTML(a.name)}${a.excludeFromBudget ? ' [Fora Orç.]' : ''}</option>`).join('')}
                  </select>
                </div>
              ` : isPaired ? `
                <div>
                  <label class="block text-xs font-bold mb-1">Contraparte da Transferência</label>
                  <div class="px-3 py-2.5 rounded-xl text-xs font-extrabold bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200 truncate">
                    ${d.kind === 'expense' ? '⇄ Vai para: ' : '⇄ Vem de: '}${escapeHTML(partnerAccObj?.name || 'Outra Conta')}
                  </div>
                </div>
              ` : `
                <div>
                  <label class="block text-xs font-bold mb-1">Categoria (${d.kind === 'income' ? 'Receitas' : 'Despesas'})</label>
                  <select id="ftx-cat" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <option value="">Sem Categoria</option>
                    ${filteredCats.map((c) => `<option value="${c.id}" ${d.categoryId === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}
                  </select>
                </div>
              `}
            </div>

            <div>
              <label class="block text-xs font-bold mb-1">Observações (Opcional)</label>
              <input id="ftx-notes" type="text" value="${escapeHTML(d.notes || '')}" placeholder="Ex: Comprovante, nota fiscal, referência..." class="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeFinTxModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">Cancelar</button>
              <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white shadow-sm cursor-pointer">
                ${UI.finTxModal.mode === 'create' ? 'Salvar Lançamento' : 'Atualizar Lançamento'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5G. Modal Controle Financeiro: Nova / Editar Conta Bancária (COM SALDO INICIAL + DATA ESTIPULADA + FORA ORÇ.)
  if (UI.finAccountModal) {
    const d = UI.finAccountModal.data;
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs overflow-y-auto">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold text-slate-900 dark:text-white">
                ${UI.finAccountModal.mode === 'create' ? 'Cadastrar Nova Conta Bancária' : 'Editar Conta Bancária'}
              </h3>
              <p class="text-xs text-slate-500">Defina o saldo inicial na data estipulada e se a conta integra ou não o orçamento</p>
            </div>
            <button type="button" onclick="AppActions.closeFinAccountModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>

          <form onsubmit="AppActions.submitFinAccountModal(event)" class="p-6 space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Nome da Conta *</label>
                <input id="facc-name" type="text" required value="${escapeHTML(d.name || '')}" placeholder="Ex: Conta Corrente Itaú" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Banco / Instituição</label>
                <input id="facc-inst" type="text" value="${escapeHTML(d.institution || '')}" placeholder="Ex: Itaú, Nubank, Caixa..." class="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>

            <!-- SALDO INICIAL + DATA ESTIPULADA PELO USUÁRIO -->
            <div class="p-3.5 rounded-xl bg-teal-50/50 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-800/70 space-y-3">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300 block">
                Marco do Saldo Inicial da Conta
              </span>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-bold mb-1">Saldo Inicial (R$) *</label>
                  <input id="facc-init-bal" type="number" required step="0.01" value="${d.initialBalance ?? 0}" class="w-full px-3 py-2 rounded-xl text-sm font-extrabold tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
                </div>
                <div>
                  <label class="block text-xs font-bold mb-1">Data do Saldo Inicial *</label>
                  <input id="facc-init-date" type="date" required value="${escapeHTML(d.initialBalanceDate || UI.todayISO)}" class="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700" />
                </div>
              </div>
              <p class="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                Somente lançamentos realizados <strong>nesta data ou após ela</strong> somarão ou subtrairão sobre este saldo inicial, evitando contagem dupla.
              </p>
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Tipo de Conta</label>
                <select id="facc-type" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <option value="checking" ${d.accountType === 'checking' ? 'selected' : ''}>Conta Corrente</option>
                  <option value="credit_card" ${d.accountType === 'credit_card' ? 'selected' : ''}>Cartão de Crédito</option>
                  <option value="savings" ${d.accountType === 'savings' ? 'selected' : ''}>Poupança / Reserva</option>
                  <option value="investment" ${d.accountType === 'investment' ? 'selected' : ''}>Investimentos / Caixinha</option>
                  <option value="cash" ${d.accountType === 'cash' ? 'selected' : ''}>Dinheiro / Carteira</option>
                  <option value="card" ${d.accountType === 'card' ? 'selected' : ''}>Conta Digital / Outros</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Cor de Identificação</label>
                <select id="facc-color" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  ${Object.entries(COLOR_THEMES).map(([k, v]) => `<option value="${k}" ${d.color === k ? 'selected' : ''}>${v.name}</option>`).join('')}
                </select>
              </div>
            </div>

            <label class="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 cursor-pointer">
              <input id="facc-excluded" type="checkbox" ${d.excludeFromBudget ? 'checked' : ''} class="w-4 h-4 mt-0.5 rounded accent-amber-600" />
              <div class="text-xs">
                <strong class="font-extrabold text-amber-950 dark:text-amber-200 block">Marcar conta como "Fora do orçamento"</strong>
                <span class="text-[11px] text-amber-900/80 dark:text-amber-300/80">O saldo e os movimentos desta conta ficarão isolados e não serão somados no resumo financeiro principal do mês.</span>
              </div>
            </label>

            <div>
              <label class="block text-xs font-bold mb-1">Observações (Opcional)</label>
              <input id="facc-notes" type="text" value="${escapeHTML(d.notes || '')}" placeholder="Ex: Reserva de emergência, conta PJ..." class="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>

            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeFinAccountModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">Cancelar</button>
              <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white shadow-sm cursor-pointer">
                ${UI.finAccountModal.mode === 'create' ? 'Salvar Conta' : 'Atualizar Conta'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5H. Modal Controle Financeiro: Transferência Rápida entre Contas
  if (UI.finTransferModal) {
    const d = UI.finTransferModal.data;
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO) || createDefaultFinanceState(UI.todayISO);
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold">Transferência entre Contas</h3>
              <p class="text-xs text-slate-500">Debita a origem e credita o destino sem inflar receitas/despesas</p>
            </div>
            <button type="button" onclick="AppActions.closeFinTransferModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>
          <form onsubmit="AppActions.submitFinTransferModal(event)" class="p-6 space-y-4">
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Sai da Conta *</label>
                <select id="ftr-from" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  ${(fin.accounts || []).map((a) => `<option value="${a.id}" ${d.fromAccountId === a.id ? 'selected' : ''}>${escapeHTML(a.name)}${a.accountType === 'credit_card' ? ' (Cartão de Crédito)' : ''}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Entra na Conta *</label>
                <select id="ftr-to" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  ${(fin.accounts || []).map((a) => `<option value="${a.id}" ${d.toAccountId === a.id ? 'selected' : ''}>${escapeHTML(a.name)}${a.accountType === 'credit_card' ? ' (Cartão de Crédito)' : ''}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Valor (R$) *</label>
                <input id="ftr-amount" type="number" required min="0.01" step="0.01" value="${d.amount}" placeholder="0,00" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-extrabold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Data *</label>
                <input id="ftr-date" type="date" required value="${escapeHTML(d.date || UI.todayISO)}" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold mb-1">Descrição</label>
              <input id="ftr-desc" type="text" value="${escapeHTML(d.description || 'Transferência entre contas')}" class="w-full px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
            <div>
              <label class="block text-xs font-bold mb-1">Observação (Opcional)</label>
              <input id="ftr-notes" type="text" value="${escapeHTML(d.notes || '')}" class="w-full px-3.5 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeFinTransferModal()" class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 cursor-pointer">Cancelar</button>
              <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer">Confirmar Transferência</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5I. Modal Controle Financeiro: Novo / Editar Gasto Fixo ou Receita Fixa Mensal
  if (UI.finFixedModal) {
    const d = UI.finFixedModal.data;
    const isInc = UI.finFixedModal.fixedKind === 'income';
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO) || createDefaultFinanceState(UI.todayISO);
    const matchingCats = (fin.categories || []).filter((c) => c.kind === (isInc ? 'income' : 'expense'));

    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 class="text-base font-extrabold">
                ${
                  UI.finFixedModal.mode === 'create'
                    ? (isInc ? 'Nova Receita Fixa Mensal' : 'Novo Gasto Fixo Mensal')
                    : (isInc ? 'Editar Receita Fixa' : 'Editar Gasto Fixo')
                }
              </h3>
              <p class="text-xs text-slate-500">Competência: ${formatYMShort(UI.finFixedModal.ym)}</p>
            </div>
            <button type="button" onclick="AppActions.closeFinFixedModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>
          <form onsubmit="AppActions.submitFinFixedModal(event)" class="p-6 space-y-4">
            <div>
              <label class="block text-xs font-bold mb-1">${isInc ? 'Descrição da Receita Fixa *' : 'Descrição do Gasto Fixo *'}</label>
              <input id="ffix-name" type="text" required value="${escapeHTML(d.name || '')}" placeholder="${isInc ? 'Ex: Salário, Pró-labore, Aluguel Recebido...' : 'Ex: Aluguel, Energia, Água, Internet, Netflix...'}" class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Valor Base (R$) *</label>
                <input id="ffix-amount" type="number" required min="0.01" step="0.01" value="${d.amount}" placeholder="0,00" class="w-full px-3 py-2.5 rounded-xl text-sm font-extrabold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">${isInc ? 'Dia Previsto' : 'Dia de Vencimento'}</label>
                <input id="ffix-day" type="number" min="1" max="31" value="${d.dueDay || (isInc ? 5 : 10)}" class="w-full px-3 py-2.5 rounded-xl text-sm font-bold tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
              </div>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">${isInc ? 'Categoria de Receita' : 'Categoria de Despesa'}</label>
                <select id="ffix-cat" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <option value="">Sem Categoria</option>
                  ${matchingCats.map((c) => `<option value="${c.id}" ${d.categoryId === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Conta Padrão</label>
                <select id="ffix-acc" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  ${(fin.accounts || []).map((a) => `<option value="${a.id}" ${d.accountId === a.id ? 'selected' : ''}>${escapeHTML(a.name)}</option>`).join('')}
                </select>
              </div>
            </div>
            <label class="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input id="ffix-active" type="checkbox" ${d.active !== false ? 'checked' : ''} class="w-4 h-4 rounded ${isInc ? 'accent-emerald-600' : 'accent-indigo-600'}" />
              <span>${isInc ? 'Receita fixa ativa na previsão mensal' : 'Gasto fixo ativo na base mensal'}</span>
            </label>
            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeFinFixedModal()" class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 cursor-pointer">Cancelar</button>
              <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-extrabold ${isInc ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-indigo-600 hover:bg-indigo-500'} text-white cursor-pointer">
                ${isInc ? 'Salvar Receita Fixa' : 'Salvar Gasto Fixo'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5J. Modal Controle Financeiro: Nova / Editar Categoria (RECEITA OU DESPESA)
  if (UI.finCategoryModal) {
    const d = UI.finCategoryModal.data;
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 class="text-base font-extrabold">${UI.finCategoryModal.mode === 'create' ? 'Nova Categoria Financeira' : 'Editar Categoria'}</h3>
            <button type="button" onclick="AppActions.closeFinCategoryModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">✕</button>
          </div>
          <form onsubmit="AppActions.submitFinCategoryModal(event)" class="p-6 space-y-4">
            <div>
              <label class="block text-xs font-bold mb-1">Nome da Categoria *</label>
              <input id="fcat-name" type="text" required value="${escapeHTML(d.name || '')}" placeholder="Ex: Salário, Alimentação, Moradia..." class="w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold mb-1">Natureza *</label>
                <select id="fcat-kind" class="w-full px-3 py-2.5 rounded-xl text-xs font-extrabold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <option value="income" ${d.kind === 'income' ? 'selected' : ''}>Receita (Entrada)</option>
                  <option value="expense" ${d.kind !== 'income' ? 'selected' : ''}>Despesa (Saída)</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Cor</label>
                <select id="fcat-color" class="w-full px-3 py-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  ${Object.entries(COLOR_THEMES).map(([k, v]) => `<option value="${k}" ${d.color === k ? 'selected' : ''}>${v.name}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="flex items-center justify-end gap-2 pt-2">
              <button type="button" onclick="AppActions.closeFinCategoryModal()" class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 cursor-pointer">Cancelar</button>
              <button type="submit" class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white cursor-pointer">Salvar Categoria</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // 5K. Modal Controle Financeiro: Prévia de Importação OFX (Topo & Rodapé Fixos + Tabela Responsiva c/ Valor Visível)
  if (UI.finOfxModal) {
    const om = UI.finOfxModal;
    const fin = normalizeFinanceState(session.appState.finance, UI.todayISO) || createDefaultFinanceState(UI.todayISO);
    const dupCount = (om.items || []).filter((x) => x.isDuplicate).length;
    const selItems = (om.items || []).filter((x) => x.selected);
    const selCount = selItems.length;
    const visibleRows = om.hideDuplicates ? (om.items || []).filter((x) => !x.isDuplicate) : (om.items || []);

    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-hidden">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-6xl w-full max-h-[92dvh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <!-- TOPO FIXO: TÍTULO + CONTA DE DESTINO + FILTROS RÁPIDOS -->
          <div class="shrink-0 px-4 sm:px-6 pt-4 pb-3.5 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <span class="text-[10px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 block">Importação Segura • Somente OFX</span>
                <h3 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  Prévia do Extrato OFX — ${escapeHTML(om.fileName)} ${om.bankName ? `(${escapeHTML(om.bankName)})` : ''}
                </h3>
                <p class="text-xs text-slate-500 tabular-nums">
                  ${om.items.length} transação(ões) lida(s) • <strong>${dupCount}</strong> duplicada(s) detectada(s) • <strong>${selCount}</strong> marcada(s) para importar
                </p>
              </div>
              <button type="button" onclick="AppActions.closeFinOfxModal()" class="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0" aria-label="Fechar">✕</button>
            </div>

            <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div class="flex flex-wrap items-center gap-2">
                <label class="text-xs font-extrabold whitespace-nowrap">Conta de Destino:</label>
                <select onchange="AppActions.onOfxAccountChange(this.value)" class="px-3 py-1.5 rounded-lg text-xs font-extrabold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 max-w-full">
                  ${(fin.accounts || []).map((a) => `<option value="${a.id}" ${om.accountId === a.id ? 'selected' : ''}>${escapeHTML(a.name)} (${escapeHTML(getAccountTypeLabel(a.accountType))})</option>`).join('')}
                </select>
              </div>

              <div class="flex flex-wrap items-center gap-1.5 text-xs">
                ${dupCount > 0 ? `
                  <button
                    type="button"
                    onclick="AppActions.toggleOfxHideDuplicates()"
                    class="px-2.5 py-1.5 rounded-lg font-extrabold border cursor-pointer ${
                      om.hideDuplicates
                        ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }"
                  >
                    ${om.hideDuplicates ? `Mostrar ${dupCount} Duplicado(s) Oculto(s)` : 'Ocultar Duplicados'}
                  </button>
                ` : ''}
                <button type="button" onclick="AppActions.setOfxSelectMode('non_dup')" class="px-2.5 py-1.5 rounded-lg bg-slate-200/80 hover:bg-slate-300/70 dark:bg-slate-700 dark:hover:bg-slate-600 font-bold cursor-pointer">Somente Novos</button>
                <button type="button" onclick="AppActions.setOfxSelectMode('all')" class="px-2.5 py-1.5 rounded-lg bg-teal-100 hover:bg-teal-200/80 text-teal-800 dark:bg-teal-950 dark:text-teal-300 font-bold cursor-pointer">Forçar Incluir Todos</button>
              </div>
            </div>
          </div>

          <!-- MIOLO ROLÁVEL: BARRAS VERTICAL E HORIZONTAL SEMPRE ACESSÍVEIS NA BORDA DA LISTA -->
          <div class="flex-1 min-h-0 px-4 sm:px-6 py-3 flex flex-col overflow-hidden">
            ${visibleRows.length === 0 ? `
              <div class="p-8 my-auto rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 text-center space-y-2">
                <p class="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  Todos os ${om.items.length} lançamentos deste arquivo OFX já constam nesta conta!
                </p>
                <button type="button" onclick="AppActions.toggleOfxHideDuplicates()" class="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-extrabold cursor-pointer">
                  Exibir Duplicados para Revisar / Incluir Mesmo Assim
                </button>
              </div>
            ` : `
              <div data-preserve-scroll-xy="ofx-preview-table" class="touch-scroll-x flex-1 min-h-0 overflow-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table class="w-full min-w-[720px] lg:min-w-0 text-left border-collapse text-xs tabular-nums">
                  <thead class="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 shadow-2xs">
                    <tr class="border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400">
                      <th class="py-2.5 px-2.5 text-center w-14">Incluir</th>
                      <th class="py-2.5 px-2.5 w-24 whitespace-nowrap">Data</th>
                      <th class="py-2.5 px-3">Descrição do Banco</th>
                      <th class="py-2.5 px-2.5 w-44">Categoria</th>
                      <th class="py-2.5 px-2.5 w-24 whitespace-nowrap">Verificação</th>
                      <th class="py-2.5 px-3 text-right w-32 whitespace-nowrap">Valor</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                    ${visibleRows.map((it) => {
                      const catList = (fin.categories || []).filter((c) => c.kind === it.kind);
                      return `
                        <tr class="${it.isDuplicate ? 'bg-amber-50/50 dark:bg-amber-950/25' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'}">
                          <td class="py-2.5 px-2.5 text-center">
                            <input type="checkbox" ${it.selected ? 'checked' : ''} onchange="AppActions.toggleOfxItemSelection('${it.tempId}')" class="w-4 h-4 rounded accent-teal-600 cursor-pointer" />
                          </td>
                          <td class="py-2.5 px-2.5 font-bold whitespace-nowrap">${formatDateBR(it.date)}</td>
                          <td class="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200 max-w-[200px] md:max-w-[280px] xl:max-w-[420px] truncate" title="${escapeHTML(it.description)}">${escapeHTML(it.description)}</td>
                          <td class="py-2.5 px-2.5">
                            <select onchange="AppActions.setOfxItemCategory('${it.tempId}', this.value)" class="w-full max-w-[175px] px-2 py-1 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                              <option value="">Sem Categoria</option>
                              ${catList.map((c) => `<option value="${c.id}" ${it.categoryId === c.id ? 'selected' : ''}>${escapeHTML(c.name)}</option>`).join('')}
                            </select>
                          </td>
                          <td class="py-2.5 px-2.5 whitespace-nowrap">
                            ${it.isDuplicate
                              ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-extrabold" title="${escapeHTML(it.dupReason)}">⚠️ Duplicado</span>`
                              : `<span class="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">✓ Novo</span>`}
                          </td>
                          <td class="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onclick="AppActions.toggleOfxItemKind('${it.tempId}')"
                              title="Clique para alternar entre Entrada (+) e Saída (-)"
                              class="font-extrabold ${it.kind === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'} hover:underline cursor-pointer"
                            >
                              ${it.kind === 'income' ? '+' : '-'}${formatBRL(it.amount)}
                            </button>
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>

          <!-- RODAPÉ FIXO: SEMPRE VISÍVEL SEM PRECISAR ROLAR ATÉ O FINAL -->
          <div class="shrink-0 px-4 sm:px-6 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5">
            <span class="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Exibindo <strong>${visibleRows.length}</strong> de <strong>${om.items.length}</strong> item(ns) • Clique no valor caso precise inverter (+/-)
            </span>
            <div class="flex items-center gap-2 ml-auto">
              <button type="button" onclick="AppActions.closeFinOfxModal()" class="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer">Cancelar</button>
              <button type="button" onclick="AppActions.confirmFinOfxImport()" ${selCount === 0 ? 'disabled' : ''} class="px-5 py-2.5 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white shadow-sm cursor-pointer">
                Importar Selecionados (${selCount})
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // 5L. Modal de Boas-Vindas & Apresentação em Múltiplas Etapas / Abas (Primeiro Acesso)
  if (UI.welcomeModalOpen) {
    const step = UI.welcomeStep || 0;
    const selMod = UI.welcomeSelectedModule === 'finance' ? 'finance' : 'loans';
    const stepsMeta = [
      { idx: 0, short: '1. Boas-Vindas', icon: 'shield-check' },
      { idx: 1, short: '2. Empréstimos', icon: 'briefcase' },
      { idx: 2, short: '3. Financeiro', icon: 'wallet' },
      { idx: 3, short: '4. Começar', icon: 'check-circle-2' }
    ];

    let stepContentHTML = '';
    if (step === 0) {
      stepContentHTML = `
        <div class="space-y-5">
          <div class="p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950 text-white border border-slate-700/80 shadow-md">
            <div class="flex flex-col sm:flex-row sm:items-center gap-4">
              ${renderAgiControlLogoSVG('w-14 h-14')}
              <div class="space-y-1">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-200 text-[10px] font-extrabold uppercase tracking-wider">
                  Bem-vindo(a), ${escapeHTML(UI.currentUsername || 'Usuário')}!
                </span>
                <h4 class="text-lg sm:text-xl font-extrabold tracking-tight">Dois Módulos Completos em uma Plataforma Única</h4>
                <p class="text-xs text-slate-300 leading-relaxed">
                  O <strong>AgiControl</strong> reúne a gestão profissional de <strong>Empréstimos</strong> e o seu <strong>Controle Financeiro</strong> pessoal/empresarial em ambientes 100% independentes e sincronizados na nuvem.
                </p>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div class="p-4 rounded-2xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-800/70 space-y-2">
              <div class="flex items-center gap-2.5">
                <div class="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <i data-lucide="briefcase" class="w-4 h-4"></i>
                </div>
                <div>
                  <span class="text-[10px] font-extrabold uppercase text-teal-700 dark:text-teal-300 block">Ambiente 01</span>
                  <strong class="text-sm font-extrabold text-slate-900 dark:text-white">Módulo Empréstimos</strong>
                </div>
              </div>
              <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Controle contratos feitos para <strong>Clientes (A Receber)</strong> e financiamentos tomados em <strong>Meus Bancos (A Pagar)</strong>, com Tabela Price, baixas e extratos PDF A4 / WhatsApp.
              </p>
            </div>

            <div class="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/70 space-y-2">
              <div class="flex items-center gap-2.5">
                <div class="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <i data-lucide="wallet" class="w-4 h-4"></i>
                </div>
                <div>
                  <span class="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-300 block">Ambiente 02</span>
                  <strong class="text-sm font-extrabold text-slate-900 dark:text-white">Controle Financeiro</strong>
                </div>
              </div>
              <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Acompanhe saldos bancários, importe extratos <strong>OFX</strong>, gerencie <strong>orçamento por categoria</strong>, <strong>gastos fixos</strong>, dashboards customizáveis e relatórios completos.
              </p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <strong class="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <i data-lucide="layers" class="w-3.5 h-3.5 text-teal-600"></i> 100% Separados
              </strong>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Alterne no topo entre Empréstimos e Financeiro sem misturar saldos ou menus.</p>
            </div>
            <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <strong class="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5 text-emerald-600"></i> Sincronização Nuvem
              </strong>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Seus dados ficam salvos em tempo real no Firebase entre computador e celular.</p>
            </div>
            <div class="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700">
              <strong class="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <i data-lucide="lock" class="w-3.5 h-3.5 text-indigo-600"></i> Backups Cifrados
              </strong>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Exporte cópias completas em JSON, planilha CSV ou cofre AES-256 (<code>.vault.json</code>).</p>
            </div>
          </div>
        </div>
      `;
    } else if (step === 1) {
      stepContentHTML = `
        <div class="space-y-4">
          <div class="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <i data-lucide="briefcase" class="w-5 h-5"></i>
            </div>
            <div>
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">Módulo 01 • Gestão de Contratos</span>
              <h4 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">Empréstimos Feitos & Empréstimos Tomados</h4>
              <p class="text-xs text-slate-500 dark:text-slate-400">Tudo para gerenciar parcelas, amortização, juros e comprovantes com precisão matemática.</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div class="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <strong class="text-sm font-extrabold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                <i data-lucide="users" class="w-4 h-4"></i> Carteira de Clientes (A Receber)
              </strong>
              <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
                Cadastre clientes, acompanhe parcelas pagas, a vencer ou em atraso e registre baixas individuais ou consolidadas no mês (com suporte a desconto de antecipação).
              </p>
            </div>

            <div class="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <strong class="text-sm font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <i data-lucide="landmark" class="w-4 h-4"></i> Meus Bancos (A Pagar)
              </strong>
              <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
                Alterne a chave para <em>Meus Bancos</em> para controlar empréstimos e financiamentos que você tomou, visualizando quanto já amortizou do principal e quanto pagou de juros.
              </p>
            </div>

            <div class="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <strong class="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <i data-lucide="calculator" class="w-4 h-4 text-teal-600"></i> Simulador Price Bidirecional
              </strong>
              <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
                Simule por taxa mensal (% a.m.) ou por valor de parcela fixa, veja a tabela completa de amortização e converta a simulação em contrato real em 1 clique.
              </p>
            </div>

            <div class="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <strong class="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <i data-lucide="printer" class="w-4 h-4 text-emerald-600"></i> Extratos Neutros PDF A4 & WhatsApp
              </strong>
              <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
                Gere demonstrativos limpos (sem marca interna) para enviar ao cliente direto no WhatsApp ou baixar em PDF A4 vetorial pronto para impressão.
              </p>
            </div>
          </div>
        </div>
      `;
    } else if (step === 2) {
      stepContentHTML = `
        <div class="space-y-4">
          <div class="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <i data-lucide="wallet" class="w-5 h-5"></i>
            </div>
            <div>
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Módulo 02 • Gestão de Caixa & Patrimônio</span>
              <h4 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">Controle Financeiro, Orçamento & Extratos OFX</h4>
              <p class="text-xs text-slate-500 dark:text-slate-400">Visão clara de todas as suas contas, receitas, despesas fixas/variáveis e evolução patrimonial.</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div class="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <strong class="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <i data-lucide="pie-chart" class="w-4 h-4"></i> Dashboards Customizáveis
              </strong>
              <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
                Veja se fechou o mês no positivo ou negativo, gráficos de pizza de receitas e despesas, fluxo de caixa e evolução de patrimônio — podendo remover ou incluir novos dashes.
              </p>
            </div>

            <div class="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <strong class="text-sm font-extrabold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                <i data-lucide="upload-cloud" class="w-4 h-4"></i> Lançamentos & Importação OFX
              </strong>
              <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
                Registre entradas, saídas e transferências neutras entre contas ou importe o arquivo <code>.OFX</code> do seu banco com detecção inteligente de duplicidades.
              </p>
            </div>

            <div class="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <strong class="text-sm font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <i data-lucide="landmark" class="w-4 h-4"></i> Saldo Inicial Datado & "Fora do Orçamento"
              </strong>
              <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
                Defina o saldo inicial de cada conta na data escolhida e marque contas de reserva/caixinhas como <em>Fora do orçamento</em> para não inflar o resumo mensal.
              </p>
            </div>

            <div class="p-3 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
              <strong class="text-sm font-extrabold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                <i data-lucide="calendar-clock" class="w-4 h-4"></i> Orçamento, Gastos Fixos & Relatórios
              </strong>
              <p class="text-slate-600 dark:text-slate-300 leading-relaxed">
                Estipule limites por categoria, cadastre seus <strong>Gastos Fixos</strong> ("o que gasta sem fazer nada") e exporte relatórios gerenciais em CSV e PDF A4.
              </p>
            </div>
          </div>
        </div>
      `;
    } else {
      stepContentHTML = `
        <div class="space-y-5">
          <div class="text-center space-y-1">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400">Tudo Pronto para Começar</span>
            <h4 class="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">Por qual módulo você deseja iniciar agora?</h4>
            <p class="text-xs text-slate-500 dark:text-slate-400">Você pode alternar entre os dois módulos a qualquer momento no topo da tela.</p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onclick="AppActions.selectWelcomeStartModule('loans')"
              class="p-5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                selMod === 'loans'
                  ? 'border-teal-600 bg-teal-50/60 dark:bg-teal-950/35 dark:border-teal-400 ring-2 ring-teal-500/25'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
              }"
            >
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <div class="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                    <i data-lucide="briefcase" class="w-5 h-5"></i>
                  </div>
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    selMod === 'loans'
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }">${selMod === 'loans' ? '✓ Selecionado' : 'Escolher'}</span>
                </div>
                <h5 class="text-base font-extrabold text-slate-900 dark:text-white">Módulo Empréstimos</h5>
                <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Ir para Carteira de Clientes (A Receber), Meus Bancos (A Pagar), Cronograma Geral e Simulador Price.
                </p>
              </div>
            </button>

            <button
              type="button"
              onclick="AppActions.selectWelcomeStartModule('finance')"
              class="p-5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                selMod === 'finance'
                  ? 'border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/35 dark:border-emerald-400 ring-2 ring-emerald-500/25'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
              }"
            >
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <div class="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                    <i data-lucide="wallet" class="w-5 h-5"></i>
                  </div>
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    selMod === 'finance'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }">${selMod === 'finance' ? '✓ Selecionado' : 'Escolher'}</span>
                </div>
                <h5 class="text-base font-extrabold text-slate-900 dark:text-white">Controle Financeiro</h5>
                <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Ir para Resumo de Saldos, Lançamentos, Importação OFX, Contas Bancárias, Orçamento & Gastos Fixos.
                </p>
              </div>
            </button>
          </div>

          <label class="flex items-center gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              ${UI.welcomeDontShowAgain ? 'checked' : ''}
              onchange="AppActions.toggleWelcomeDontShowAgain(this.checked)"
              class="w-4 h-4 rounded accent-teal-600 cursor-pointer shrink-0"
            />
            <div class="text-xs">
              <strong class="font-extrabold text-slate-900 dark:text-white block">Não mostrar esta apresentação novamente nos próximos logins</strong>
              <span class="text-[11px] text-slate-500 dark:text-slate-400">Você poderá rever este guia quando quiser clicando no seu perfil em <em>Minha Conta → Ver Boas-Vindas</em>.</span>
            </div>
          </label>
        </div>
      `;
    }

    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-hidden">
        <div class="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[90dvh] sm:max-h-[86vh] flex flex-col border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <!-- Navegação Superior em Abas / Etapas (shrink-0 p/ nunca comprimir) -->
          <div class="shrink-0 px-3.5 sm:px-6 pt-3.5 sm:pt-5 pb-2.5 sm:pb-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-extrabold uppercase tracking-wider text-teal-600 dark:text-teal-400 whitespace-nowrap">
                <span class="sm:hidden">Etapa ${step + 1}/4</span>
                <span class="hidden sm:inline">Apresentação Interativa • Etapa ${step + 1} de 4</span>
              </span>
              <button
                type="button"
                onclick="AppActions.finishWelcomeTour(true)"
                class="text-xs font-extrabold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer whitespace-nowrap px-1.5 py-0.5 rounded-lg"
              >
                <span class="sm:hidden">Pular ✕</span>
                <span class="hidden sm:inline">Pular apresentação ✕</span>
              </button>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              ${stepsMeta.map((s) => {
                const isAct = step === s.idx;
                const isDone = step > s.idx;
                return `
                  <button
                    type="button"
                    onclick="AppActions.setWelcomeStep(${s.idx})"
                    class="px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer border ${
                      isAct
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:border-teal-500 shadow-2xs'
                        : isDone
                        ? 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800'
                        : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-800'
                    }"
                  >
                    <i data-lucide="${s.icon}" class="w-3.5 h-3.5 shrink-0"></i>
                    <span class="truncate">${s.short}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <!-- Corpo da Etapa Atual (flex-1 min-h-0 rola internamente sem empurrar o rodapé para fora da tela!) -->
          <div class="flex-1 min-h-0 p-3.5 sm:p-6 overflow-y-auto">
            ${stepContentHTML}
          </div>

          <!-- Rodapé Fixo na Base do Modal (shrink-0, botões sempre 100% visíveis no celular e desktop) -->
          <div class="shrink-0 px-3.5 sm:px-6 py-3 sm:py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            ${step < 3 ? `
              <label class="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  ${UI.welcomeDontShowAgain ? 'checked' : ''}
                  onchange="AppActions.toggleWelcomeDontShowAgain(this.checked)"
                  class="w-3.5 h-3.5 rounded accent-teal-600 cursor-pointer shrink-0"
                />
                <span>Não mostrar novamente</span>
              </label>
            ` : `<div class="hidden sm:block"></div>`}

            <div class="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
              ${step > 0 ? `
                <button
                  type="button"
                  onclick="AppActions.setWelcomeStep(${step - 1})"
                  class="px-3.5 sm:px-4 py-2.5 rounded-xl text-xs font-extrabold bg-slate-200/80 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  ← Anterior
                </button>
              ` : `<div></div>`}

              ${step < 3 ? `
                <button
                  type="button"
                  onclick="AppActions.setWelcomeStep(${step + 1})"
                  class="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl text-xs font-extrabold bg-teal-600 hover:bg-teal-500 text-white shadow-sm cursor-pointer text-center whitespace-nowrap"
                >
                  Próxima Etapa →
                </button>
              ` : `
                <button
                  type="button"
                  ${UI.welcomeBusy ? 'disabled' : ''}
                  onclick="AppActions.finishWelcomeTour(false)"
                  class="flex-1 sm:flex-initial px-4 sm:px-6 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold ${
                    selMod === 'finance'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-teal-600 hover:bg-teal-500'
                  } text-white shadow-md cursor-pointer disabled:opacity-50 text-center whitespace-nowrap"
                >
                  ${UI.welcomeBusy ? 'Abrindo...' : `Começar em ${selMod === 'finance' ? 'Financeiro' : 'Empréstimos'} →`}
                </button>
              `}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // 6. Modal Confirmação
  if (UI.confirmModal) {
    html += `
      <div role="dialog" aria-modal="true" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
        <div class="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
          <h3 class="text-base font-extrabold">${escapeHTML(UI.confirmModal.title)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">${escapeHTML(UI.confirmModal.message)}</p>
          <div class="flex items-center justify-end gap-2 pt-2">
            <button type="button" onclick="AppActions.closeConfirmModal()" class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">Cancelar</button>
            <button type="button" onclick="AppActions.executeConfirmModal()" class="px-4 py-2 rounded-xl text-xs font-extrabold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer">${escapeHTML(UI.confirmModal.confirmLabel)}</button>
          </div>
        </div>
      </div>
    `;
  }

  // 7. Toast Notification
  if (UI.toast) {
    const cls = UI.toast.type === 'error'
      ? 'bg-rose-600 border-rose-500'
      : UI.toast.type === 'info'
      ? 'bg-slate-900 border-slate-700'
      : 'bg-emerald-600 border-emerald-500';
    html += `
      <div class="fixed bottom-6 right-4 sm:right-6 z-50 max-w-sm">
        <div class="px-4 py-3 rounded-xl shadow-xl border text-white text-xs font-bold ${cls}">
          ${escapeHTML(UI.toast.message)}
        </div>
      </div>
    `;
  }

  return html;
}

// ============================================================================
// TELA DE LOGIN E CADASTRO — AGICONTROL (NOME DE USUÁRIO + SENHA)
// ============================================================================
export function renderAuthScreenHTML() {
  if (UI.authInitializing) {
    return `
      <div class="min-h-[100dvh] flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
        <div class="flex flex-col items-center gap-4 text-center max-w-xs">
          ${renderAgiControlLogoSVG('w-14 h-14 animate-pulse')}
          <div>
            <p class="text-sm font-extrabold text-slate-800 dark:text-slate-100">AgiControl</p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Verificando sessão na nuvem...</p>
          </div>
          <button
            type="button"
            onclick="AppActions.logoutAccount()"
            class="mt-1 px-3.5 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
          >
            Demorando muito? Voltar para o Login
          </button>
        </div>
      </div>
    `;
  }

  const isRegister = UI.authMode === 'register';
  const isReset = UI.authMode === 'reset';

  return `
    <div class="min-h-[100dvh] flex flex-col justify-center gap-2.5 sm:gap-4 px-4 py-3 sm:p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 relative overflow-x-hidden">
      <!-- Cartão Central Unificado de Login / Cadastro / Recuperação -->
      <div class="relative max-w-md w-full mx-auto bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 sm:p-8 shadow-xl ${isRegister ? 'space-y-5 sm:space-y-6' : 'space-y-4 sm:space-y-6'}">
        <button
          type="button"
          onclick="AppActions.toggleDarkMode()"
          title="Alternar tema Claro/Escuro"
          aria-label="Alternar tema Claro/Escuro"
          class="absolute top-4 right-4 sm:top-5 sm:right-5 h-8 w-8 inline-flex items-center justify-center rounded-xl bg-slate-100/90 hover:bg-slate-200/90 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer transition-colors"
        >
          <i data-lucide="${UI.darkMode ? 'sun' : 'moon'}" class="w-4 h-4"></i>
        </button>

        <div class="flex flex-col items-center text-center gap-2.5 sm:gap-3">
          ${renderAgiControlLogoSVG('w-14 h-14 sm:w-16 sm:h-16')}
          <div class="space-y-1">
            <h1 class="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              ${isReset ? 'Recuperar Minha Senha' : isRegister ? 'Criar Conta no AgiControl' : 'Bem-vindo ao AgiControl'}
            </h1>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              ${
                isReset
                  ? 'Informe o e-mail de recuperação vinculado à sua conta para receber o link oficial de redefinição de senha.'
                  : isRegister
                  ? 'Defina seu usuário, informe um e-mail para recuperação de senha e acesse seus módulos de Empréstimos e Controle Financeiro.'
                  : 'Entre com seu nome de usuário ou e-mail cadastrado e sua senha.'
              }
            </p>
          </div>
        </div>

        ${!isReset ? `
          <div class="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onclick="AppActions.switchAuthMode('login')"
              class="py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                !isRegister
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }"
            >
              Entrar
            </button>
            <button
              type="button"
              onclick="AppActions.switchAuthMode('register')"
              class="py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                isRegister
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }"
            >
              Criar Conta
            </button>
          </div>
        ` : ''}

        ${UI.vaultNotice ? `
          <div class="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 text-xs font-semibold flex items-start gap-2">
            <i data-lucide="check-circle-2" class="w-4 h-4 shrink-0 mt-0.5"></i>
            <span>${escapeHTML(UI.vaultNotice)}</span>
          </div>
        ` : ''}

        ${UI.vaultError ? `
          <div class="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-start gap-2">
            <i data-lucide="alert-triangle" class="w-4 h-4 shrink-0 mt-0.5"></i>
            <span>${escapeHTML(UI.vaultError)}</span>
          </div>
        ` : ''}

        ${isReset ? `
          <form onsubmit="AppActions.submitPasswordResetForm(event)" class="space-y-4">
            <div>
              <label for="auth-reset-email-input" class="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1.5">
                E-mail ou Nome de Usuário da Conta
              </label>
              <input
                id="auth-reset-email-input"
                type="text"
                required
                autofocus
                autocomplete="username"
                placeholder="Ex: seuemail@gmail.com ou joaosilva"
                class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <p class="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                O link oficial de redefinição será enviado para o e-mail de recuperação vinculado à sua conta.
              </p>
            </div>

            <button
              type="submit"
              ${UI.vaultBusy ? 'disabled' : ''}
              class="w-full py-3.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-teal-600/20 cursor-pointer flex items-center justify-center gap-2 transition-all"
            >
              ${
                UI.vaultBusy
                  ? `<span class="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"></span><span>Enviando link...</span>`
                  : `<i data-lucide="key-round" class="w-4 h-4"></i><span>Enviar Link de Redefinição</span>`
              }
            </button>

            <button
              type="button"
              onclick="AppActions.switchAuthMode('login')"
              class="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
            >
              ← Voltar para o Login
            </button>
          </form>
        ` : `
          <form onsubmit="AppActions.submitAuthForm(event)" class="${isRegister ? 'space-y-4' : 'space-y-3.5 sm:space-y-4'}">
            <div>
              <label for="auth-username-input" class="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1.5">
                ${isRegister ? 'Nome de Usuário (sem espaços ou acentos)' : 'Nome de Usuário ou E-mail'}
              </label>
              <input
                id="auth-username-input"
                type="text"
                required
                autofocus
                autocomplete="username"
                placeholder="${isRegister ? 'Ex: joaosilva' : 'Ex: joaosilva ou seuemail@gmail.com'}"
                class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            ${isRegister ? `
              <div>
                <label for="auth-email-input" class="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1.5">
                  E-mail para Login & Recuperação de Senha <span class="text-teal-600 dark:text-teal-400 font-bold">(Recomendado)</span>
                </label>
                <input
                  id="auth-email-input"
                  type="email"
                  autocomplete="email"
                  placeholder="Ex: seuemail@gmail.com"
                  class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <span class="text-[11px] text-slate-400 block mt-1">Permite recuperar o acesso por e-mail caso esqueça a senha.</span>
              </div>
            ` : ''}

            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label for="auth-pass-input" class="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                  ${isRegister ? 'Criar Senha (mín. 6 caracteres)' : 'Senha'}
                </label>
                <button
                  type="button"
                  onclick="AppActions.toggleVaultShowPass()"
                  class="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  ${UI.vaultShowPass ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
              <input
                id="auth-pass-input"
                type="${UI.vaultShowPass ? 'text' : 'password'}"
                required
                minlength="6"
                autocomplete="${isRegister ? 'new-password' : 'current-password'}"
                placeholder="••••••••"
                class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              ${!isRegister ? `
                <div class="flex justify-end mt-1.5">
                  <button
                    type="button"
                    onclick="AppActions.switchAuthMode('reset')"
                    class="text-[11px] font-extrabold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Esqueci minha senha
                  </button>
                </div>
              ` : ''}
            </div>

            ${isRegister ? `
              <div>
                <label for="auth-pass-confirm" class="block text-xs font-extrabold text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirmar Senha
                </label>
                <input
                  id="auth-pass-confirm"
                  type="${UI.vaultShowPass ? 'text' : 'password'}"
                  required
                  minlength="6"
                  autocomplete="new-password"
                  placeholder="Repita a senha criada"
                  class="w-full px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong class="text-slate-700 dark:text-slate-300">Privacidade &amp; LGPD:</strong> Seus dados financeiros ficam isolados na sua conta autenticada, com exportação livre (JSON/CSV/Vault AES-256) e opção de exclusão imediata e definitiva em <em>Minha Conta</em>.
              </div>
            ` : ''}

            <button
              type="submit"
              ${UI.vaultBusy ? 'disabled' : ''}
              class="w-full py-3.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 disabled:opacity-60 text-white font-extrabold text-sm shadow-lg shadow-teal-600/20 cursor-pointer flex items-center justify-center gap-2 transition-all"
            >
              ${
                UI.vaultBusy
                  ? `<span class="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin"></span><span>${isRegister ? 'Criando sua conta...' : 'Entrando...'}</span>`
                  : `<i data-lucide="${isRegister ? 'user-check' : 'arrow-right'}" class="w-4 h-4"></i><span>${isRegister ? 'Criar Conta e Acessar' : 'Entrar no AgiControl'}</span>`
              }
            </button>
          </form>
        `}
      </div>

      <div class="max-w-md w-full mx-auto text-center text-[11px] font-bold text-slate-400 leading-none">
        © 2026 AgiControl • v${APP_VERSION}
      </div>
    </div>
  `;
}
