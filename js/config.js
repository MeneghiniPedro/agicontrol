// ============================================================================
// AgiControl v1.2.0 — Configuração Firebase, Constantes, Temas & Catálogo
// ============================================================================

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyA_yuv4ln0in-0ACvEOr7yEObnewNGZZ5c",
  authDomain: "gestao-emprestimos-7b916.firebaseapp.com",
  projectId: "gestao-emprestimos-7b916",
  storageBucket: "gestao-emprestimos-7b916.firebasestorage.app",
  messagingSenderId: "1024408438761",
  appId: "1:1024408438761:web:cb9487792800f1814fed78",
  measurementId: "G-PDT055NX13"
};

export const APP_VERSION = '1.2.0';
export const USERNAME_INTERNAL_DOMAIN = '@usuarios.gestaoemprestimos.app';
export const LOCAL_USER_CACHE_PREFIX = 'gestao_emp_fb_cache_v10_';
export const WELCOME_LOCAL_PREFIX = 'agicontrol_welcome_dismissed_v19_';
export const THEME_LOCAL_KEY = 'agicontrol_theme_pref_v1';
export const DEFAULT_PAGE_LIMIT = 100;
export const PBKDF2_ITERATIONS = 150000;

export function loadInitialThemePreference() {
  try {
    const saved = localStorage.getItem(THEME_LOCAL_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch (ignore) {}
  return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}
export const FIRESTORE_INLINE_MAX_CHARS = 700000; // Particionamento automático em chunks acima de ~700 KB
export const FIRESTORE_CHUNK_SIZE_CHARS = 650000;

export const COLOR_THEMES = {
  blue: {
    name: 'Azul Executivo',
    hex: '#2563eb',
    darkHex: '#60a5fa',
    badge: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
    dot: 'bg-blue-500',
    avatar: 'from-blue-600 to-indigo-600'
  },
  teal: {
    name: 'Teal / Petróleo',
    hex: '#0d9488',
    darkHex: '#2dd4bf',
    badge: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
    dot: 'bg-teal-500',
    avatar: 'from-teal-600 to-emerald-600'
  },
  indigo: {
    name: 'Índigo',
    hex: '#4f46e5',
    darkHex: '#818cf8',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70',
    dot: 'bg-indigo-500',
    avatar: 'from-indigo-600 to-violet-600'
  },
  emerald: {
    name: 'Esmeralda',
    hex: '#059669',
    darkHex: '#34d399',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
    dot: 'bg-emerald-500',
    avatar: 'from-emerald-600 to-teal-600'
  },
  amber: {
    name: 'Âmbar / Ouro',
    hex: '#d97706',
    darkHex: '#fbbf24',
    badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70',
    dot: 'bg-amber-500',
    avatar: 'from-amber-500 to-orange-600'
  },
  rose: {
    name: 'Coral / Rosa',
    hex: '#e11d48',
    darkHex: '#fb7185',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
    dot: 'bg-rose-500',
    avatar: 'from-rose-600 to-pink-600'
  },
  purple: {
    name: 'Roxo / Violeta',
    hex: '#7c3aed',
    darkHex: '#a78bfa',
    badge: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800/70',
    dot: 'bg-purple-500',
    avatar: 'from-purple-600 to-violet-600'
  },
  slate: {
    name: 'Cinza Neutro',
    hex: '#475569',
    darkHex: '#94a3b8',
    badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dot: 'bg-slate-500',
    avatar: 'from-slate-600 to-slate-800'
  }
};

// ============================================================================
// ESTADO INICIAL LIMPO (ZERO DADOS PESSOAIS NO CÓDIGO-FONTE PÚBLICO)
// Dados sincronizados por usuário autenticado no Cloud Firestore (Security Rules)
// e suporte nativo a backups locais criptografados com AES-256-GCM (.vault.json).
// ============================================================================
export function renderAgiControlLogoSVG(sizeClasses = 'w-9 h-9') {
  return `
    <div class="${sizeClasses} rounded-full bg-slate-800 dark:bg-slate-950 p-0.5 shadow-sm ring-1 ring-slate-300/80 dark:ring-slate-700 shrink-0 flex items-center justify-center overflow-hidden">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" class="w-full h-full" aria-label="AgiControl">
        <circle cx="50" cy="50" r="48" fill="#DCE0E5" />
        <path d="M36.5 13.5 L50 17 L63.5 13.5 L69.5 32.5 H30.5 Z" fill="#262A30" />
        <path d="M13.5 41.5 C30 34 70 34 86.5 41.5 C70 39.8 30 39.8 13.5 41.5 Z" fill="#262A30" />
        <path d="M28.5 48.5 H71.5 V55.2 C71.5 60 68.5 62.5 63 62.5 H57.2 C53.6 62.5 52.5 59.8 52 56.2 C51.7 54 48.3 54 48 56.2 C47.5 59.8 46.4 62.5 42.8 62.5 H37 C31.5 62.5 28.5 60 28.5 55.2 Z" fill="#262A30" />
        <path fill-rule="evenodd" clip-rule="evenodd" d="M50 67.2 C58.8 67.2 63 72.2 63 78.8 C63 85 58 88.2 50 88.2 C42 88.2 37 85 37 78.8 C37 72.2 41.2 67.2 50 67.2 Z M43 74.8 C43 73.2 57 73.2 57 74.8 V79.5 C57 81.2 54.4 81.2 54 79.2 C53.7 77.6 46.3 77.6 46 79.2 C45.6 81.2 43 81.2 43 79.5 Z" fill="#262A30" />
      </svg>
    </div>
  `;
}

export const FIN_WIDGET_CATALOG = {
  monthly_forecast: {
    type: 'monthly_forecast',
    title: 'Previsão do Mês (Receitas vs. Gastos Previstos)',
    desc: 'Projeta se o mês tende a fechar no verde ou no vermelho somando realizados com receitas e gastos fixos ainda pendentes.'
  },
  month_balance: {
    type: 'month_balance',
    title: 'Resumo do Mês (Positivo / Negativo)',
    desc: 'Mostra entradas, saídas, taxa de economia e se você fechou o mês no positivo ou no negativo.'
  },
  income_pie: {
    type: 'income_pie',
    title: 'Receitas do Mês por Categoria (Pizza)',
    desc: 'Gráfico de pizza com a distribuição percentual das entradas realizadas no mês.'
  },
  expense_pie: {
    type: 'expense_pie',
    title: 'Despesas do Mês por Categoria (Pizza)',
    desc: 'Gráfico de pizza com a distribuição percentual das saídas realizadas no mês.'
  },
  cashflow_bar: {
    type: 'cashflow_bar',
    title: 'Fluxo de Caixa Mensal',
    desc: 'Comparativo histórico mês a mês de Entradas vs. Saídas e resultado líquido.'
  },
  networth_line: {
    type: 'networth_line',
    title: 'Evolução de Patrimônio',
    desc: 'Curva de evolução do saldo acumulado das contas respeitando a data do saldo inicial.'
  },
  budget_progress: {
    type: 'budget_progress',
    title: 'Termômetro do Orçamento Mensal',
    desc: 'Acompanhamento rápido das categorias com limite definido no mês selecionado.'
  },
  fixed_commitment: {
    type: 'fixed_commitment',
    title: 'Comprometimento com Gastos Fixos',
    desc: 'Peso dos gastos fixos ("sem fazer nada") frente às receitas do mês.'
  }
};
