import { useAuth } from '../app/auth-context';
import { LoginRequired } from '../components/LoginRequired';
import { PageHeader } from '../components/PageHeader';
import { CreateListingForm } from '../features/listings/CreateListingForm';

/** Create-listing screen, gated behind a verified Telegram session. */
export function CreateListingPage() {
  const auth = useAuth();
  const token = auth.isAuthenticated ? auth.token : null;

  return (
    <div className="animate-fade-in">
      <PageHeader title="Yangi e'lon" subtitle="Moderatsiyaga yuboriladi" />
      <div className="mx-auto w-full max-w-2xl px-4 py-4 sm:px-6 sm:py-5">
        {token !== null ? (
          <CreateListingForm token={token} />
        ) : (
          <LoginRequired
            title="E'lon qo'shish uchun kiring"
            description="Yangi e'lon joylashtirish va uni moderatsiyaga yuborish uchun Telegram hisobingiz orqali kiring."
          />
        )}
      </div>
    </div>
  );
}
