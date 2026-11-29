import { House } from "lucide-react";
import { ParticleButton } from "@/components/ui/particle-button";

export function NotFound({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <section className="content-panel reveal">
      <h2>Page Not Found</h2>
      <p>The page you requested does not exist.</p>
      <ParticleButton
        onClick={() => onNavigate("/")}
        type="button"
        variant="default"
        icon={<House className="particle-button__svg" />}
      >
        Return Home
      </ParticleButton>
    </section>
  );
}
