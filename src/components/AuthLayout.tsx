import { useState, type ReactNode } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

const AUTH_IMAGE_PATH = '/src/assets/images/auth_fintech_studio_1796134017514.jpg';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 grid lg:grid-cols-2 items-stretch">
      {/* Left Form Column */}
      <div className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            MoneyWise
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre'}
            className="p-2.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-8">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {title}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Gestion de budget personnel · Chiffrement de session et export sécurisé
        </p>
      </div>

      {/* Right Editorial Showcase Column */}
      <div className="hidden lg:block relative overflow-hidden bg-slate-900">
        {!imgFailed ? (
          <img
            src={AUTH_IMAGE_PATH}
            alt="Espace de travail financier calme avec carnet de comptes"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
        <div className="absolute bottom-12 left-12 right-12 max-w-lg text-white">
          <p className="font-display text-2xl font-semibold leading-snug text-balance">
            Visualisez chaque euro, anticipez vos échéances et pilotez votre épargne avec sérénité.
          </p>
          <p className="mt-3 text-sm text-slate-200 leading-relaxed">
            Catégories personnalisées, suivi mensuel automatique, alertes de dépassement et rapports PDF ou Excel en un clic.
          </p>
        </div>
      </div>
    </div>
  );
}
