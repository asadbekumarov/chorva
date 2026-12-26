import { useAuth } from '../app/auth-context';
import { BrandMark } from './BrandMark';
import { ErrorBanner } from './ErrorBanner';
import { SearchIcon, SendIcon, ShieldIcon } from './icons';

const FEATURES = [
  {
    icon: ShieldIcon,
    title: "Har bir e'lon moderatsiyadan o'tadi",
    description: "Ishonchli savdo uchun e'lonlar moderatorlar tomonidan tekshiriladi.",
  },
  {
    icon: SearchIcon,
    title: 'Qulay qidiruv va filtrlar',
    description: "Kategoriya, jins, hudud va narx bo'yicha kerakli chorvani tez toping.",
  },
  {
    icon: SendIcon,
    title: 'Telegram orqali tezkor aloqa',
    description: "Sotuvchi bilan bevosita Telegram orqali bog'lanib, narxni kelishing.",
  },
] as const;

/**
 * Welcome and sign-in screen for visitors without Telegram initData (for
 * example, when the UI is opened in a regular browser during development).
 */
export function AuthScreen() {
  const auth = useAuth();

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div
        className="pointer-events-none absolute -left-24 -top-28 size-80 rounded-full bg-app-accent/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-24 top-56 size-72 rounded-full bg-app-warning-bg blur-3xl"
        aria-hidden="true"
      />

      <main className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3">
          <BrandMark className="size-12 drop-shadow-sm" />
          <div>
            <p className="text-xl font-extrabold leading-tight tracking-tight text-app-text">
              ChorvaBozor
            </p>
            <p className="text-xs font-medium text-app-hint">Chorva va parranda bozori</p>
          </div>
        </div>

        <section className="mt-9">
          <span className="badge bg-app-success-bg text-app-success-fg">
            <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
            Telegram Mini App
          </span>
          <h1 className="mt-4 text-[2rem] font-extrabold leading-[1.12] tracking-tight text-app-text sm:text-[2.5rem]">
            Chorvangizni <span className="text-app-link">ishonchli</span> xaridorga soting
          </h1>
          <p className="mt-3 text-[0.9375rem] leading-relaxed text-app-hint">
            E&apos;lon bering, moderatsiyadan o&apos;tkazing va minglab xaridorlarga yeting —
            barchasi bitta qulay ilovada.
          </p>
        </section>

        <ul className="mt-7 flex flex-col gap-2.5">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <li key={feature.title} className="card flex items-start gap-3 px-3.5 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-app-success-bg text-app-success-fg">
                  <Icon className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-snug text-app-text">
                    {feature.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-app-hint">
                    {feature.description}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-auto pt-8">
          {auth.error !== null && auth.error !== '' && (
            <ErrorBanner message={auth.error} className="mb-3" />
          )}

          <button
            type="button"
            className="btn btn-primary btn-lg btn-block"
            onClick={() => {
              void auth.attemptLogin();
            }}
          >
            <SendIcon className="size-5" />
            Telegram orqali kirish
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-block mt-2.5"
            onClick={auth.continueAsGuest}
          >
            Mehmon sifatida ko&apos;rish
          </button>
          <p className="mt-4 text-center text-xs leading-relaxed text-app-hint">
            Kirish Telegram ma&apos;lumotlaringiz orqali xavfsiz amalga oshiriladi. Mehmon sifatida
            faqat e&apos;lonlarni ko&apos;rishingiz mumkin.
          </p>
        </div>
      </main>
    </div>
  );
}
