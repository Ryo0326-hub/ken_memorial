import { lazy, Suspense, useState } from "react";
import { useNavigation } from "@/app/navigation";
import { SiteLayout } from "@/components/SiteLayout";
import { useAdminSession } from "@/features/admin/useAdminSession";
import { ChatLoadingIndicator } from "@/features/chat/components/ChatLoadingIndicator";
import { AdminLoginPage } from "@/pages/AdminLoginPage";
import { GuidelinesPage } from "@/pages/GuidelinesPage";
import { HomePage } from "@/pages/HomePage";
import { NotFound } from "@/pages/NotFound";
import { SubmitPage } from "@/pages/SubmitPage";

// Load secondary features only when their route is opened.
const AdminDashboardPage = lazy(() =>
  import("@/pages/AdminDashboardPage").then(
    (page) => ({ default: page.AdminDashboardPage }),
    unavailableRoute,
  ),
);
const KenChatPage = lazy(() =>
  import("@/pages/KenChatPage").then(
    (page) => ({ default: page.KenChatPage }),
    unavailableRoute,
  ),
);

function unavailableRoute() {
  return { default: PageUnavailable };
}

/** A fresh page load can recover when a deployment retired an older asset. */
function PageUnavailable() {
  return (
    <div className="status">
      <p role="alert">This page couldn’t load.</p>
      <button type="button" onClick={() => window.location.reload()}>Reload page</button>
    </div>
  );
}

/** The application shell composes routes and the active admin session. */
export function App() {
  const { path, navigate } = useNavigation();
  const session = useAdminSession(navigate);
  // Keep a started conversation in the same React slot across route changes.
  // Visiting other pages before chat must not load the guide or call its API.
  const [chatStarted, setChatStarted] = useState(false);
  const chatOpen = path === "/chat";

  function renderPage() {
    switch (path) {
      case "/": return <HomePage />;
      case "/submit": return <SubmitPage />;
      case "/guidelines": return <GuidelinesPage />;
      case "/admin/login": return <AdminLoginPage onLogin={session.login} onNavigate={navigate} />;
      case "/admin":
      case "/admin/tributes":
      case "/admin/tributes/pending":
        return <AdminDashboardPage key={session.version} token={session.token} onNavigate={navigate} onLogout={session.logout} />;
      default: return <NotFound onNavigate={navigate} />;
    }
  }

  return (
    <SiteLayout path={path} navigate={navigate}>
      <Suspense fallback={chatOpen ? (
        <section className="content-panel chat-page">
          <div className="chat-heading">
            <h1 className="chat-title">Ask About Ken</h1>
          </div>
          <p className="chat-connection-status" role="status">
            <ChatLoadingIndicator label="Opening the memory guide…" />
          </p>
        </section>
      ) : <p className="status" role="status">Loading page…</p>}>
        {chatOpen || chatStarted ? (
          <KenChatPage active={chatOpen} onNavigate={navigate} onStart={() => setChatStarted(true)} />
        ) : null}
        {!chatOpen && renderPage()}
      </Suspense>
    </SiteLayout>
  );
}
