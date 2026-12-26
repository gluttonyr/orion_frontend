import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, BriefcaseBusiness, ChevronDown, Eye, EyeOff, Headphones, ShieldCheck, Store, Truck, X } from "lucide-react";
import { toast } from "../components/ui/sonner";
import { formatCfa, getSellingPrice, useOrion, type UserRole } from "../OrionContext";
import { countryCallingCodes, countryFlagImageUrl, countryIso } from "../lib/country-calling-codes";
import { cleanLocalNumber, normalizePhone, phoneExample } from "../lib/phone";
import { OrionBrand } from "../components/OrionBrand";
import "../password-reset.css";


type RegistrationFields = {
  nom: string;
  prenom: string;
  contact: string;
  confirmPassword: string;
};

export function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register: registerUser, products } = useOrion();
  // Vraies photos du catalogue pour le panneau de gauche
  const showcase = products.filter((product) => product.image).slice(0, 4);
  const authState = location.state as { from?: string; role?: UserRole } | null;
  const [role, setRole] = useState<UserRole | null>(register ? null : authState?.role ?? "UTILISATEUR");
  const [registrationStep, setRegistrationStep] = useState<1 | 2>(1);
  const [countryDialCode, setCountryDialCode] = useState("+228");
  const [countryDropdownOpen, setCountryDropdownOpen] = useState(false);
  const countryDropdownRef = useRef<HTMLSpanElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fields, setFields] = useState<RegistrationFields>({ nom: "", prenom: "", contact: "", confirmPassword: "" });
  const destination = authState?.from ?? "/dashboard";

  const phone = normalizePhone(fields.contact, countryDialCode);
  const example = phoneExample(countryIso(countryDialCode));
  const countryName = countryCallingCodes.find((country) => country.dialCode === countryDialCode)?.name;
  const phoneMessage = `Ce numéro n’est pas valide (${countryName}).${example ? ` Exemple : ${example}` : ""}`;
  const switchState = authState?.from ? { from: authState.from } : undefined;

  const updateField = (field: keyof RegistrationFields, value: string): void => {
    setFields((current) => ({ ...current, [field]: value }));
  };

  useEffect(() => {
    if (!countryDropdownOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!countryDropdownRef.current?.contains(event.target as Node)) setCountryDropdownOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [countryDropdownOpen]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError("");

    if (register && !phone) {
      setPhoneTouched(true);
      phoneInputRef.current?.focus();
      return;
    }

    if (register && password.length < 8) {
      const message = "Le mot de passe doit contenir au moins 8 caractères.";
      setError(message);
      toast.error(message);
      return;
    }

    if (register && password !== fields.confirmPassword) {
      const message = "Les mots de passe ne correspondent pas.";
      setError(message);
      toast.error(message);
      return;
    }

    if (register && registrationStep === 1) {
      setRegistrationStep(2);
      return;
    }
    if (register && !role) {
      const message = "Choisissez le profil qui correspond à votre projet.";
      setError(message);
      toast.error(message);
      return;
    }

    setIsSubmitting(true);
    try {
      if (register) {
        await registerUser({
          email,
          password,
          role: role!,
          nom: fields.nom,
          prenom: fields.prenom,
          contact: phone!,
          indicatifPays: countryDialCode,
        });
        toast.success("Inscription réussie.");
      } else {
        await login(email, password, role ?? "UTILISATEUR");
        toast.success("Connexion réussie.");
      }
      navigate(authState?.from ?? (role === "COMMERCANT" ? "/store-selection" : destination));
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "Impossible de poursuivre la demande.";
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const passwordField = (label: string, value: string, onChange: (value: string) => void, visible: boolean, toggle: () => void) => (
    <label>{label}<span className="auth-password-control"><input required type={visible ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} placeholder={label.startsWith("Confirmer") ? "Retapez le mot de passe" : register ? "8 caractères minimum" : "Votre mot de passe"} /><button type="button" aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} onClick={toggle}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
  );

  return <main className="auth-shell">
    <div className={`auth-visual ${register ? "is-register" : "is-login"}`}>
      <OrionBrand tone="light" />
      {register ? <>
        <h1>Rejoignez le marché d’ici.</h1>
        <ol className="auth-steps">
          <li><strong>Créez votre compte</strong><span>Nom, téléphone et mot de passe.</span></li>
          <li><strong>Choisissez votre profil</strong><span>Commerçant ou jeune entrepreneur.</span></li>
          <li><strong>Vendez, achetez, travaillez</strong><span>Paiement et retraits par Mobile Money.</span></li>
        </ol>
        {showcase.length === 4 ? <div className="auth-thumbs" aria-hidden="true">{showcase.map((product) => <img src={product.image} alt="" key={product.id} />)}<span>Déjà en vente sur Orion</span></div> : null}
      </> : <>
        <h1>Le marché d’ici, en ligne.</h1>
        <p>Achetez, vendez ou trouvez une mission. Paiement et retraits par Mobile Money.</p>
        {showcase.length >= 3 ? <div className="auth-fan" aria-hidden="true">{showcase.slice(0, 3).map((product, index) => <figure className={`auth-fan-card auth-fan-${index + 1}`} key={product.id}><img src={product.image} alt="" /><figcaption><span>{product.name}</span><strong className="market-tag">{formatCfa(getSellingPrice(product))}</strong></figcaption></figure>)}</div> : null}
      </>}
      <ul className="auth-trust"><li><ShieldCheck size={17} aria-hidden="true" /> Argent protégé</li><li><Truck size={17} aria-hidden="true" /> Remise par code QR</li><li><Headphones size={17} aria-hidden="true" /> Service client 7j/7</li></ul>
    </div>
    <div className="auth-form-side"><header className="auth-form-header"><Link to="/" className="auth-close" aria-label="Fermer"><X size={19} /></Link></header><div className="auth-form-wrap">
      <nav className="auth-tabs" aria-label="Connexion ou inscription">
        <Link to="/login" state={switchState} aria-current={register ? undefined : "page"}>Se connecter</Link>
        <Link to="/register" state={switchState} aria-current={register ? "page" : undefined}>Créer un compte</Link>
      </nav>
      {register ? <span className="public-kicker">{registrationStep === 1 ? "Étape 1 sur 2 · vos informations" : "Étape 2 sur 2 · votre projet"}</span> : null}<h1>{register ? registrationStep === 1 ? "Créer votre espace." : "Bienvenue sur Orion." : "Ravi de vous revoir."}</h1><p>{register ? registrationStep === 1 ? "Renseignez vos informations de compte pour continuer." : "Choisissez ce que vous souhaitez faire sur Orion pour finaliser votre inscription." : "Connectez-vous pour retrouver vos boutiques, vos messages et vos opportunités."}</p>
      <form onSubmit={submit}>
        {register && registrationStep === 1 ? <>
          <div className="auth-registration-fields">
            <label>Nom<input required value={fields.nom} onChange={(event) => updateField("nom", event.target.value)} placeholder="Votre nom" /></label>
            <label>Prénom<input required value={fields.prenom} onChange={(event) => updateField("prenom", event.target.value)} placeholder="Votre prénom" /></label>
            <label>Adresse e-mail<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="vous@exemple.com" /></label>
            <label>Téléphone<span className="auth-phone-control"><span className="auth-phone-country" ref={countryDropdownRef}><button type="button" className="auth-phone-country-display" aria-label={`Choisir le pays, indicatif actuel ${countryDialCode}`} aria-expanded={countryDropdownOpen} onClick={() => setCountryDropdownOpen((open) => !open)}>{countryFlagImageUrl(countryDialCode) ? <img src={countryFlagImageUrl(countryDialCode)} alt="" /> : null}<span>{countryDialCode}</span><ChevronDown size={13} /></button>{countryDropdownOpen ? <span className="auth-country-options" role="listbox">{countryCallingCodes.map((country) => <button type="button" role="option" aria-selected={country.dialCode === countryDialCode} key={country.dialCode} onClick={() => { setCountryDialCode(country.dialCode); setCountryDropdownOpen(false); phoneInputRef.current?.focus(); }}>{countryFlagImageUrl(country.dialCode) ? <img src={countryFlagImageUrl(country.dialCode)} alt="" /> : null}<span>{country.name}</span><small>{country.dialCode}</small></button>)}</span> : null}</span><input ref={phoneInputRef} type="tel" inputMode="numeric" autoComplete="tel-national" required value={fields.contact} onChange={(event) => updateField("contact", cleanLocalNumber(event.target.value, countryDialCode))} onBlur={() => setPhoneTouched(Boolean(fields.contact))} placeholder={example || "Numéro local"} aria-invalid={phoneTouched && !phone} aria-describedby={phoneTouched && !phone ? "auth-phone-error" : undefined} /></span>{phoneTouched && !phone ? <small id="auth-phone-error" className="auth-field-error" role="alert">{phoneMessage}</small> : null}</label>
          </div>
          {passwordField("Mot de passe", password, setPassword, showPassword, () => setShowPassword((value) => !value))}
          {passwordField("Confirmer le mot de passe", fields.confirmPassword, (value) => updateField("confirmPassword", value), showConfirmPassword, () => setShowConfirmPassword((value) => !value))}
        </> : register ? <>
          <h2 className="auth-step-heading">Que veux-tu faire sur Orion ?</h2>
          <div className="auth-role-picker"><span>Je suis...</span><div><button type="button" className={role === "COMMERCANT" ? "is-active" : ""} onClick={() => setRole("COMMERCANT")}><Store size={17} /><strong>Commerçant</strong><small>Je vends et je développe mon commerce</small></button><button type="button" className={role === "UTILISATEUR" ? "is-active" : ""} onClick={() => setRole("UTILISATEUR")}><BriefcaseBusiness size={17} /><strong>Jeune entrepreneur</strong><small>Je cherche des missions et des connexions</small></button></div></div>
          <button type="button" className="auth-back-button" onClick={() => setRegistrationStep(1)}>Retour aux informations</button>
        </> : <>
          <label>Adresse e-mail<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="vous@exemple.com" /></label>
          {passwordField("Mot de passe", password, setPassword, showPassword, () => setShowPassword((value) => !value))}
          <Link to="/mot-de-passe-oublie" className="auth-forgot">Mot de passe oublié ?</Link>
        </>}
        {error ? <p className="auth-error">{error}</p> : null}<button type="submit" className="public-primary-button auth-submit" disabled={isSubmitting}>{isSubmitting ? "Chargement..." : register ? registrationStep === 1 ? "Suivant" : "Finaliser mon inscription" : "Se connecter"} <ArrowRight size={17} /></button>
      </form>
      <div className="auth-switch">{register ? <>Vous avez déjà un compte ? <Link to="/login" state={switchState}>Se connecter</Link></> : <><p>Pas encore de compte ?</p><Link to="/register" state={switchState} className="public-secondary-button auth-switch-button">Créer un compte gratuitement</Link></>}</div><div className="auth-legal">En continuant, vous acceptez les <a href="#terms">conditions d'utilisation</a> et la <a href="#privacy">politique de confidentialité</a>.</div>
    </div></div>
  </main>;
}
