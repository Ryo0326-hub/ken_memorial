import { ParticleButton } from "@/components/ui/particle-button";
import type { FeedbackDto } from "../types";

export function FeedbackQueue({ feedback, saving, resolveFeedback }: { feedback: FeedbackDto[]; saving: boolean; resolveFeedback: (item: FeedbackDto) => void }) {
  return (

    <section className="admin-ai-card">
      <h3>Feedback queue</h3>
      <div className="feedback-queue">
        {feedback.map((item) => (
          <article key={item.id} className={item.reviewed_at ? "reviewed" : ""}>
            <div><strong>{item.rating.replace("_", " ")}</strong><span>Profile v{item.persona_version}</span></div>
            {item.comment ? <p>{item.comment}</p> : <p className="privacy-caption">No comment supplied.</p>}
            <small>{new Date(item.created_at).toLocaleString()} · {item.source_tribute_ids.length} sources</small>
            {!item.reviewed_at ? <ParticleButton type="button" size="sm" variant="soft" disabled={saving} onClick={() => resolveFeedback(item)}>Mark reviewed</ParticleButton> : <span className="persona-status persona-status--active">reviewed</span>}
          </article>
        ))}
        {feedback.length === 0 ? <p className="empty">No feedback yet.</p> : null}
      </div>
    </section>
  );
}
