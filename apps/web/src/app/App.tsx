import { useEffect, type ReactNode } from 'react';

import { AuthScreen } from '../components/AuthScreen';
import { BottomNav } from '../components/BottomNav';
import { SplashScreen } from '../components/SplashScreen';
import { CreateListingPage } from '../pages/CreateListingPage';
import { FeedPage } from '../pages/FeedPage';
import { ListingDetailPage } from '../pages/ListingDetailPage';
import { ModerationPage } from '../pages/ModerationPage';
import { MyListingsPage } from '../pages/MyListingsPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { AuthProvider } from './AuthProvider';
import { RouterProvider } from './RouterProvider';
import { ToastProvider } from './ToastProvider';
import { useAuth } from './auth-context';
import { useRouter } from './router-context';
import { matchRoute } from './routes';

function AppContent() {
  const auth = useAuth();
  const { pathname, searchParams, navigate } = useRouter();
  const route = matchRoute(pathname);

  // Bot moderation notifications open the Mini App with `?moderation=<listingId>`.
  // Staff sessions are forwarded to the moderation queue with the row highlighted.
  const moderationDeepLink = searchParams.get('moderation');
  const isStaff = auth.isStaff;

  useEffect(() => {
    if (moderationDeepLink === null || moderationDeepLink === '') {
      return;
    }
    if (route.name === 'moderation' || !isStaff) {
      return;
    }
    navigate(`/moderation?listing=${encodeURIComponent(moderationDeepLink)}`, { replace: true });
  }, [moderationDeepLink, route.name, isStaff, navigate]);

  if (auth.status === 'checking') {
    return <SplashScreen />;
  }

  if (auth.status === 'unauthenticated' && !auth.isGuest) {
    return <AuthScreen />;
  }

  let content: ReactNode;
  switch (route.name) {
    case 'feed':
      content = <FeedPage />;
      break;
    case 'detail':
      content = <ListingDetailPage key={route.id} listingId={route.id} />;
      break;
    case 'create':
      content = <CreateListingPage />;
      break;
    case 'mine':
      content = <MyListingsPage />;
      break;
    case 'moderation':
      content = <ModerationPage />;
      break;
    case 'not-found':
      content = <NotFoundPage />;
      break;
  }

  return (
    <div className="min-h-dvh bg-app-bg text-app-text">
      <main className="mx-auto min-h-dvh w-full max-w-4xl pb-[calc(5.25rem+env(safe-area-inset-bottom))]">
        {content}
      </main>
      <BottomNav />
    </div>
  );
}

/** Root component: global providers, auth gate, splash and route switch. */
export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <RouterProvider>
          <AppContent />
        </RouterProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
