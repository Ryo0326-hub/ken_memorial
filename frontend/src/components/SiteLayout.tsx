import { MessagesSquare, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Shared shell owns navigation markup only. Pages own their content and workflows. */
export function SiteLayout({ path, navigate, children }: { path: string; navigate: (path: string) => void; children: ReactNode }) {
  return (
    <div className="site-shell">
      <header className="site-header">
        <nav className="top-nav" aria-label="Primary">
          <NavLink currentPath={path} href="/" icon="/nav-icons/home.png" label="Home" onNavigate={navigate} />
          <NavLink
            currentPath={path}
            href="/submit"
            icon="/nav-icons/send-message.png"
            label="Send Message"
            onNavigate={navigate}
          />
          <NavLink
            currentPath={path}
            href="/chat"
            icon={MessagesSquare}
            label="Ask About Ken"
            onNavigate={navigate}
          />
          <NavLink
            currentPath={path}
            href="/guidelines"
            icon="/nav-icons/guidelines.png"
            label="Guidelines"
            onNavigate={navigate}
          />
          <NavLink
            currentPath={path}
            href="/admin/login"
            icon="/nav-icons/admin.png"
            label="Admin"
            onNavigate={navigate}
          />
        </nav>
      </header>

      <main>{children}</main>

      <footer className="site-footer">
        <p>For Ken, by Ryo</p>
      </footer>
    </div>
  );
}

function NavLink({
  currentPath,
  href,
  icon: Icon,
  label,
  onNavigate
}: {
  currentPath: string;
  href: string;
  icon: string | LucideIcon;
  label: string;
  onNavigate: (path: string) => void;
}) {
  const active = currentPath === href;
  return (
    <a
      href={href}
      className={active ? "nav-link active" : "nav-link"}
      aria-current={active ? "page" : undefined}
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.preventDefault();
        onNavigate(href);
      }}
    >
      {typeof Icon === "string" ? (
        <img src={Icon} alt="" className="nav-link-icon" aria-hidden="true" />
      ) : (
        <Icon className="nav-link-icon" color="#737373" aria-hidden="true" />
      )}
      <span className="sr-only">{label}</span>
    </a>
  );
}
