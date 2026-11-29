import { ParticleButton } from "@/components/ui/particle-button";
import { NoteStylePicker } from "@/features/tributes/components/NoteStylePicker";
import { PhotoUploadField } from "@/features/tributes/components/PhotoUploadField";
import { useSubmission } from "@/features/tributes/useSubmission";
import { toStickyNoteStyle } from "@/features/tributes/noteStyles";
import type { DisplayMode } from "@/features/tributes/types";

export function SubmitPage() {
  const { form, setForm, submitting, error, success, clearPhoto, handleImageSelection, handleSubmit } = useSubmission();

  return (
    <section className="content-panel reveal">
      <div className="section-head">
        <h2>Leave a Message</h2>
      </div>

      <form className="tribute-form" onSubmit={handleSubmit}>
        <div className="field-grid submission-heading-grid">
          <label className="submission-title-field">
            Title (Optional)
            <input
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              maxLength={140}
              placeholder="Optional title"
            />
          </label>

          <label className="submission-display-preference-field">
            Display Preference
            <select
              value={form.display_mode}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, display_mode: event.target.value as DisplayMode }))
              }
            >
              <option value="named">Show my name publicly</option>
              <option value="anonymous">Post publicly as Anonymous</option>
            </select>
          </label>

          {form.display_mode === "named" && (
            <label className="submission-display-name-field">
              Display Name
              <input
                value={form.submitted_name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, submitted_name: event.target.value }))
                }
                maxLength={100}
                required
                placeholder="Your name"
              />
            </label>
          )}
        </div>

        <NoteStylePicker color={form.sticky_note_color} penStyle={form.pen_style}
          onColor={color => setForm(prev => ({ ...prev, sticky_note_color: color }))}
          onPen={pen => setForm(prev => ({ ...prev, pen_style: pen }))} />

        <label>
          Message
          <textarea
            className={`tribute-message-input note-${form.sticky_note_color} pen-${form.pen_style}`}
            style={toStickyNoteStyle(form.sticky_note_color)}
            value={form.content}
            onChange={(event) => setForm((prev) => ({ ...prev, content: event.target.value }))}
            minLength={10}
            maxLength={1500}
            required
            placeholder="Anything…"
          />
          <span className="character-count">{form.content.length} / 1,500</span>
        </label>

        <PhotoUploadField imageUrl={form.image_data_url} imageName={form.image_name} onSelect={handleImageSelection} onClear={clearPhoto} />

        <div className="ai-consent-card">
          <label className="checkbox-row ai-consent-checkbox">
            <input
              type="checkbox"
              checked={form.ai_consent}
              onChange={(event) => setForm((prev) => ({ ...prev, ai_consent: event.target.checked }))}
            />
            <span>
              <strong>Optional: allow AI question-and-answer use</strong>
              Allow this tribute, if approved, to help answer questions about Ken. It may be
              processed by OpenAI and quoted in short source snippets.
            </span>
          </label>
        </div>

        <div className="privacy-note">
          <h3>Privacy Notice</h3>
          <p>
            You may show your name or post anonymously. Anonymous tributes appear publicly as
            Anonymous. All submissions may be reviewed before publication. AI use requires the
            separate optional permission above and an additional admin review.
          </p>
        </div>

        <div className="submit-action-wrap">
          <ParticleButton
            type="submit"
            disabled={submitting}
            variant="soft"
            size="lg"
            aria-label={submitting ? "Submitting tribute" : "Submit tribute"}
            className={`action-button action-button--submit${submitting ? " action-button--submit-busy" : ""}`}
            icon={<img src="/action-icons/submit.png" alt="Submit tribute" className="action-button__icon action-button__icon--submit" />}
          />
        </div>

        {error && <p className="status error">{error}</p>}
        {success && <p className="status success">{success}</p>}
      </form>
    </section>
  );
}
