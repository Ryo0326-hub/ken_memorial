import { useEffect, useRef, useState, type FormEvent } from "react";
import { submitTribute } from "./api";
import { fileToDataUrl, validateImage } from "./imageFiles";
import { writeTributeStyleOverride } from "./stylePreferences";
import type { DisplayMode, WallNoteColor, WallPenStyle } from "./types";

type SubmissionFormState = {
  title: string;
  content: string;
  display_mode: DisplayMode;
  submitted_name: string;
  image_data_url: string | null;
  image_name: string;
  sticky_note_color: WallNoteColor;
  pen_style: WallPenStyle;
  ai_consent: boolean;
};
const INITIAL_FORM: SubmissionFormState = {
  title: "", content: "", display_mode: "named", submitted_name: "", image_data_url: null,
  image_name: "", sticky_note_color: "mint", pen_style: "classic", ai_consent: false,
};

/** Own the submission draft, selected photo and write lifecycle; no presentation markup. */
export function useSubmission() {
  const [form, setForm] = useState<SubmissionFormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const pending = useRef(false);
  const imageRevision = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; imageRevision.current++; };
  }, []);

  function clearPhoto() {
    imageRevision.current++;
    setForm(prev => ({ ...prev, image_data_url: null, image_name: "" }));
  }

  async function handleImageSelection(file: File | null) {
    if (!file) { clearPhoto(); return; }
    const revision = ++imageRevision.current;
    const validation = validateImage(file);
    if (validation) { setError(validation); return; }
    try {
      const dataUrl = await fileToDataUrl(file);
      if (revision !== imageRevision.current) return;
      setForm(prev => ({ ...prev, image_data_url: dataUrl, image_name: file.name }));
      setError("");
    } catch (failure) {
      if (revision === imageRevision.current) setError(failure instanceof Error ? failure.message : "Unable to process image");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    setError("");
    setSuccess("");
    if (form.display_mode === "named" && !form.submitted_name.trim()) {
      setError("Please enter your name or choose anonymous.");
      return;
    }
    pending.current = true;
    setSubmitting(true);
    try {
      const created = await submitTribute({
        type: "message", title: form.title.trim() || null, content: form.content,
        display_mode: form.display_mode,
        submitted_name: form.display_mode === "anonymous" ? null : form.submitted_name.trim(),
        image_data_url: form.image_data_url, sticky_note_color: form.sticky_note_color,
        pen_style: form.pen_style, paper_theme: "plain", decorations: [], ai_consent: form.ai_consent,
      });
      if (created.id) writeTributeStyleOverride(created.id, form.sticky_note_color, form.pen_style);
      if (!mounted.current) return;
      imageRevision.current++;
      setForm(INITIAL_FORM);
      setSuccess("Thank you. Your tribute has been submitted and is awaiting moderation.");
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : "Unexpected error");
    } finally {
      pending.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }
  return { form, setForm, submitting, error, success, clearPhoto, handleImageSelection, handleSubmit };
}
