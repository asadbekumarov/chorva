import { BrandMark } from './BrandMark';
import { Spinner } from './Spinner';

/** Full-screen loader shown while Telegram initData is verified. */
export function SplashScreen() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <div className="relative">
        <div
          className="absolute -inset-5 rounded-full bg-app-accent/15 blur-2xl"
          aria-hidden="true"
        />
        <BrandMark className="relative size-20 animate-pulse drop-shadow-lg" />
      </div>
      <div>
        <p className="text-2xl font-extrabold tracking-tight text-app-text">ChorvaBozor</p>
        <p className="mt-2 flex items-center justify-center gap-2 text-sm font-medium text-app-hint">
          <Spinner className="size-4" />
          Hisobingiz tekshirilmoqda...
        </p>
      </div>
    </div>
  );
}
