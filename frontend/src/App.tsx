import { useNavigation } from "@/app/navigation";
import { SiteLayout } from "@/components/SiteLayout";
import { useAdminSession } from "@/features/admin/useAdminSession";
import { AdminDashboardPage } from "@/pages/AdminDashboardPage";
import { AdminLoginPage } from "@/pages/AdminLoginPage";
import { GuidelinesPage } from "@/pages/GuidelinesPage";
import { HomePage } from "@/pages/HomePage";
import { KenChatPage } from "@/pages/KenChatPage";
import { NotFound } from "@/pages/NotFound";
import { SubmitPage } from "@/pages/SubmitPage";

/** The application shell composes routes and the active admin session. */
export function App() {
  const { path, navigate } = useNavigation();
  const session = useAdminSession(navigate);

  function renderPage() {
    switch (path) {
      case "/": return <HomePage />;
      case "/submit": return <SubmitPage />;
      case "/chat": return <KenChatPage onNavigate={navigate} />;
      case "/guidelines": return <GuidelinesPage />;
      case "/admin/login": return <AdminLoginPage onLogin={session.login} onNavigate={navigate} />;
      case "/admin":
      case "/admin/tributes":
      case "/admin/tributes/pending":
        return <AdminDashboardPage key={session.version} token={session.token} onNavigate={navigate} onLogout={session.logout} />;
      default: return <NotFound onNavigate={navigate} />;
    }
  }

  return <SiteLayout path={path} navigate={navigate}>{renderPage()}</SiteLayout>;
}
