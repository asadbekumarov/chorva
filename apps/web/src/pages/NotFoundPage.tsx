import { Link } from '../app/Link';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { HomeIcon, SearchIcon } from '../components/icons';

/** Fallback screen for unknown paths or broken deep links. */
export function NotFoundPage() {
  return (
    <div className="animate-fade-in">
      <PageHeader title="Sahifa topilmadi" subtitle="404" />
      <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="card">
          <EmptyState
            icon={<SearchIcon />}
            title="Bunday sahifa mavjud emas"
            description="Havola noto'g'ri bo'lishi yoki sahifa ko'chirilgan bo'lishi mumkin. Bosh sahifaga qaytib, e'lonlarni ko'rib chiqing."
            action={
              <Link to="/" className="btn btn-primary btn-sm">
                <HomeIcon className="size-4" />
                Bosh sahifa
              </Link>
            }
          />
        </div>
      </div>
    </div>
  );
}
