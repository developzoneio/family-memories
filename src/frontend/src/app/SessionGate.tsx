import { useEffect, useState } from 'react';
import {
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigate,
} from 'react-router';

import { AppShell } from '@/components/layout/AppShell';
import { UploadActivity } from '@/features/photos/upload-activity';
import {
  Account,
  ConnectionProblemPage,
  LoadingPage,
  useSession,
} from '@/features/session';

/** Shows the app only to someone the API knows (SPEC-004 T4-301). Every page receives the session from here. */
export function SessionGate() {
  const { data: session, isError, isFetching, refetch } = useSession();
  const [isUploading, setIsUploading] = useState(false);
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const isSignedIn = session !== undefined && session !== null;

  // The code of a link must not stay in the address, however the person came in (FR-411)
  useEffect(() => {
    if (isSignedIn === true && hash !== '') {
      void navigate({ pathname, search }, { replace: true });
    }
  }, [isSignedIn, hash, pathname, search, navigate]);

  if (session === undefined) {
    return isError === true ? (
      <ConnectionProblemPage
        isRetrying={isFetching}
        onRetry={() => void refetch({ cancelRefetch: false })}
      />
    ) : (
      <LoadingPage />
    );
  }

  if (session === null) {
    return <Outlet context={session} />;
  }

  return (
    <UploadActivity value={setIsUploading}>
      <AppShell
        isAdmin={session.role === 'Admin'}
        userName={session.name}
        account={<Account name={session.name} isUploading={isUploading} />}
      >
        <Outlet context={session} />
      </AppShell>
      {/* Going back to a list returns to the place where the person left it (plan §7) */}
      <ScrollRestoration />
    </UploadActivity>
  );
}
