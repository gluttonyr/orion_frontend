import { useState, type FormEvent } from "react";
import { errorText } from "./DeliveryUi";
import { toast } from "./ui/sonner";

/** L'administration donne un nouveau mot de passe à un gestionnaire. */
export function ManagerPasswordForm({ name, onSave, onClose }: { name: string; onSave: (password: string) => Promise<unknown>; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await onSave(password);
      toast.success(`Mot de passe changé. Communiquez-le à ${name}.`);
      onClose();
    } catch (reason) { setError(errorText(reason, "Changement impossible.")); setSaving(false); }
  };
  return <form className="dl-password-form" onSubmit={submit}>
    <label>Nouveau mot de passe<input type="text" autoComplete="new-password" autoFocus required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8 caractères minimum" /></label>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    <div><button type="button" className="button button-quiet" disabled={saving} onClick={onClose}>Annuler</button><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</button></div>
  </form>;
}
