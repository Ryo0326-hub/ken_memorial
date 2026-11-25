import type { ReactNode } from "react";

/** Shared shell owns navigation markup only. Pages own their content and workflows. */
export function SiteLayout({ path, navigate, children }: { path: string; navigate: (path: string) => void; children: ReactNode }) {
  return (
    <div className="site-shell">
      <header className="site-header">
        <nav className="top-nav" aria-label="Primary">
          <NavLink currentPath={path} href="/" iconSrc="/nav-icons/home.png" label="Home" onNavigate={navigate} />
          <NavLink
            currentPath={path}
            href="/submit"
            iconSrc="/nav-icons/send-message.png"
            label="Send Message"
            onNavigate={navigate}
          />
          <NavLink
            currentPath={path}
            href="/chat"
            iconSrc="/nav-icons/chat.png"
            label="Ask About Ken"
            onNavigate={navigate}
          />
          <NavLink
            currentPath={path}
            href="/guidelines"
            iconSrc="/nav-icons/guidelines.png"
            label="Guidelines"
            onNavigate={navigate}
          />
          <NavLink
            currentPath={path}
            href="/admin/login"
            iconSrc="/nav-icons/admin.png"
            label="Admin"
            onNavigate={navigate}
          />
        </nav>
      </header>

      <main>{children}</main>

      <footer className="site-footer">
        <p>Built by Ryo (Codex)</p>
      </footer>
    </div>
  );
}

function NavLink({
  currentPath,
  href,
  iconSrc,
  label,
  onNavigate
}: {
  currentPath: string;
  href: string;
  iconSrc: string;
  label: string;
  onNavigate: (path: string) => void;
}) {
  const active = currentPath === href;
  return (
    <a
      href={href}
      className={active ? "nav-link active" : "nav-link"}
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.preventDefault();
        onNavigate(href);
      }}
    >
      <img src={iconSrc} alt="" className="nav-link-icon" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </a>
  );
}
