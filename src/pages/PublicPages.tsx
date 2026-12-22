import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { OrionBrand } from "../components/OrionBrand";
import { MapPointPicker, type MapPoint } from "../components/MapPointPicker";
import { getDeliveryQuote, type DeliveryQuote } from "../lib/delivery-service";
import { AboutTeam } from "../components/AboutTeam";
import { OrionTogoMap } from "../components/AfricaMap";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock3,
  CircleCheckBig,
  CircleX,
  LoaderCircle,
  Filter,
  Heart,
  Grid2X2,
  List,
  LockKeyhole,
  MapPin,
  Menu,
  Minus,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Truck,
  Headphones,
  UserRound,
  Send,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Trash2,
  X,
} from "lucide-react";
import {
  formatCfa,
  getSellingPrice,
  useOrion,
  type OpportunityRecord,
  type Product,
  type UserRole,
} from "../OrionContext";
import { getProductById, getProductReviews, searchProductSuggestions, setProductLike, type ProductRecord, type ProductReviews } from "../lib/catalog-service";
import { mapBackendProduct } from "../OrionContext";
import { getUploadUrl } from "../lib/api";
import { applyToMission, formatMissionRemuneration, getMissionById, getMissions, getMyMissionApplication, type MissionRecord } from "../lib/mission-service";
import { checkFedaPayPayment, createFedaPayPayment, recordLiveProductVisit } from "../lib/live-service";
import { getMyStores, getStoreById, getStores, type StoreRecord } from "../lib/store-service";
import { getCurrentUser, type AuthUser } from "../lib/auth-service";
import { getAboutTeam, getSiteSettings, type AboutTeamMember } from "../lib/admin-service";
import { getMyPurchases, purchaseStatusLabel, type PurchaseRecord } from "../lib/order-service";
import { ThemeModeButton } from "../ThemeMode";
import { toast } from "../components/ui/sonner";
import { LocationField } from "../components/LocationField";
import { ContactEmail } from "../components/ContactEmail";
import "../marketplace.css";
import { OrionLoader } from "../components/OrionLoader";
import { ListPagination, usePagination } from "../components/ListPagination";
import { ReportDialog } from "../components/ReportDialog";
import { ReviewDialog } from "../components/ReviewDialog";

function OrionLogo({ light = false }: { light?: boolean }) {
  return <Link to="/" className={`orion-public-logo ${light ? "is-light" : ""}`} aria-label="Orion accueil"><img src="/orion.jpeg" alt="Logo Orion" /></Link>;
}

function ProductPrice({ product, className = "" }: { product: Product; className?: string }) {
  const { session } = useOrion();
  const [reviews, setReviews] = useState<ProductReviews>({ moyenne: 0, nombre: 0, avis: [] });
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsRevision, setReviewsRevision] = useState(0);
  const sellingPrice = getSellingPrice(product);
  const isPromotional = sellingPrice < product.price;
  const discount = isPromotional && product.price > 0 ? Math.round((1 - sellingPrice / product.price) * 100) : 0;
  const isProductDetail = className === "product-detail-price";
  useEffect(() => {
    if (!isProductDetail) return;
    let active = true;
    setReviewsLoading(true);
    getProductReviews(Number(product.id))
      .then((result) => { if (active) setReviews(result); })
      .catch(() => { if (active) setReviews({ moyenne: 0, nombre: 0, avis: [] }); })
      .finally(() => { if (active) setReviewsLoading(false); });
    return () => { active = false; };
  }, [isProductDetail, product.id, reviewsRevision]);
  return <>
    <span className={`product-price-display ${className} ${isPromotional ? "has-promotion" : ""}`}>
      <strong>{formatCfa(sellingPrice)}</strong>
      {isPromotional ? <><del>{formatCfa(product.price)}</del><small>-{discount}%</small></> : null}
    </span>
    {isProductDetail ? <>
      <div className="product-review-summary">
        <span className="product-review-stars" aria-label={`${reviews.moyenne} sur 5 étoiles`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={13} fill={index < Math.round(reviews.moyenne) ? "currentColor" : "none"} />)}</span>
        <strong>{reviews.nombre ? reviews.moyenne.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : "—"}</strong>
        <a href="#product-reviews">{reviews.nombre} avis</a>
        {reviewsLoading ? <span className="product-reviews-loading">Mise à jour…</span> : null}
      </div>
      <div className="product-detail-report-action"><ReviewDialog productId={Number(product.id)} productName={product.name} token={session?.token} onSaved={() => setReviewsRevision((current) => current + 1)} /><ReportDialog targetType="produit" targetId={Number(product.id)} targetName={product.name} token={session?.token} /></div>
      <details className="product-review-details" id="product-reviews">
        <summary>Lire les avis ({reviews.nombre})</summary>
        {reviews.avis.length ? <div className="product-review-list">{reviews.avis.map((review) => <article key={review.id}><div><strong>{review.auteur}</strong><span className="product-review-stars" aria-label={`${review.note} sur 5 étoiles`}>{Array.from({ length: 5 }, (_, index) => <Star key={index} size={11} fill={index < review.note ? "currentColor" : "none"} />)}</span><time dateTime={review.dateCreation}>{new Date(review.dateCreation).toLocaleDateString("fr-FR")}</time></div>{review.commentaire ? <p>{review.commentaire}</p> : null}</article>)}</div> : <p className="product-review-empty">Aucun avis publié pour le moment.</p>}
      </details>
    </> : null}
  </>;
}

const favoriteProductsKey = "orion-favorite-products";
const visitorIdKey = "orion-visitor-id";

function getVisitorId(): string {
  let id = window.localStorage.getItem(visitorIdKey);
  if (!id) {
    id = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(visitorIdKey, id);
  }
  return id;
}

function readFavoriteProductIds(): string[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(favoriteProductsKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : [];
  } catch { return []; }
}

function useFavoriteProduct(productId?: string) {
  const [isFavorite, setIsFavorite] = useState(false);
  useEffect(() => {
    const syncFavorites = () => setIsFavorite(Boolean(productId) && readFavoriteProductIds().includes(productId!));
    syncFavorites();
    window.addEventListener("storage", syncFavorites);
    window.addEventListener("orion-favorites-change", syncFavorites);
    return () => {
      window.removeEventListener("storage", syncFavorites);
      window.removeEventListener("orion-favorites-change", syncFavorites);
    };
  }, [productId]);
  const toggleFavorite = async () => {
    if (!productId) return;
    const favorites = readFavoriteProductIds();
    const next = favorites.includes(productId) ? favorites.filter((id) => id !== productId) : [...favorites, productId];
    const liked = next.includes(productId);
    try {
      await setProductLike(Number(productId), getVisitorId(), liked);
      window.localStorage.setItem(favoriteProductsKey, JSON.stringify(next));
      setIsFavorite(liked);
      window.dispatchEvent(new Event("orion-favorites-change"));
      toast.success(liked ? "Produit ajouté à vos favoris." : "Produit retiré de vos favoris.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d’enregistrer votre like.");
    }
  };
  return { isFavorite, toggleFavorite };
}

function ProductCard({ product, onAdd, marketplace = false, list = false }: { product: Product; onAdd?: (product: Product) => void; marketplace?: boolean; list?: boolean }) {
  const { addToCart } = useOrion();
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite } = useFavoriteProduct(product.id);
  const handleAdd = (event: import("react").MouseEvent<HTMLButtonElement>): void => {
    event.stopPropagation();
    if (onAdd) onAdd(product);
    else { addToCart(product); toast.success(`${product.name} ajouté au panier.`); }
  };
  const handleFavorite = (event: import("react").MouseEvent<HTMLButtonElement>) => { event.preventDefault(); event.stopPropagation(); toggleFavorite(); };
  return <article className={`public-product-card ${marketplace ? `marketplace-product-card ${list ? "is-list" : ""}` : ""}`} role="link" tabIndex={0} onClick={() => navigate(`/product/${product.id}`)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); navigate(`/product/${product.id}`); } }}>
    <div className="public-product-image"><Link to={`/product/${product.id}`} className="public-product-image-link"><img src={product.image} alt={product.name} />{getSellingPrice(product) < product.price ? <span className="product-discount-badge">Promo</span> : null}{product.featured ? <span className="product-featured">Sélection</span> : null}</Link><button type="button" className={`product-save ${isFavorite ? "is-favorite" : ""}`} aria-label={isFavorite ? `Retirer ${product.name} des favoris` : `Ajouter ${product.name} aux favoris`} aria-pressed={isFavorite} onClick={handleFavorite}><Heart size={16} fill={isFavorite ? "currentColor" : "none"} /></button></div>
    <div className="public-product-info"><div><p className="public-product-category">{product.category}</p><Link to={`/product/${product.id}`}><h3>{product.name}</h3></Link>{marketplace && product.country ? <p className="public-product-store marketplace-product-country"><MapPin size={11} /> {product.country}</p> : <p className="public-product-store">{product.store}</p>}</div><ProductPrice product={product} className="public-product-price" /></div>
    <button type="button" className={`product-add-button ${marketplace ? "marketplace-add-button" : ""}`} onClick={handleAdd} aria-label={`Ajouter ${product.name} au panier`}><ShoppingCart size={15} />{marketplace ? null : " Ajouter au panier"}</button>
  </article>;
}

function OpportunityRow({ opportunity }: { opportunity: OpportunityRecord }) {
  const [pay, frequency] = opportunity.amount.split(" · ");
  return <li><Link to={`/opportunities/${opportunity.id}`} className="mission-row">
    <span className="mission-type">{opportunity.type || "Mission"}</span>
    <span className="mission-main"><strong>{opportunity.title}</strong><span className="mission-meta"><span><MapPin size={14} aria-hidden="true" /> {opportunity.location || "À distance"}</span><span><BadgeCheck size={14} aria-hidden="true" /> {opportunity.company}</span></span></span>
    <span className="mission-pay"><strong className="market-tag">{pay}</strong>{frequency ? <small>{frequency}</small> : null}</span>
    <span className="mission-go"><ArrowUpRight size={20} aria-hidden="true" /></span>
  </Link></li>;
}

function mapMissionToOpportunity(mission: MissionRecord): OpportunityRecord {
  return {
    id: String(mission.id),
    title: mission.titre,
    company: "Boutique Orion",
    type: mission.type ?? "Mission rémunérée",
    location: mission.localisation ?? "Afrique",
    amount: formatMissionRemuneration(mission.montant, mission.frequencePaiement),
    duration: mission.dureeMission ? `${mission.dureeMission} mois` : "Flexible",
    description: mission.description ?? mission.descriptionCourte ?? "Mission disponible",
    requirements: mission.requis?.split(/\r?\n/).map((item) => item.trim().replace(/^[•·*-]\s*/, "")).filter(Boolean),
    accent: "gold",
  };
}

export function PublicLayout() {
  const { cartCount, session } = useOrion();
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSuggestions, setSearchSuggestions] = useState<ProductRecord[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const query = searchQuery.trim();
    if (query.length < 2) {
      setSearchSuggestions([]);
      setSearchLoading(false);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setSearchLoading(true);
      searchProductSuggestions(query, 5)
        .then((results) => { if (active) setSearchSuggestions(results.slice(0, 5)); })
        .catch(() => { if (active) setSearchSuggestions([]); })
        .finally(() => { if (active) setSearchLoading(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [searchQuery]);
  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = searchQuery.trim();
    setSearchFocused(false);
    navigate(query ? `/marketplace?search=${encodeURIComponent(query)}` : "/marketplace");
  };
  const openSuggestedProduct = (product: ProductRecord) => {
    setSearchFocused(false);
    setSearchQuery("");
    navigate(`/product/${product.id}`);
  };
  return <div className="public-site-shell">
    <header className="public-header"><div className="public-header-inner"><OrionBrand /><nav className={`public-nav ${menuOpen ? "is-open" : ""}`}><Link to="/" onClick={() => setMenuOpen(false)}>Accueil</Link><Link to="/marketplace" onClick={() => setMenuOpen(false)}>Marketplace</Link><Link to="/opportunities" onClick={() => setMenuOpen(false)}>Opportunités</Link><Link to="/a-propos" onClick={() => setMenuOpen(false)}>À propos</Link></nav><form className="public-header-search" role="search" onSubmit={submitSearch} onBlur={() => window.setTimeout(() => setSearchFocused(false), 120)}><Search size={19} /><input aria-label="Rechercher dans Orion" placeholder="Rechercher un produit, une marque, une catégorie..." value={searchQuery} onFocus={() => setSearchFocused(true)} onKeyDown={(event) => { if (event.key === "Escape") setSearchFocused(false); }} onChange={(event) => setSearchQuery(event.target.value)} />{searchFocused && searchQuery.trim().length >= 2 ? <div className="public-search-suggestions" role="listbox" aria-label="Suggestions de produits" onMouseDown={(event) => event.preventDefault()}>{searchLoading ? <p className="public-search-suggestions-message">Recherche des produits…</p> : searchSuggestions.length ? searchSuggestions.map((product) => { const mapped = mapBackendProduct(product); return <button type="button" role="option" aria-label={`Voir ${product.nom}`} className="public-search-suggestion" key={product.id} onClick={() => openSuggestedProduct(product)}><img src={getUploadUrl(product.image)} alt="" /><span><strong>{product.nom}</strong><small>{typeof product.categorie === "string" ? product.categorie : product.categorie?.libellé ?? "Produit Orion"}</small></span><ProductPrice product={mapped} className="public-search-suggestion-price" /></button>; }) : <p className="public-search-suggestions-message">Aucun produit similaire trouvé.</p>}</div> : null}</form><div className="public-header-actions"><ThemeModeButton className="theme-mode-button" /><Link to="/cart" className="public-cart-button" aria-label="Ouvrir le panier"><ShoppingCart size={19} /><span>Panier</span>{cartCount > 0 ? <b>{cartCount}</b> : null}</Link>{session ? <div className="public-account-menu"><button type="button" className="public-account-button" aria-expanded={accountMenuOpen} aria-haspopup="menu" onClick={() => setAccountMenuOpen((current) => !current)}><span className="public-account-avatar">{session.name.slice(0, 2).toUpperCase()}</span><span>{session.name}</span><ChevronDown size={14} /></button>{accountMenuOpen ? <div className="public-account-dropdown" role="menu"><span className="public-account-dropdown-name">Connecté en tant que<br /><strong>{session.name}</strong></span><Link to="/dashboard" role="menuitem" onClick={() => setAccountMenuOpen(false)}>Aller au dashboard <ArrowUpRight size={15} /></Link></div> : null}</div> : <Link to="/login" className="public-account-button"><UserRound size={22} /><span>Mon compte</span><ChevronDown size={14} /></Link>}<button type="button" className="public-menu-button" aria-label="Ouvrir le menu" onClick={() => setMenuOpen((current) => !current)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button></div></div></header>
    <Outlet />
  </div>;
}

export function PublicFooter() {
  return <footer className="public-footer"><div className="public-footer-main"><div className="public-footer-brand"><OrionLogo light /><p>Une marketplace africaine pour découvrir, acheter et faire grandir les idées locales.</p><div className="public-socials" aria-label="Réseaux sociaux">
    <a href="https://www.tiktok.com/@reginova_studio" target="_blank" rel="noopener noreferrer" aria-label="TikTok Orion"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.6 7.1a5.2 5.2 0 0 1-3.3-3.8V3h-3.9v12.1a2.8 2.8 0 1 1-2-2.7V8.5a6.7 6.7 0 1 0 5.9 6.6V9.6a9 9 0 0 0 5 1.5V7.2c-.5 0-1.1 0-1.7-.1Z" fill="currentColor" /></svg></a>
    <a href="https://www.instagram.com/reginaldkadanga?utm_source=qr&obrf=aDBmamV2MnpjZGww" target="_blank" rel="noopener noreferrer" aria-label="Instagram Orion"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.6" cy="6.7" r="1.2" fill="currentColor" /></svg></a>
    <a href="https://www.linkedin.com/in/reno-graphiste-kadanga-35b21143a?utm_source=share_via&utm_content=profile&utm_medium=member_android" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn Orion"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 8.5H2.1V22h3.1V8.5ZM3.7 2A1.8 1.8 0 1 0 3.7 5.6 1.8 1.8 0 0 0 3.7 2ZM22 14.3c0-4.1-2.2-6-5.1-6-2.4 0-3.5 1.3-4.1 2.2V8.5H9.7V22h3.1v-6.7c0-1.8.3-3.5 2.6-3.5s2.4 2 2.4 3.6V22H22v-7.7Z" fill="currentColor" /></svg></a>
    <a href="https://x.com/RginaldKad8l" target="_blank" rel="noopener noreferrer" aria-label="X Orion"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.7 5.6 22H2.4l7.3-8.4L1.9 2h6.5l4.4 6.7L18.9 2Zm-1.1 17.8h1.7L7.3 4.1H5.5l12.3 15.7Z" fill="currentColor" /></svg></a>
  </div></div><div className="public-footer-column"><p>Explorer</p><Link to="/marketplace">Marketplace</Link><Link to="/opportunities">Opportunités</Link><Link to="/register">Rejoindre Orion</Link></div><div className="public-footer-column"><p>Orion</p><Link to="/login">Connexion</Link><Link to="/profile-selection">Choisir son profil</Link><Link to="/a-propos">À propos</Link></div><div className="public-footer-column"><p>Support</p><ContactEmail email="orionmarket9@gmail.com" className="public-footer-link-button">Nous contacter</ContactEmail><Link to="/aide">Centre d'aide</Link><Link to="/conditions">Conditions</Link></div></div><div className="public-footer-bottom"><span>© 2026 Orion Africa</span><span>Fait avec soin pour les personnes qui font avancer les choses.</span></div></footer>;
}

/* Bannière d'événements : les affiches réglées par l'admin défilent de gauche à droite. */
function EventBanner({ images }: { images: string[] }) {
  const count = images.length;
  const [index, setIndex] = useState(0);
  const [animated, setAnimated] = useState(true);
  const [paused, setPaused] = useState(false);
  // Une copie de la première affiche en fin de piste permet de boucler sans retour en arrière visible.
  const slides = count > 1 ? [...images, images[0]] : images;
  const current = index % count;

  useEffect(() => {
    if (count < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => { setAnimated(true); setIndex((value) => value + 1); }, 5000);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  const handleEnd = () => { if (index >= count) { setAnimated(false); setIndex(0); } };

  return <section className="event-banner" aria-roledescription="carrousel" aria-label="Événements Orion" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
    <div className="event-frame">
      <div className={`event-track ${animated ? "" : "is-resetting"}`} style={{ transform: `translateX(${index * 100}%)` }} onTransitionEnd={handleEnd}>
        {slides.map((src, slide) => <div className="event-slide" key={`${src}-${slide}`} aria-hidden={slide % count !== current || slide === count ? true : undefined}><img src={src} alt={`Affiche d’événement ${(slide % count) + 1} sur ${count}`} loading={slide === 0 ? "eager" : "lazy"} /></div>)}
      </div>
    </div>
  </section>;
}

function daysUntil(value?: string | Date) {
  if (!value) return null;
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return null;
  return Math.ceil((time - Date.now()) / 864e5);
}

export function HomePage() {
  const { products, session } = useOrion();
  const catalog = products;
  const [carouselProductIds, setCarouselProductIds] = useState<number[]>([]);
  const [eventImages, setEventImages] = useState<string[]>([]);
  const [missions, setMissions] = useState<MissionRecord[]>([]);
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const pickedProducts = carouselProductIds
    .map((id) => catalog.find((product) => Number(product.id) === id))
    .filter((product): product is Product => Boolean(product));
  // Vitrine vivante : neuf produits tournent dans les trois cases, une case à la fois.
  const heroPool = [...pickedProducts, ...catalog.filter((product) => !pickedProducts.includes(product))].slice(0, 9);
  const [heroSlots, setHeroSlots] = useState<number[]>([0, 1, 2]);
  const [heroPaused, setHeroPaused] = useState(false);
  const heroProducts = heroSlots.map((index) => heroPool[index]).filter((product): product is Product => Boolean(product));
  // Le serveur écrit le statut en minuscules (« ouverte ») : comparaison sans tenir compte de la casse
  const openMissions = missions.filter((mission) => !mission.statut || mission.statut.toLowerCase() === "ouverte");
  const selection = [...catalog.filter((product) => product.featured), ...catalog.filter((product) => !product.featured)].slice(0, 8);
  const sellerPhotos = catalog.slice(3, 7);
  const categories = useMemo(() => {
    const byName = new Map<string, { name: string; count: number; image: string }>();
    catalog.forEach((product) => {
      const name = product.category?.trim();
      if (!name) return;
      const current = byName.get(name);
      if (current) current.count += 1;
      else byName.set(name, { name, count: 1, image: product.image });
    });
    return [...byName.values()].sort((a, b) => b.count - a.count).slice(0, 6);
  }, [catalog]);
  const sellLink = session ? "/dashboard" : "/register";
  const storeCity = (store: StoreRecord) => store.location && !/^https?:\/\//i.test(store.location) ? store.location.split(",")[0].trim() : "";
  const stalls = stores.filter((store) => store.active !== false).slice(0, 4).map((store) => ({
    store,
    city: storeCity(store),
    items: catalog.filter((product) => product.storeId === store.id || (!product.storeId && store.proprietaireId != null && product.ownerId === store.proprietaireId)),
  }));
  const cities = [...new Set(stores.map(storeCity).filter(Boolean))];
  const categoryNames = categories.map((category) => category.name);
  // Villes et catégories en alternance : Lomé, Mode, Kara, Beauté…
  const wordBand = [...new Set(Array.from({ length: Math.max(cities.length, categoryNames.length) }, (_, index) => [cities[index], categoryNames[index]]).flat().filter((word): word is string => Boolean(word)))];

  useEffect(() => {
    getStores().then(setStores).catch(() => setStores([]));
  }, []);

  useEffect(() => {
    getMissions().then(setMissions).catch(() => setMissions([]));
  }, []);

  useEffect(() => {
    if (heroPool.length <= 3 || heroPaused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let turn = 0;
    const timer = window.setInterval(() => {
      const slot = [0, 2, 1][turn % 3];
      turn += 1;
      setHeroSlots((current) => {
        let candidate = current[slot];
        do candidate = (candidate + 1) % heroPool.length; while (current.includes(candidate));
        return current.map((value, index) => index === slot ? candidate : value);
      });
    }, 3400);
    return () => window.clearInterval(timer);
  }, [heroPool.length, heroPaused]);

  useEffect(() => {
    getSiteSettings().then((settings) => {
      setCarouselProductIds(Array.isArray(settings?.carouselProductIds) ? settings.carouselProductIds : []);
      setEventImages(Array.isArray(settings?.heroImages) ? settings.heroImages.filter(Boolean).map((file) => getUploadUrl(file)) : []);
    }).catch(() => undefined);
  }, []);

  return <>
    <main className="public-home">
      <section className="home-hero">
        <div className="home-hero-inner">
          <div className="home-hero-copy">
            <h1 className="home-title">Le marché d’ici, en ligne.</h1>
            <p className="home-lead">Les produits des boutiques africaines, livrés chez vous. Vous payez par Mobile Money ; le vendeur est payé à la remise du colis.</p>
            <div className="public-hero-actions"><Link to="/marketplace" className="public-primary-button">Acheter maintenant <ArrowRight size={18} aria-hidden="true" /></Link><Link to={sellLink} className="public-secondary-button">Ouvrir ma boutique</Link></div>
            <ul className="home-hero-trust" aria-label="Pourquoi acheter sur Orion">
              <li><ShieldCheck size={18} aria-hidden="true" /> Argent protégé</li>
              <li><Truck size={18} aria-hidden="true" /> Remise par code QR</li>
              <li><Headphones size={18} aria-hidden="true" /> Service client 7j/7</li>
            </ul>
          </div>
          {heroProducts.length ? <div className="hero-showcase" onMouseEnter={() => setHeroPaused(true)} onMouseLeave={() => setHeroPaused(false)} onFocus={() => setHeroPaused(true)} onBlur={() => setHeroPaused(false)}>
            <span className="hero-badge" aria-hidden="true"><svg className="hero-badge-ring" viewBox="0 0 120 120"><defs><path id="hero-badge-circle" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs><text><textPath href="#hero-badge-circle" textLength="276">Fierté du local · Fait en Afrique · </textPath></text></svg><ShoppingBag size={30} strokeWidth={2} /></span>
            {heroProducts.map((product, index) => <Link to={`/product/${product.id}`} className={`showcase-item showcase-item-${index + 1}`} key={index}>
              <img src={product.image} alt={product.name} key={`img-${product.id}`} />
              {getSellingPrice(product) < product.price ? <span className="showcase-promo" key={`promo-${product.id}`}>Promo</span> : null}
              <span className="showcase-tag" key={`tag-${product.id}`}><span>{product.name}</span><strong className="market-tag">{formatCfa(getSellingPrice(product))}</strong></span>
            </Link>)}
          </div> : eventImages.length ? <div className="hero-showcase is-photos" aria-hidden="true">
            <span className="hero-badge" aria-hidden="true"><svg className="hero-badge-ring" viewBox="0 0 120 120"><defs><path id="hero-badge-circle" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs><text><textPath href="#hero-badge-circle" textLength="276">Fierté du local · Fait en Afrique · </textPath></text></svg><ShoppingBag size={30} strokeWidth={2} /></span>
            {eventImages.slice(0, 3).map((image, index) => <span className={`showcase-item showcase-item-${index + 1}`} key={image}><img src={image} alt="" /></span>)}
          </div> : null}
        </div>
      </section>
      {catalog.length ? <section className="home-marquee" aria-label="Produits du moment">
        <div className="marquee-track">
          {[0, 1].map((copy) => <ul className="marquee-group" key={copy} aria-hidden={copy === 1 ? true : undefined}>
            {catalog.slice(0, 12).map((product) => <li key={`${copy}-${product.id}`}><Link to={`/product/${product.id}`} tabIndex={copy === 1 ? -1 : undefined}><img src={product.image} alt="" loading="lazy" /><span><strong>{product.name}</strong><small>{formatCfa(getSellingPrice(product))}</small></span></Link></li>)}
          </ul>)}
        </div>
      </section> : null}
      {eventImages.length && heroProducts.length ? <EventBanner images={eventImages} /> : null}
      <nav className="sign-doors" aria-label="Que voulez-vous faire ?">
        <Link to="/marketplace" className="sign-door"><span className="door-icon"><ShoppingBag size={26} strokeWidth={1.75} aria-hidden="true" /></span><span className="door-text"><strong>Acheter</strong><span>{catalog.length ? `${catalog.length} produit${catalog.length > 1 ? "s" : ""} de boutiques locales` : "Les produits des boutiques d’ici"}</span></span><ArrowUpRight className="door-arrow" size={22} aria-hidden="true" /></Link>
        <Link to={sellLink} className="sign-door"><span className="door-icon"><Store size={26} strokeWidth={1.75} aria-hidden="true" /></span><span className="door-text"><strong>Vendre</strong><span>Votre boutique en ligne, payée par Mobile Money</span></span><ArrowUpRight className="door-arrow" size={22} aria-hidden="true" /></Link>
        <Link to="/opportunities" className="sign-door"><span className="door-icon"><BriefcaseBusiness size={26} strokeWidth={1.75} aria-hidden="true" /></span><span className="door-text"><strong>Travailler</strong><span>{openMissions.length ? `${openMissions.length} mission${openMissions.length > 1 ? "s" : ""} proposée${openMissions.length > 1 ? "s" : ""} par des commerçants` : "Des missions proposées par des commerçants"}</span></span><ArrowUpRight className="door-arrow" size={22} aria-hidden="true" /></Link>
      </nav>
      {categories.length ? <section className="public-section home-categories">
        <div className="public-section-heading"><div><h2>Parcourir par catégorie</h2></div><Link to="/marketplace" className="public-text-link">Tout le marketplace</Link></div>
        <ul className="category-tiles">{categories.map((category) => <li key={category.name}><Link to={`/marketplace?search=${encodeURIComponent(category.name)}`}><span className="category-photo"><img src={category.image} alt="" loading="lazy" /></span><strong>{category.name}</strong><span>{category.count} produit{category.count > 1 ? "s" : ""}</span></Link></li>)}</ul>
      </section> : null}
      {stalls.length ? <section className="public-section home-stalls">
        <div className="public-section-heading"><div><h2>Les étals du marché</h2><p>Les boutiques qui vendent sur Orion, et ce qu’elles proposent aujourd’hui.</p></div><Link to="/marketplace" className="public-text-link">Tout le marketplace</Link></div>
        <ul className="stall-grid">{stalls.map(({ store, city, items }) => <li key={store.id}><Link to={`/store/${store.id}`} className="stall-card">
          <span className="stall-head">{store.logo ? <img className="stall-logo" src={getUploadUrl(store.logo)} alt="" /> : <span className="stall-logo">{store.nom.slice(0, 1)}</span>}<span className="stall-name"><strong>{store.nom}</strong><small>{city ? <><MapPin size={13} aria-hidden="true" /> {city}</> : store.category || "Boutique locale"}</small></span><BadgeCheck className="stall-verified" size={18} aria-label="Boutique vérifiée" /></span>
          {items.length ? <span className="stall-items">{[0, 1, 2].map((slot) => items[slot] ? <img src={items[slot].image} alt="" loading="lazy" key={slot} /> : <span className="stall-empty" key={slot} />)}</span> : <span className="stall-soon"><Store size={22} aria-hidden="true" /> Premiers produits bientôt en rayon</span>}
          <span className="stall-foot"><span>{items.length ? `${items.length} produit${items.length > 1 ? "s" : ""} en vente` : store.category || "Boutique locale"}</span><span className="stall-visit">Visiter <ArrowRight size={16} aria-hidden="true" /></span></span>
        </Link></li>)}</ul>
      </section> : null}
      <section className="home-africa" aria-labelledby="home-africa-title">
        <div className="africa-frame">
          <OrionTogoMap />
          <div className="africa-copy">
            <h2 id="home-africa-title">Orion, depuis le Togo</h2>
            <p>Pour l’instant, Orion est présent au Togo. Notre siège et notre agence sont à Lomé : c’est de là que l’équipe accompagne les boutiques et les clients.</p>
            <ul className="africa-city-list">
              <li><span className="africa-city-mark" aria-hidden="true" /><strong>Lomé</strong><em>Siège et agence</em></li>
            </ul>
            <ContactEmail email="orionmarket9@gmail.com" className="public-primary-button">Nous écrire</ContactEmail>
          </div>
        </div>
      </section>
      {wordBand.length > 2 ? <section className="home-wordband" aria-hidden="true"><div className="wordband-track">{[0, 1].map((copy) => <span className="wordband-group" key={copy}>{wordBand.map((word) => <span key={`${copy}-${word}`}>{word}</span>)}</span>)}</div></section> : null}
      {selection.length ? <section className="public-section public-products-section"><div className="public-section-heading"><div><h2>Choisis pour vous</h2><p>Des produits mis en avant par l’équipe Orion cette semaine.</p></div><Link to="/marketplace" className="public-text-link">Voir tous les produits</Link></div><div className="public-products-grid home-products-grid">{selection.map((product) => <ProductCard product={product} key={product.id} />)}</div></section> : null}
      {openMissions.length ? <section className="home-missions" aria-labelledby="home-missions-title">
        <div className="home-missions-inner">
          <div className="missions-intro">
            <h2 id="home-missions-title">Des commerçants cherchent du renfort</h2>
            <p>Vente, livraison, photo, gestion : des missions payées, près de chez vous ou à distance. Vous postulez en ligne, le commerçant vous répond sur Orion.</p>
            <div className="missions-actions"><Link to="/opportunities" className="public-primary-button">Voir les {openMissions.length} missions <ArrowRight size={18} aria-hidden="true" /></Link><Link to={sellLink} className="public-secondary-button">Publier une mission</Link></div>
          </div>
          <ul className="mission-board">{openMissions.slice(0, 4).map((mission) => {
            const daysLeft = daysUntil(mission.dateLimiteCandidature);
            const [pay, frequency] = formatMissionRemuneration(mission.montant, mission.frequencePaiement).split(" · ");
            return <li key={mission.id}><Link to={`/opportunities/${mission.id}`} className="mission-row">
              <span className="mission-type">{mission.type || "Mission"}</span>
              <span className="mission-main"><strong>{mission.titre}</strong><span className="mission-meta"><span><MapPin size={14} aria-hidden="true" /> {mission.localisation || "À distance"}</span>{daysLeft != null && daysLeft >= 0 ? <span><Clock3 size={14} aria-hidden="true" /> {daysLeft === 0 ? "Clôture aujourd’hui" : `Clôture dans ${daysLeft} jour${daysLeft > 1 ? "s" : ""}`}</span> : null}</span></span>
              <span className="mission-pay"><strong className="market-tag">{pay}</strong>{frequency ? <small>{frequency}</small> : null}</span>
              <span className="mission-go"><ArrowUpRight size={20} aria-hidden="true" /></span>
            </Link></li>;
          })}</ul>
        </div>
      </section> : null}
      <section className="home-sell" id="about">
        <div className="home-sell-copy">
          <h2>Ouvrez votre boutique sur Orion</h2>
          <p>Vous vendez au marché, en magasin ou sur WhatsApp ? Mettez vos produits en ligne en quelques minutes.</p>
          <ol className="home-sell-steps">
            <li><strong>Créez votre boutique</strong><span>Nom, logo et catégorie.</span></li>
            <li><strong>Publiez vos produits</strong><span>Photos, prix et stock.</span></li>
            <li><strong>Encaissez par Mobile Money</strong><span>Retirez vos gains quand vous le souhaitez.</span></li>
          </ol>
          <Link to={sellLink} className="public-primary-button">Créer ma boutique <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
        {sellerPhotos.length === 4 ? <div className="home-sell-photos" aria-hidden="true">{sellerPhotos.map((product) => <img src={product.image} alt="" loading="lazy" key={product.id} />)}</div> : null}
      </section>
    </main><PublicFooter />
  </>;
}

export function AboutPage() {
  const { products, session } = useOrion();
  const [team, setTeam] = useState<AboutTeamMember[]>([]);
  useEffect(() => { getAboutTeam().then(setTeam).catch(() => setTeam([])); }, []);
  const photos = products.filter((product) => product.image).slice(0, 8);
  const values = ["Commerce", "Talents", "Opportunités", "Confiance", "Lomé", "Mobile Money"];
  return <><main className="about-page">
    <section className="ab-hero">
      <div className="ab-hero-inner">
        <div className="ab-hero-copy">
          <h1>Faire grandir les idées, ensemble.</h1>
          <p>ORION réunit le commerce, les talents et les opportunités dans un même espace numérique, pensé pour celles et ceux qui entreprennent.</p>
          <div className="public-hero-actions"><Link to="/marketplace" className="public-primary-button">Découvrir le marché <ArrowRight size={18} aria-hidden="true" /></Link><Link to={session ? "/dashboard" : "/register"} className="public-secondary-button">Rejoindre Orion</Link></div>
        </div>
        {photos.length >= 4 ? <div className="ab-hero-photos" aria-hidden="true">
          {photos.slice(0, 4).map((product) => <img src={product.image} alt="" key={product.id} />)}
          <span className="hero-badge ab-badge"><svg className="hero-badge-ring" viewBox="0 0 120 120"><defs><path id="ab-badge-circle" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs><text><textPath href="#ab-badge-circle" textLength="276">Commerce · Talents · Opportunités · </textPath></text></svg><Store size={30} strokeWidth={2} /></span>
        </div> : null}
      </div>
    </section>
    <section className="home-wordband ab-wordband" aria-hidden="true"><div className="wordband-track">{[0, 1].map((copy) => <span className="wordband-group" key={copy}>{values.map((word) => <span key={`${copy}-${word}`}>{word}</span>)}</span>)}</div></section>
    <section className="ab-intro">
      <div className="ab-intro-copy">
        <h2>Qui sommes-nous ?</h2>
        <p>ORION est une plateforme numérique conçue pour réunir le commerce, les savoir-faire et les initiatives locales. Elle donne aux commerçants un espace pour présenter leurs produits et permet à chacun de découvrir des offres et des opportunités.</p>
        <p>Les bonnes idées ont besoin d’un espace pour rencontrer leur public. Les commerces ont besoin de visibilité. Les porteurs de projets ont besoin de partenaires et d’occasions concrètes : ORION rassemble ces besoins.</p>
      </div>
      <aside className="ab-ambition"><span>Notre ambition</span><strong>Rendre les initiatives locales plus visibles et accessibles.</strong><i>Siège et agence à Lomé, Togo</i></aside>
    </section>
    <section className="ab-pillars" aria-labelledby="ab-pillars-title">
      <h2 id="ab-pillars-title">Ce que l’on fait sur Orion</h2>
      <div className="ab-pillar-grid">
        <Link to="/marketplace" className="ab-pillar"><span className="door-icon"><ShoppingBag size={26} strokeWidth={1.75} aria-hidden="true" /></span><strong>Découvrir et acheter</strong><span>Parcourir les produits des boutiques et soutenir les commerces qui font vivre leurs quartiers.</span><ArrowUpRight className="door-arrow" size={22} aria-hidden="true" /></Link>
        <Link to={session ? "/dashboard" : "/register"} className="ab-pillar"><span className="door-icon"><Store size={26} strokeWidth={1.75} aria-hidden="true" /></span><strong>Développer son activité</strong><span>Créer sa boutique en ligne, présenter ses produits et gérer ses ventes depuis un espace dédié.</span><ArrowUpRight className="door-arrow" size={22} aria-hidden="true" /></Link>
        <Link to="/opportunities" className="ab-pillar"><span className="door-icon"><BriefcaseBusiness size={26} strokeWidth={1.75} aria-hidden="true" /></span><strong>Saisir des opportunités</strong><span>Publier ou rejoindre des missions, entrer en contact et transformer une intention en collaboration.</span><ArrowUpRight className="door-arrow" size={22} aria-hidden="true" /></Link>
      </div>
    </section>
    <section className="ab-duo">
      <article className="ab-mission"><span>Notre mission</span><h2>Donner aux idées les moyens d’exister.</h2><p>Nous construisons des outils simples pour aider les commerçants et les entrepreneurs à présenter leur travail, rencontrer leur public et développer leurs projets.</p></article>
      <article className="ab-vision"><span>Notre vision</span><h2>Un marché où chacun trouve sa place.</h2><p>Un espace numérique ouvert, où les talents et les commerces locaux sont découverts et où les collaborations peuvent naître.</p></article>
    </section>
    <section className="ab-commitments">
      <h2>Nos engagements</h2>
      <ol className="home-sell-steps">
        <li><strong>Accessibilité</strong><span>Des outils numériques simples pour les activités locales.</span></li>
        <li><strong>Confiance</strong><span>Des échanges clairs entre acheteurs, commerçants et talents.</span></li>
        <li><strong>Évolution</strong><span>Une plateforme qui avance avec les retours de sa communauté.</span></li>
      </ol>
    </section>
    <AboutTeam team={team} />
    <section className="home-sell ab-join">
      <div className="home-sell-copy">
        <h2>La suite s’écrit avec vous</h2>
        <p>Rejoignez ORION et prenez part à une communauté qui entreprend, partage et crée des opportunités.</p>
        <Link to={session ? "/dashboard" : "/register"} className="public-primary-button">Rejoindre Orion <ArrowRight size={18} aria-hidden="true" /></Link>
      </div>
      {photos.length >= 8 ? <div className="home-sell-photos" aria-hidden="true">{photos.slice(4, 8).map((product) => <img src={product.image} alt="" loading="lazy" key={product.id} />)}</div> : null}
    </section>
  </main><PublicFooter /></>;
}

const marketplaceSortOptions = ['Plus récents', 'Prix croissant', 'Prix décroissant', 'Nom A–Z'];

const marketplacePriceRanges = [
  { id: 'under-10000', label: 'Moins de 10 000 FCFA', test: (price: number) => price < 10000 },
  { id: '10000-25000', label: '10 000 – 25 000 FCFA', test: (price: number) => price >= 10000 && price < 25000 },
  { id: '25000-50000', label: '25 000 – 50 000 FCFA', test: (price: number) => price >= 25000 && price < 50000 },
  { id: 'over-50000', label: 'Plus de 50 000 FCFA', test: (price: number) => price >= 50000 },
];

function normalizeMarketplaceText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr-FR').trim();
}

export function MarketplacePage() {
  const { products } = useOrion();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState<string>(() => new URLSearchParams(location.search).get('search') ?? '');
  const [fuzzyProductIds, setFuzzyProductIds] = useState<Set<string> | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedPriceRanges, setSelectedPriceRanges] = useState<string[]>([]);
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [sort, setSort] = useState('Plus récents');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [showAllCountries, setShowAllCountries] = useState(false);
  const [openFacets, setOpenFacets] = useState({ categories: true, prices: true, countries: true });

  useEffect(() => {
    setQuery(new URLSearchParams(location.search).get('search') ?? '');
  }, [location.search]);
  useEffect(() => {
    const search = query.trim();
    if (search.length < 2) { setFuzzyProductIds(null); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      searchProductSuggestions(search, 50)
        .then((results) => { if (active) setFuzzyProductIds(new Set(results.map((product) => String(product.id)))); })
        .catch(() => { if (active) setFuzzyProductIds(null); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((product) => {
      const name = product.category?.trim();
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    });
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([name, count]) => ({ name, count }));
  }, [products]);

  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((product) => {
      const name = product.country?.trim();
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([name, count]) => ({ name, count }));
  }, [products]);

  const priceCounts = useMemo(() => new Map(marketplacePriceRanges.map((range) => [range.id, products.filter((product) => range.test(getSellingPrice(product))).length])), [products]);
  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeMarketplaceText(query);
    const result = products.filter((product) => {
      const literalMatch = normalizeMarketplaceText(`${product.name} ${product.store} ${product.category} ${product.country ?? ''}`).includes(normalizedQuery);
      const matchesText = !normalizedQuery || literalMatch || (fuzzyProductIds?.has(product.id) ?? false);
      const matchesCategory = !selectedCategories.length || selectedCategories.includes(product.category);
      const matchesPrice = !selectedPriceRanges.length || selectedPriceRanges.some((id) => marketplacePriceRanges.find((range) => range.id === id)?.test(getSellingPrice(product)));
      const matchesCountry = !selectedCountries.length || (product.country ? selectedCountries.includes(product.country) : false);
      return matchesText && matchesCategory && matchesPrice && matchesCountry;
    });
    if (sort === 'Prix croissant') return result.sort((a, b) => getSellingPrice(a) - getSellingPrice(b));
    if (sort === 'Prix décroissant') return result.sort((a, b) => getSellingPrice(b) - getSellingPrice(a));
    if (sort === 'Nom A–Z') return result.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    return result.sort((a, b) => Number(b.id) - Number(a.id));
  }, [products, query, fuzzyProductIds, selectedCategories, selectedCountries, selectedPriceRanges, sort]);
  const filteredProductsPage = usePagination(filteredProducts);
  // Étals de la vitrine : les catégories les plus fournies, chacune avec une vraie photo
  const heroStalls = useMemo(() => [...categories].sort((a, b) => b.count - a.count).slice(0, 6).map((category) => ({ ...category, image: products.find((product) => product.category === category.name)?.image })), [categories, products]);

  const clearFilters = () => {
    setQuery('');
    setSelectedCategories([]);
    setSelectedPriceRanges([]);
    setSelectedCountries([]);
    if (location.search) navigate('/marketplace', { replace: true });
  };
  const hasActiveFilters = Boolean(query.trim() || selectedCategories.length || selectedPriceRanges.length || selectedCountries.length);
  const toggleFacet = (facet: keyof typeof openFacets) => setOpenFacets((current) => ({ ...current, [facet]: !current[facet] }));
  const toggleCategory = (name: string) => setSelectedCategories((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);
  const togglePriceRange = (id: string) => setSelectedPriceRanges((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const toggleCountry = (name: string) => setSelectedCountries((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name]);

  return <><main className="public-page marketplace-page">
    <section className="market-hero">
      <div className="market-hero-copy">
        <h1>Le grand marché</h1>
        <p>Mode, artisanat, beauté, épicerie : les produits des boutiques d’ici, réunis au même endroit.</p>
        <label className="market-hero-search"><Search size={20} aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Que cherchez-vous aujourd’hui ?" aria-label="Rechercher un produit" /></label>
      </div>
      {heroStalls.length ? <ul className="market-hero-stalls" aria-label="Choisir une catégorie">{heroStalls.map((stall) => <li key={stall.name}><button type="button" className={selectedCategories.includes(stall.name) ? "is-active" : ""} aria-pressed={selectedCategories.includes(stall.name)} onClick={() => toggleCategory(stall.name)}><span className="market-stall-photo">{stall.image ? <img src={stall.image} alt="" loading="lazy" /> : null}</span><strong>{stall.name}</strong><small>{stall.count} produit{stall.count > 1 ? "s" : ""}</small></button></li>)}</ul> : null}
    </section>
    <div className="market-ribbon">{products.length ? <><span><strong>{products.length}</strong> produit{products.length > 1 ? "s" : ""}</span><span><strong>{categories.length}</strong> catégorie{categories.length > 1 ? "s" : ""}</span></> : <span><Store size={17} aria-hidden="true" /> Les boutiques d’ici arrivent sur Orion</span>}<span><ShieldCheck size={17} aria-hidden="true" /> Argent protégé jusqu’à la remise</span><span><Truck size={17} aria-hidden="true" /> Remise par code QR</span></div>

    <div className="marketplace-layout">
      <aside className={`marketplace-sidebar ${mobileFiltersOpen ? 'is-open' : ''}`} aria-label="Filtres de la marketplace">
        <div className="marketplace-sidebar-heading"><strong>Filtres</strong><button type="button" onClick={clearFilters} disabled={!hasActiveFilters}>Effacer</button></div>
        <section className="marketplace-facet"><button type="button" className="marketplace-facet-heading" aria-expanded={openFacets.categories} onClick={() => toggleFacet('categories')}>Catégories {openFacets.categories ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</button>{openFacets.categories ? <div className="marketplace-facet-options">{categories.map(({ name, count }) => <label key={name}><input type="checkbox" checked={selectedCategories.includes(name)} onChange={() => toggleCategory(name)} /><span>{name}</span><small>{count}</small></label>)}</div> : null}</section>
        <section className="marketplace-facet"><button type="button" className="marketplace-facet-heading" aria-expanded={openFacets.prices} onClick={() => toggleFacet('prices')}>Prix {openFacets.prices ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</button>{openFacets.prices ? <div className="marketplace-facet-options">{marketplacePriceRanges.map((range) => <label key={range.id}><input type="checkbox" checked={selectedPriceRanges.includes(range.id)} onChange={() => togglePriceRange(range.id)} /><span>{range.label}</span><small>{priceCounts.get(range.id) ?? 0}</small></label>)}</div> : null}</section>
        <section className="marketplace-facet"><button type="button" className="marketplace-facet-heading" aria-expanded={openFacets.countries} onClick={() => toggleFacet('countries')}>Pays {openFacets.countries ? <ChevronUp size={15} /> : <ChevronDown size={15} />}</button>{openFacets.countries ? countries.length ? <div className="marketplace-facet-options">{(showAllCountries ? countries : countries.slice(0, 6)).map(({ name, count }) => <label key={name}><input type="checkbox" checked={selectedCountries.includes(name)} onChange={() => toggleCountry(name)} /><span>{name}</span><small>{count}</small></label>)}{countries.length > 6 ? <button type="button" className="marketplace-show-more" onClick={() => setShowAllCountries((current) => !current)}>{showAllCountries ? 'Voir moins' : 'Voir plus'}</button> : null}</div> : <p className="marketplace-facet-empty">Les pays seront affichés selon les informations renseignées par les commerçants.</p> : null}</section>
      </aside>

      <div className="marketplace-results">
        <div className="marketplace-toolbar"><div className="marketplace-result-count"><strong>{filteredProducts.length}</strong> produit{filteredProducts.length === 1 ? '' : 's'}<span>sur {products.length} au catalogue</span></div><div className="marketplace-toolbar-actions"><button type="button" className={`marketplace-mobile-filter ${mobileFiltersOpen ? 'is-active' : ''}`} onClick={() => setMobileFiltersOpen((current) => !current)}><Filter size={15} /> Filtres{hasActiveFilters ? <i /> : null}</button><div className="marketplace-sort"><span id="marketplace-sort-label">Trier par</span><SelectPrimitive.Root value={sort} onValueChange={setSort}><SelectPrimitive.Trigger className="marketplace-sort-trigger" aria-labelledby="marketplace-sort-label"><SelectPrimitive.Value /><SelectPrimitive.Icon><ChevronDown size={14} /></SelectPrimitive.Icon></SelectPrimitive.Trigger><SelectPrimitive.Portal><SelectPrimitive.Content className="marketplace-sort-menu" position="popper" side="bottom" align="end" sideOffset={6}><SelectPrimitive.Viewport>{marketplaceSortOptions.map((option) => <SelectPrimitive.Item key={option} value={option} className="marketplace-sort-option"><SelectPrimitive.ItemText>{option}</SelectPrimitive.ItemText><SelectPrimitive.ItemIndicator><Check size={14} /></SelectPrimitive.ItemIndicator></SelectPrimitive.Item>)}</SelectPrimitive.Viewport></SelectPrimitive.Content></SelectPrimitive.Portal></SelectPrimitive.Root></div><div className="marketplace-view-toggle" aria-label="Disposition des produits"><button type="button" className={viewMode === 'grid' ? 'is-active' : ''} aria-label="Affichage en grille" aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')}><Grid2X2 size={17} /></button><button type="button" className={viewMode === 'list' ? 'is-active' : ''} aria-label="Affichage en liste" aria-pressed={viewMode === 'list'} onClick={() => setViewMode('list')}><List size={18} /></button></div></div></div>
        {hasActiveFilters ? <div className="marketplace-active-filters">{selectedCategories.map((item) => <button type="button" key={`category-${item}`} onClick={() => toggleCategory(item)}>{item} <X size={12} /></button>)}{selectedCountries.map((item) => <button type="button" key={`country-${item}`} onClick={() => toggleCountry(item)}>{item} <X size={12} /></button>)}{selectedPriceRanges.map((id) => { const range = marketplacePriceRanges.find((item) => item.id === id); return range ? <button type="button" key={id} onClick={() => togglePriceRange(id)}>{range.label} <X size={12} /></button> : null; })}{query.trim() ? <button type="button" onClick={() => { setQuery(''); navigate('/marketplace'); }}>« {query} » <X size={12} /></button> : null}<button type="button" className="marketplace-clear-filters" onClick={clearFilters}>Tout effacer</button></div> : null}
        {filteredProducts.length ? <div className={`public-products-grid public-marketplace-grid ${viewMode === 'list' ? 'is-list' : ''}`}>{filteredProductsPage.pageItems.map((product) => <ProductCard product={product} marketplace list={viewMode === 'list'} key={product.id} />)}<ListPagination {...filteredProductsPage} /></div> : <div className="marketplace-empty"><Search size={23} /><h2>Aucun produit trouvé</h2><p>Essaie de modifier ta recherche ou les filtres sélectionnés.</p><button type="button" className="button button-dark" onClick={clearFilters}>Réinitialiser les filtres</button></div>}
      </div>
    </div>
  </main><PublicFooter /></>;
}

export function StorefrontPage() {
  const { id = "" } = useParams();
  const { products, session } = useOrion();
  const [store, setStore] = useState<StoreRecord | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    getStoreById(id).then((record) => { if (active) setStore(record); }).catch(() => { if (active) setStore(null); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  const storeProducts = useMemo(() => store?.proprietaireId == null ? [] : products.filter((product) => product.ownerId === store.proprietaireId), [products, store?.proprietaireId]);
  const storeProductsPage = usePagination(storeProducts);
  if (loading) return <main className="public-page storefront-page"><OrionLoader label="Chargement de la boutique…" /></main>;
  if (!store) return <main className="public-page"><EmptyState title="Boutique introuvable" copy="Cette boutique n’est pas disponible actuellement." action="Retour au marketplace" onAction={() => window.location.assign("/marketplace")} /></main>;
  return <main className="public-page storefront-page">
    <nav className="storefront-breadcrumb" aria-label="Fil d’Ariane"><Link to="/marketplace">Marketplace</Link><span>/</span><span>{store.nom}</span></nav>
    <section className="storefront-hero"><div className="storefront-hero-content"><div className="storefront-brand">{store.logo ? <img src={getUploadUrl(store.logo)} alt={`Logo ${store.nom}`} /> : <span className="storefront-initial">{store.nom.slice(0, 1)}</span>}<div><span className="storefront-eyebrow">Boutique Orion <i /> {store.category || "Créateur indépendant"}</span><h1>{store.nom}</h1><p>{store.address ? <><MapPin size={14} /> {store.address}</> : store.location && /^https?:\/\//i.test(store.location) ? <a className="storefront-map-link" href={store.location} target="_blank" rel="noreferrer"><MapPin size={14} /> Voir la localisation</a> : store.location ? <><MapPin size={14} /> {store.location}</> : "Une boutique locale sur Orion"}</p></div></div><div className="storefront-hero-count"><strong className="market-tag">{storeProducts.length} produit{storeProducts.length === 1 ? "" : "s"}</strong><span><BadgeCheck size={16} aria-hidden="true" /> Boutique vérifiée</span></div></div>{store.description ? <p className="storefront-description">{store.description}</p> : null}{storeProducts.length >= 3 ? <div className="storefront-hero-photos" aria-hidden="true">{storeProducts.slice(0, 3).map((product) => <img src={product.image} alt="" key={product.id} />)}</div> : null}</section>
    <div className="storefront-report-action"><span>Un problème avec cette boutique ?</span><ReportDialog targetType="boutique" targetId={store.id} targetName={store.nom} token={session?.token} /></div>
    <div className="storefront-products-heading"><div><span className="public-kicker">La sélection de la boutique</span><h2>Nos produits</h2></div><span>{storeProducts.length} produit{storeProducts.length === 1 ? "" : "s"}</span></div>
    {storeProducts.length ? <div className="public-products-grid">{storeProductsPage.pageItems.map((product) => <ProductCard key={product.id} product={{ ...product, store: store.nom }} marketplace />)}<ListPagination {...storeProductsPage} /></div> : <EmptyState title="Aucun produit publié" copy="Cette boutique n’a pas encore de produit disponible." action="Explorer le marketplace" onAction={() => window.location.assign("/marketplace")} />}
  </main>;
}

export function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart, products, setLiveAttribution } = useOrion();
  const [product, setProduct] = useState<Product | null>(() => products.find((item) => item.id === id) ?? null);
  const [productLoading, setProductLoading] = useState<boolean>(true);
  const productsRef = useRef(products);
  productsRef.current = products;
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [sellerStoreId, setSellerStoreId] = useState<number | null>(null);
  const [sellerStoreName, setSellerStoreName] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    // Show the cached card instantly, then replace it with the fresh record; ignore responses for a previous id.
    let active = true;
    setProduct(productsRef.current.find((item) => item.id === id) ?? null);
    setProductLoading(true);
    getProductById(Number(id))
      .then((record) => { if (active) setProduct(mapBackendProduct(record)); })
      .catch(() => { if (active) setProduct(productsRef.current.find((item) => item.id === id) ?? null); })
      .finally(() => { if (active) setProductLoading(false); });
    return () => { active = false; };
  }, [id]);
  useEffect(() => {
    let active = true;
    setSellerStoreName(null);
    if (!product) { setSellerStoreId(null); return () => { active = false; }; }
    getStores().then((stores) => {
      if (!active) return;
      const storeById = product.storeId ? stores.find((item) => item.id === product.storeId) : undefined;
      const ownedStore = product.ownerId ? stores.find((item) => item.proprietaireId === product.ownerId) : undefined;
      const resolvedStore = storeById ?? ownedStore ?? (stores.length === 1 ? stores[0] : undefined);
      setSellerStoreId(resolvedStore?.id ?? null);
      setSellerStoreName(resolvedStore?.nom ?? null);
    }).catch(() => { if (active) setSellerStoreId(null); });
    return () => { active = false; };
  }, [product?.ownerId, product?.storeId]);
  useEffect(() => { setSelectedImage(product?.image ?? null); }, [product?.id, product?.image]);
  useEffect(() => {
    const rawLiveSessionId = new URLSearchParams(location.search).get("liveSession");
    if (!rawLiveSessionId) return;
    const liveSessionId = Number(rawLiveSessionId);
    const productId = Number(id);
    if (!Number.isSafeInteger(liveSessionId) || liveSessionId <= 0 || !Number.isSafeInteger(productId) || productId <= 0) {
      setLiveAttribution(null);
      return;
    }

    let isMounted = true;
    recordLiveProductVisit(liveSessionId, productId)
      .then(() => { if (isMounted) setLiveAttribution(liveSessionId); })
      .catch((error: unknown) => {
        console.error("Live product visit tracking failed.", error);
        if (isMounted) setLiveAttribution(null);
      });
    return () => { isMounted = false; };
  }, [id, location.search, setLiveAttribution]);
  const [quantity, setQuantity] = useState<number>(1);
  const [added, setAdded] = useState<boolean>(false);
  const { isFavorite, toggleFavorite } = useFavoriteProduct(product?.id);
  useEffect(() => { setQuantity(1); setAdded(false); }, [id]);
  useEffect(() => {
    // The catalog may arrive after a failed detail request: use it instead of leaving « introuvable ».
    if (product || productLoading) return;
    const cached = products.find((item) => item.id === id);
    if (cached) setProduct(cached);
  }, [products, product, productLoading, id]);
  if (!product && productLoading) return <main className="public-page"><OrionLoader label="Chargement du produit…" /></main>;
  if (!product) return <main className="public-page"><EmptyState title="Produit introuvable" copy="Ce produit n'est pas disponible actuellement." action="Retour à la marketplace" onAction={() => navigate("/marketplace")} /></main>;
  const productImages = Array.from(new Set([product.image, ...(product.secondaryImages ?? [])].filter(Boolean)));
  const others = products.filter((item) => item.id !== product.id);
  const fromStall = others.filter((item) => (product.ownerId != null && item.ownerId === product.ownerId) || (product.storeId != null && item.storeId === product.storeId));
  const related = fromStall.length >= 2 ? { sameStall: true, items: fromStall.slice(0, 4) } : { sameStall: false, items: [...others.filter((item) => item.category === product.category), ...others.filter((item) => item.category !== product.category)].slice(0, 4) };
  const addProduct = (): void => { addToCart(product, quantity); setAdded(true); toast.success(`${quantity} × ${product.name} ajouté${quantity > 1 ? 's' : ''} au panier.`); };
  return <><main className="public-page product-detail-page"><button type="button" className="back-link" onClick={() => navigate(-1)}><ChevronLeft size={16} /> Retour à la marketplace</button><div className="product-detail-grid"><div className="product-detail-gallery"><div className="product-detail-main-image"><img src={selectedImage || product.image} alt={product.name} /><button type="button" className={`product-save product-detail-save ${isFavorite ? "is-favorite" : ""}`} aria-label={isFavorite ? `Retirer ${product.name} des favoris` : `Ajouter ${product.name} aux favoris`} aria-pressed={isFavorite} onClick={toggleFavorite}><Heart size={17} fill={isFavorite ? "currentColor" : "none"} /></button><span className="product-gallery-label">{product.category}</span></div><div className="product-detail-thumb-row">{productImages.map((image, index) => <button type="button" key={`${image}-${index}`} className={`product-thumb ${(selectedImage || product.image) === image ? "is-active" : ""}`} onClick={() => setSelectedImage(image)} aria-label={`Afficher l’image ${index + 1} de ${product.name}`}><img src={image} alt="" /></button>)}</div></div><div className="product-detail-copy"><div className="product-detail-brand"><span className="company-avatar">{(sellerStoreName || product.store).slice(0, 1)}</span>{sellerStoreId ? <Link to={`/store/${sellerStoreId}`} className="storefront-product-link">{sellerStoreName || product.store}</Link> : <span>{sellerStoreName || product.store}</span>}<BadgeCheck size={15} />{sellerStoreId ? <Link to={`/store/${sellerStoreId}`} className="product-store-visit"><Store size={13} /> Voir la boutique</Link> : null}</div><span className="public-kicker">{product.category}</span><h1>{product.name}</h1><p className="product-detail-description">{product.description}</p><ProductPrice product={product} className="product-detail-price" /><div className={`product-stock ${product.stock > 0 ? "" : "is-out"}`}><span className="stock-dot" /> {product.stock > 0 ? `En stock · ${product.stock} disponible${product.stock > 1 ? "s" : ""}` : "Rupture de stock"}</div><div className="product-purchase-row"><div className="quantity-control"><button type="button" onClick={() => setQuantity((current) => Math.max(1, current - 1))} aria-label="Diminuer la quantité"><Minus size={15} /></button><span>{quantity}</span><button type="button" onClick={() => setQuantity((current) => Math.min(product.stock, current + 1))} aria-label="Augmenter la quantité"><Plus size={15} /></button></div><button type="button" className="public-primary-button product-buy-button" onClick={addProduct}><ShoppingCart size={17} /> {added ? "Ajouté au panier" : "Ajouter au panier"}</button></div><ul className="product-trust"><li><ShieldCheck size={18} aria-hidden="true" /><span><b>Argent protégé</b> jusqu’à la remise</span></li><li><Truck size={18} aria-hidden="true" /><span><b>Remise par code QR</b> au vendeur</span></li><li><Headphones size={18} aria-hidden="true" /><span><b>Service client</b> 7j/7</span></li></ul></div></div>{related.items.length ? <section className="product-related"><div className="public-section-heading"><div><h2>{related.sameStall ? "Sur le même étal" : "Vous aimerez aussi"}</h2><p>{related.sameStall ? `D’autres produits de ${sellerStoreName || product.store}.` : `D’autres produits de la catégorie ${product.category}.`}</p></div>{sellerStoreId && related.sameStall ? <Link to={`/store/${sellerStoreId}`} className="public-text-link">Visiter la boutique</Link> : <Link to="/marketplace" className="public-text-link">Tout le marché</Link>}</div><div className="public-products-grid home-products-grid">{related.items.map((item) => <ProductCard product={item} key={item.id} />)}</div></section> : null}</main><PublicFooter /></>;
}

export function OpportunitiesPage() {
  const [query, setQuery] = useState<string>("");
  const [type, setType] = useState<string>("Toutes");
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const { session } = useOrion();

  useEffect(() => {
    let isMounted = true;

    getMissions()
      .then((response) => {
        if (!isMounted || response.length === 0) return;

        setOpportunities(response.map(mapMissionToOpportunity));
      })
      .catch(() => undefined);

    return () => {
      isMounted = false;
    };
  }, []);

  const filtered: OpportunityRecord[] = opportunities.filter((item) => {
    const matchesType: boolean = type === "Toutes" || item.type === type;
    const matchesQuery: boolean = !query || `${item.title} ${item.company} ${item.location}`.toLowerCase().includes(query.toLowerCase());
    return matchesType && matchesQuery;
  });
  const filteredPage = usePagination(filtered);
  // Types réellement publiés, avec leur nombre de missions
  const typeCounts = [...opportunities.reduce((map, item) => map.set(item.type, (map.get(item.type) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const types: string[] = ["Toutes", ...typeCounts.map(([name]) => name)];

  return <><main className="public-page opportunities-page"><section className="jobs-hero"><div className="jobs-hero-copy"><h1>Le tableau des missions</h1><p>Des commerçants cherchent du renfort : vente, livraison, photo, gestion. Postulez en ligne, le commerçant vous répond sur Orion.</p><Link to={session ? "/dashboard/opportunities" : "/register"} className="public-primary-button">Publier une mission <ArrowRight size={18} aria-hidden="true" /></Link></div><aside className="jobs-hero-board" aria-label="Missions par type"><strong className="market-tag">{opportunities.length ? `${opportunities.length} mission${opportunities.length > 1 ? "s" : ""} ouverte${opportunities.length > 1 ? "s" : ""}` : "Le tableau est libre"}</strong>{typeCounts.length ? null : <p className="jobs-board-empty">Aucune mission pour l’instant. Commerçant ? Publiez la première.</p>}<ul>{typeCounts.slice(0, 5).map(([name, count]) => <li key={name}><button type="button" className={type === name ? "is-active" : ""} aria-pressed={type === name} onClick={() => setType(type === name ? "Toutes" : name)}><span>{name}</span><b>{count}</b></button></li>)}</ul></aside></section><div className="opportunities-tools"><div className="public-search"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une mission..." aria-label="Rechercher une opportunité" /></div><div className="opportunity-type-pills">{types.map((item) => <button type="button" key={item} className={type === item ? "is-active" : ""} onClick={() => setType(item)}>{item}</button>)}</div></div><div className="opportunities-count"><span>{filtered.length} opportunités ouvertes</span><span>Mis à jour aujourd'hui</span></div>{filtered.length > 0 ? <><ul className="mission-board mission-board-page">{filteredPage.pageItems.map((item) => <OpportunityRow opportunity={item} key={item.id} />)}</ul><ListPagination {...filteredPage} /></> : <EmptyState title="Aucune opportunité trouvée" copy={opportunities.length ? "Essayez un autre mot-clé ou un autre type de mission." : "Aucune mission n'est publiée pour le moment."} action="Réinitialiser les filtres" onAction={() => { setQuery(""); setType("Toutes"); }} />}</main><PublicFooter /></>;
}

export function OpportunityDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { session } = useOrion();
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>("");
  const [applied, setApplied] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [applicationError, setApplicationError] = useState<string>("");

  useEffect(() => {
    let isMounted = true;
    const missionId = Number(id);
    setOpportunities([]);
    setLoadError("");
    setIsLoading(true);

    if (!Number.isInteger(missionId) || missionId <= 0) {
      setLoadError("L’identifiant de cette opportunité est invalide.");
      setIsLoading(false);
      return () => { isMounted = false; };
    }

    getMissionById(missionId)
      .then((mission) => { if (isMounted) setOpportunities([mapMissionToOpportunity(mission)]); })
      .catch((error: unknown) => { if (isMounted) setLoadError(error instanceof Error ? error.message : "Cette opportunité est introuvable."); })
      .finally(() => { if (isMounted) setIsLoading(false); });

    return () => {
      isMounted = false;
    };
  }, [id]);

  useEffect(() => {
    let isMounted = true;
    setApplied(false);
    if (!session?.token || !id || session.role !== "UTILISATEUR") return () => { isMounted = false; };
    getMyMissionApplication(Number(id), session.token)
      .then((application) => { if (isMounted) setApplied(Boolean(application)); })
      .catch(() => undefined);
    return () => { isMounted = false; };
  }, [id, session?.token, session?.role]);

  const opportunity: OpportunityRecord | undefined = opportunities.find((item) => item.id === id);
  if (isLoading) return <><main className="public-page opportunity-detail-page"><OrionLoader label="Chargement de l’opportunité…" /></main><PublicFooter /></>;
  if (!opportunity) return <><main className="public-page opportunity-detail-page"><EmptyState title="Opportunité introuvable" copy={loadError || "Cette mission n’existe pas ou n’est plus disponible."} action="Retour aux opportunités" onAction={() => navigate("/opportunities")} icon={<BriefcaseBusiness size={30} />} /></main><PublicFooter /></>;
  const handleApply = async (): Promise<void> => {
    if (!session) {
      navigate("/login", { state: { from: `/opportunities/${opportunity.id}` } });
      return;
    }

    setIsApplying(true);
    setApplicationError("");

    try {
      await applyToMission(Number(id ?? opportunity.id), "Candidature envoyée depuis Orion.", session.token);
      setApplied(true);
      toast.success("Votre candidature a bien été envoyée.");
    } catch (error) {
      setApplicationError(error instanceof Error ? error.message : "Impossible d’envoyer votre candidature.");
    } finally {
      setIsApplying(false);
    }
  };
  return <><main className="public-page opportunity-detail-page"><button type="button" className="back-link" onClick={() => navigate(-1)}><ChevronLeft size={16} /> Retour aux opportunités</button><div className="opportunity-detail-hero">
    <div className="opportunity-detail-placeholder">
     <span className="mission-type">{opportunity.type}</span><BriefcaseBusiness size={46} strokeWidth={1.5} aria-hidden="true" /><strong className="market-tag">{opportunity.amount.split(" · ")[0]}</strong>{opportunity.amount.split(" · ")[1] ? <small>{opportunity.amount.split(" · ")[1]}</small> : null}</div><div className="opportunity-detail-main"><div className="opportunity-company large"><span className="company-avatar">{opportunity.company.slice(0, 1)}</span><span>{opportunity.company}</span><BadgeCheck size={15} /></div><h1>{opportunity.title}</h1><div className="opportunity-detail-facts"><span><MapPin size={16} /> {opportunity.location}</span><span><Banknote size={16} /> {opportunity.amount}</span><span><Package size={16} /> {opportunity.duration}</span></div><p>{opportunity.description}</p><div className="opportunity-detail-actions"><button type="button" className="public-primary-button" onClick={handleApply} disabled={isApplying || applied}>{applied ? <><Check size={17} /> Candidature envoyée</> : isApplying ? "Envoi..." : <>Candidater à cette opportunité <ArrowRight size={17} /></>}</button><button type="button" className="public-secondary-button" onClick={() => session ? navigate("/dashboard/messages") : navigate("/login", { state: { from: `/opportunities/${opportunity.id}` } })}><Send size={16} /> Poser une question</button></div>{applicationError ? <p className="auth-error">{applicationError}</p> : null}</div></div><div className="opportunity-detail-columns"><article><span className="public-kicker">À propos de la mission</span><h2>La mission en détail</h2><p>{opportunity.description}</p>{opportunity.requirements?.length ? <><span className="public-kicker">Prérequis</span><ul className="detail-check-list">{opportunity.requirements.map((requirement) => <li key={requirement}><Check size={15} /> {requirement}</li>)}</ul></> : null}</article><aside className="opportunity-side-card"><span className="public-kicker">À retenir</span><div><strong>{opportunity.amount}</strong><span>Rémunération</span></div><div><strong>{opportunity.duration}</strong><span>Durée estimée</span></div><div><strong>Vérifiée</strong><span>Entreprise validée</span></div></aside></div><section className="mission-steps"><h2>Comment ça se passe</h2><ol className="home-sell-steps"><li><strong>Vous postulez</strong><span>Un clic sur « Candidater » envoie votre profil au commerçant.</span></li><li><strong>Vous échangez</strong><span>Le commerçant vous répond dans votre messagerie Orion.</span></li><li><strong>Vous commencez</strong><span>Vous fixez ensemble le début de la mission.</span></li></ol></section></main><PublicFooter /></>;
}

export function CartPage() {
  const navigate = useNavigate();
  const { cart, cartCount, cartTotal, updateCartQuantity, removeFromCart, products } = useOrion();
  const suggestions = products.filter((product) => !cart.some((line) => line.product.id === product.id)).slice(0, 4);
  return <><main className="public-page cart-page"><div className="public-page-heading compact"><div><h1>Votre panier</h1><p>Vérifiez vos articles, puis payez par Mobile Money. Le vendeur n’est payé qu’à la remise du colis.</p></div><strong className="market-tag heading-tag">{cartCount} article{cartCount > 1 ? "s" : ""}</strong></div>{cart.length === 0 ? <EmptyState title="Votre panier est encore vide" copy="Explorez la marketplace pour trouver les objets et produits qui vous ressemblent." action="Découvrir la marketplace" onAction={() => navigate("/marketplace")} icon={<ShoppingBag size={30} />} /> : <div className="cart-layout"><div className="cart-lines">{cart.map((line) => <div className="cart-line" key={line.product.id}><img src={line.product.image} alt="" /><div className="cart-line-copy"><span>{line.product.store}</span><h3>{line.product.name}</h3><p><ProductPrice product={line.product} /></p></div><div className="quantity-control"><button type="button" onClick={() => updateCartQuantity(line.product.id, line.quantity - 1)} aria-label="Diminuer"><Minus size={14} /></button><span>{line.quantity}</span><button type="button" onClick={() => updateCartQuantity(line.product.id, line.quantity + 1)} aria-label="Augmenter"><Plus size={14} /></button></div><strong>{formatCfa(getSellingPrice(line.product) * line.quantity)}</strong><button type="button" className="remove-line" onClick={() => removeFromCart(line.product.id)} aria-label={`Supprimer ${line.product.name}`}><Trash2 size={16} /></button></div>)}</div><aside className="cart-summary order-ticket"><h2>Votre ticket</h2><div className="cart-summary-row"><span>Sous-total</span><strong>{formatCfa(cartTotal)}</strong></div><div className="cart-summary-row"><span>Livraison</span><span>Calculée au paiement</span></div><div className="cart-summary-total"><span>Total estimé</span><strong>{formatCfa(cartTotal)}</strong></div><button type="button" className="public-primary-button checkout-button" onClick={() => navigate("/checkout")}>Passer au paiement <ArrowRight size={17} /></button><ul className="ticket-trust"><li><ShieldCheck size={16} aria-hidden="true" /> Argent protégé jusqu’à la remise</li><li><Truck size={16} aria-hidden="true" /> Remise par code QR</li></ul></aside></div>}{suggestions.length ? <section className="public-section cart-suggestions"><div className="public-section-heading"><div><h2>{cart.length ? "À ajouter à votre panier" : "Les produits du moment"}</h2></div><Link to="/marketplace" className="public-text-link">Tout le marché</Link></div><div className="public-products-grid home-products-grid">{suggestions.map((product) => <ProductCard product={product} key={product.id} />)}</div></section> : null}</main><PublicFooter /></>;
}

function DeliveryQuoteBox({ quote }: { quote: { loading: boolean; data: DeliveryQuote | null; error: string } }) {
  if (quote.error) return <p className="delivery-quote is-error" role="alert">{quote.error}</p>;
  if (!quote.data) return <p className="delivery-quote">Calcul du prix de livraison…</p>;
  const { distanceKm, nuit, total } = quote.data;
  return <p className="delivery-quote" aria-live="polite"><span>Livraison · environ {distanceKm.toLocaleString("fr-FR")} km{nuit ? " · tarif de nuit" : ""}</span><strong>{formatCfa(total)}</strong></p>;
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, cart, cartTotal, clearCart, liveAttribution, setLiveAttribution, logout } = useOrion();
  const [customer, setCustomer] = useState<AuthUser | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string>("");
  /** Retour de FedaPay : page de résultat (vérification, confirmé, refusé, en attente) à la place du formulaire. */
  const [payment, setPayment] = useState<{ state: "checking" | "success" | "failed" | "pending"; reference: string; mission: boolean } | null>(null);
  const [deliveryLocation, setDeliveryLocation] = useState<string>("");
  const [receptionMode, setReceptionMode] = useState<"retrait" | "livraison">("retrait");
  const [deliveryPoint, setDeliveryPoint] = useState<MapPoint | null>(null);
  const [quote, setQuote] = useState<{ loading: boolean; data: DeliveryQuote | null; error: string }>({ loading: false, data: null, error: "" });
  const cartIds = cart.map((line) => Number(line.product.id)).join(",");

  // Prix de la livraison recalculé quand le point ou le panier change.
  useEffect(() => {
    if (receptionMode !== "livraison" || !deliveryPoint || !session?.token || !cartIds) { setQuote({ loading: false, data: null, error: "" }); return; }
    let active = true;
    setQuote((current) => ({ ...current, loading: true, error: "" }));
    const timer = window.setTimeout(() => {
      getDeliveryQuote(session.token, cartIds.split(",").map(Number), deliveryPoint)
        .then((data) => { if (active) setQuote({ loading: false, data, error: "" }); })
        .catch((error: unknown) => { if (active) setQuote({ loading: false, data: null, error: error instanceof Error ? error.message : "Prix de livraison indisponible." }); });
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [receptionMode, deliveryPoint, session?.token, cartIds]);
  const deliveryFee = receptionMode === "livraison" ? quote.data?.total ?? 0 : 0;
  const orderTotal = cartTotal + deliveryFee;

  useEffect(() => {
    const callbackReference = new URLSearchParams(location.search).get("fedapay_reference");
    if (!session?.token) {
      setProfileLoading(false);
      if (!callbackReference) navigate("/login", { replace: true, state: { from: `${location.pathname}${location.search}` } });
      return;
    }
    let isMounted = true;
    getCurrentUser(session.token)
      .then((profile) => { if (isMounted) setCustomer(profile); })
      .catch((error) => {
        if (!isMounted) return;
        const message = error instanceof Error ? error.message : "Impossible de charger ton profil.";
        if (/token invalide|token.*expir|jwt expired/i.test(message)) {
          logout();
          navigate("/login", { replace: true, state: { from: `${location.pathname}${location.search}` } });
          return;
        }
        setCheckoutError(message);
      })
      .finally(() => { if (isMounted) setProfileLoading(false); });
    return () => { isMounted = false; };
  }, [session?.token, location.search, navigate]);

  useEffect(() => {
    const reference = new URLSearchParams(location.search).get("fedapay_reference");
    if (!reference) return;
    const missionPayment = new URLSearchParams(location.search).get("purpose") === "mission";
    setPayment({ state: "checking", reference, mission: missionPayment });
    setCheckoutError("");
    const returnToMobile = () => {
      if (new URLSearchParams(location.search).get("orion_mobile") === "1") {
        const missionPayment = new URLSearchParams(location.search).get('purpose') === 'mission';
        window.location.assign(`orionmobile://checkout?fedapay_reference=${encodeURIComponent(reference)}${missionPayment ? '&purpose=mission' : ''}`);
        return true;
      }
      return false;
    };
    let isMounted = true;
    let attempts = 0;
    let timeout: number | undefined;
    const check = async () => {
      try {
        const transaction = await checkFedaPayPayment(reference);
        if (!isMounted) return;
        if (transaction.purpose === 'MISSION_PUBLICATION') {
          if (transaction.status === 'SUCCESS' && transaction.mission?.publicationPayee) {
            if (new URLSearchParams(location.search).get('orion_mobile') === '1') {
              window.location.assign(`orionmobile://checkout?fedapay_reference=${encodeURIComponent(reference)}&purpose=mission`);
              return;
            }
            setPayment({ state: "success", reference, mission: true });
            return;
          }
          if (transaction.status === 'FAILED' || transaction.status === 'REFUNDED') {
            if (new URLSearchParams(location.search).get('orion_mobile') === '1') {
              window.location.assign(`orionmobile://checkout?fedapay_reference=${encodeURIComponent(reference)}&purpose=mission`);
              return;
            }
            setPayment({ state: "failed", reference, mission: true });
            return;
          }
        }
        if (transaction.status === "SUCCESS" || transaction.vente?.statut === "payee") {
          if (returnToMobile()) return;
          clearCart();
          setLiveAttribution(null);
          setPayment({ state: "success", reference, mission: false });
          return;
        }
        if (transaction.status === "FAILED" || transaction.status === "REFUNDED" || transaction.vente?.statut === "echouee" || transaction.vente?.statut === "remboursee") {
          if (returnToMobile()) return;
          setPayment({ state: "failed", reference, mission: false });
          return;
        }
      } catch (error) {
        console.error("FedaPay payment status check failed.", error);
      }
      attempts += 1;
      if (attempts < 12) timeout = window.setTimeout(() => { void check(); }, 2500);
      else {
        if (returnToMobile()) return;
        setPayment({ state: "pending", reference, mission: missionPayment });
      }
    };
    void check();
    return () => {
      isMounted = false;
      if (timeout !== undefined) window.clearTimeout(timeout);
    };
  }, [location.search, clearCart, navigate, setLiveAttribution]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (cart.length === 0) {
      setCheckoutError("Ton panier est vide.");
      return;
    }
    if (!session?.token || !customer) {
      setCheckoutError("Connecte-toi et complète ton profil avant de payer.");
      return;
    }
    if (receptionMode === "livraison") {
      if (!deliveryPoint) { setCheckoutError("Place l’épingle sur ton lieu de livraison."); return; }
      if (!quote.data) { setCheckoutError(quote.error || "Attends le calcul du prix de livraison."); return; }
    } else if (!deliveryLocation.trim()) {
      setCheckoutError("Indique ton adresse avec un lien Google Maps ou ta position actuelle.");
      return;
    }
    setIsSubmitting(true);
    setCheckoutError("");

    try {
      const payment = await createFedaPayPayment({
        produitIds: cart.map((line) => Number(line.product.id)),
        quantites: cart.map((line) => line.quantity),
        platform: "web",
        ...(receptionMode === "livraison" && deliveryPoint
          ? { latitude: deliveryPoint.latitude, longitude: deliveryPoint.longitude }
          : { adresseLivraison: deliveryLocation.trim() }),
        modeLivraison: receptionMode,
        ...(liveAttribution ? { liveSessionId: liveAttribution } : {}),
      }, session.token);
      window.location.assign(payment.payment_url);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible d’initialiser le paiement FedaPay.";
      if (/token invalide|token.*expir|jwt expired/i.test(message)) {
        logout();
        navigate("/login", { replace: true, state: { from: "/checkout" } });
      } else {
        setCheckoutError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };
  if (payment) {
    const content = {
      checking: { icon: <LoaderCircle size={34} className="payment-result-spin" />, kicker: "Un instant", title: "Vérification du paiement…", text: "Nous attendons la confirmation de FedaPay. Ne fermez pas cette page." },
      success: { icon: <CircleCheckBig size={34} />, kicker: "Paiement confirmé", title: payment.mission ? "Votre opportunité est publiée." : "Merci, votre commande est payée.", text: payment.mission ? "Elle est maintenant visible par tous sur Orion." : "Le vendeur est prévenu. Suivez-la et confirmez la remise depuis Mes commandes." },
      failed: { icon: <CircleX size={34} />, kicker: "Paiement refusé", title: "Le paiement n’a pas abouti.", text: "Aucun montant n’a été retenu. Vous pouvez réessayer, avec un autre numéro Mobile Money si besoin." },
      pending: { icon: <Clock3 size={34} />, kicker: "En attente", title: "Paiement pas encore confirmé.", text: "FedaPay n’a pas encore confirmé le paiement. Vérifiez à nouveau dans quelques instants : votre référence est conservée." },
    }[payment.state];
    const primary = payment.state === "success"
      ? <button type="button" className="public-primary-button" onClick={() => navigate(payment.mission ? "/dashboard/opportunities" : "/dashboard/orders", { replace: true })}>{payment.mission ? "Voir mes opportunités" : "Voir ma commande"} <ArrowRight size={17} /></button>
      : payment.state === "failed"
        ? <button type="button" className="public-primary-button" onClick={() => navigate(payment.mission ? "/dashboard/opportunities" : "/cart", { replace: true })}>{payment.mission ? "Retour à mes opportunités" : "Retour au panier"} <ArrowRight size={17} /></button>
        : payment.state === "pending"
          ? <button type="button" className="public-primary-button" onClick={() => window.location.reload()}>Vérifier à nouveau <ArrowRight size={17} /></button>
          : null;
    return <><main className="public-page checkout-page"><section className={`payment-result is-${payment.state}`} aria-live="polite">
      <span className="payment-result-icon">{content.icon}</span>
      <span className="public-kicker">{content.kicker}</span>
      <h1>{content.title}</h1>
      <p>{content.text}</p>
      <small className="payment-result-reference">Référence : {payment.reference}</small>
      {primary ? <div className="payment-result-actions">{primary}{payment.state !== "checking" ? <button type="button" className="button button-quiet" onClick={() => navigate("/", { replace: true })}>Retour à l’accueil</button> : null}</div> : null}
    </section></main><PublicFooter /></>;
  }

  return <><main className="public-page checkout-page"><button type="button" className="back-link" onClick={() => navigate("/cart")}><ChevronLeft size={16} /> Retour au panier</button><div className="checkout-heading"><div><h1>Finaliser votre commande</h1><p>Paiement sécurisé par FedaPay, en Mobile Money.</p></div><div className="checkout-stepper"><span className="is-done">1 Panier</span><i /><span className="is-active">2 Paiement</span><i /><span>3 Confirmation</span></div></div><div className="checkout-layout"><form className="checkout-form" noValidate onSubmit={handleSubmit}><section className="checkout-section"><div className="checkout-section-title"><span>01</span><div><h2>Compte et livraison</h2><p>Tes coordonnées viennent de ton profil Orion. Indique où livrer ta commande.</p></div></div>{profileLoading ? <OrionLoader label="Chargement de ton profil…" /> : customer ? <div className="form-grid"><label>Prénom<input readOnly value={customer.prenom ?? ""} /></label><label>Nom<input readOnly value={customer.nom ?? ""} /></label><label className="form-full">E-mail<input readOnly value={customer.email} /></label><label className="form-full">Téléphone<input readOnly value={customer.contact ?? "Non renseigné"} /></label><fieldset className="form-full checkout-reception"><legend>Comment veux-tu recevoir ta commande ?</legend><label className={receptionMode === "retrait" ? "is-active" : ""}><input type="radio" name="reception" value="retrait" checked={receptionMode === "retrait"} onChange={() => setReceptionMode("retrait")} /><strong>Retrait en boutique</strong><small>Tu récupères la commande chez le vendeur avec ton code QR.</small></label><label className={receptionMode === "livraison" ? "is-active" : ""}><input type="radio" name="reception" value="livraison" checked={receptionMode === "livraison"} onChange={() => setReceptionMode("livraison")} /><strong>Me faire livrer</strong><small>Un livreur partenaire d’Orion t’apporte la commande à l’adresse indiquée.</small></label></fieldset>{receptionMode === "livraison" ? <div className="form-full checkout-delivery-map"><span className="checkout-field-label">Où livrer ?</span><MapPointPicker value={deliveryPoint} onChange={setDeliveryPoint} hint="Le livreur viendra à ce point exact." />{deliveryPoint ? <DeliveryQuoteBox quote={quote} /> : null}</div> : <label className="form-full">Ton adresse<LocationField required value={deliveryLocation} onChange={setDeliveryLocation} token={session?.token} /><small>Collez un lien Google Maps ou utilisez votre position actuelle.</small></label>}</div> : <p className="auth-error">{checkoutError || "Connecte-toi pour utiliser les informations de ton compte."}</p>}</section><section className="checkout-section"><div className="checkout-section-title"><span>02</span><div><h2>Paiement</h2><p>Tu seras redirigé vers la page sécurisée FedaPay pour valider la transaction.</p></div></div><div className="secure-note"><LockKeyhole size={14} /> Orion ne collecte aucune donnée bancaire.</div></section>{checkoutError && customer ? <p className="auth-error" role="alert">{checkoutError}</p> : null}<button type="submit" disabled={isSubmitting || profileLoading || !customer || cart.length === 0} className="public-primary-button checkout-submit">{isSubmitting ? "Redirection vers FedaPay…" : <>Payer {formatCfa(orderTotal)} <LockKeyhole size={16} /></>}</button></form><aside className="checkout-order-summary order-ticket"><h2>Votre ticket</h2>{cart.length === 0 ? <p className="empty-checkout">Votre panier est vide. <Link to="/marketplace">Retourner à la marketplace.</Link></p> : cart.map((line) => <div className="checkout-order-line" key={line.product.id}><img src={line.product.image} alt="" /><div><strong>{line.product.name}</strong><span>{line.quantity} × {formatCfa(getSellingPrice(line.product))}</span></div></div>)}{receptionMode === "livraison" ? <div className="cart-summary-row"><span>Livraison</span>{quote.data ? <strong>{formatCfa(quote.data.total)}</strong> : <span>{deliveryPoint ? "Calcul…" : "Placez l’épingle"}</span>}</div> : null}<div className="checkout-summary-total"><span>Total</span><strong>{formatCfa(orderTotal)}</strong></div><div className="secure-note"><LockKeyhole size={14} /> Paiement sécurisé par FedaPay</div></aside></div></main><PublicFooter /></>;
}

export function PurchasesPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useOrion();
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const purchasesPage = usePagination(purchases);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("payment") !== "confirmed") return;
    const reference = params.get("reference");
    toast.success(reference ? `Paiement confirmé · commande ${reference}` : "Paiement confirmé. Votre commande est dans Mes achats.");
    navigate("/purchases", { replace: true });
  }, [location.search, navigate]);

  useEffect(() => {
    if (!session?.token) {
      navigate("/login", { replace: true, state: { from: "/purchases" } });
      setLoading(false);
      return;
    }
    let isMounted = true;
    getMyPurchases(session.token)
      .then((records) => { if (isMounted) setPurchases(records); })
      .catch((loadError) => { if (isMounted) setError(loadError instanceof Error ? loadError.message : "Impossible de charger tes achats."); })
      .finally(() => { if (isMounted) setLoading(false); });
    return () => { isMounted = false; };
  }, [session?.token, navigate]);

  return <><main className="public-page"><div className="public-page-heading compact"><div><h1>Mes achats</h1><p>Retrouve ici les commandes associées à ton compte Orion, avec leur statut.</p></div>{purchases.length ? <strong className="market-tag heading-tag">{purchases.length} commande{purchases.length > 1 ? "s" : ""}</strong> : null}</div>{loading ? <OrionLoader label="Chargement de tes achats…" /> : error ? <p className="auth-error" role="alert">{error}</p> : purchases.length === 0 ? <EmptyState title="Aucun achat pour le moment" copy="Tes commandes payées apparaîtront ici." action="Découvrir la marketplace" onAction={() => navigate("/marketplace")} icon={<ShoppingBag size={30} />} /> : <div className="purchase-list">{purchasesPage.pageItems.map((purchase) => <article className="purchase-card" key={purchase.id}><div><span className="purchase-ref">{purchase.reference || `Commande n° ${purchase.id}`}</span><h2>{purchase.produits?.map((product) => product.nom).join(", ") || "Commande Orion"}</h2><p>{new Date(purchase.date_achat).toLocaleDateString("fr-FR")}</p></div><div><strong>{formatCfa(purchase.prix_total)}</strong><span className="purchase-status">{purchaseStatusLabel(purchase.statut)}</span></div></article>)}<ListPagination {...purchasesPage} /></div>}</main><PublicFooter /></>;
}


export function ProfileSelectionPage() {
  const navigate = useNavigate();
  const { session } = useOrion();
  if (session) return <Navigate to="/dashboard" replace />;
  const choose = (role: UserRole): void => navigate("/register", { state: { role } });
  return <main className="onboarding-shell"><OrionBrand className="onboarding-brand" /><div className="onboarding-center"><span className="public-kicker">Avant de créer votre compte</span><h1>Quel est votre<br /><em>prochain chapitre ?</em></h1><p>Choisissez votre profil. Ce rôle sera associé à votre compte dès sa création et ne pourra plus être modifié.</p><div className="profile-choice-grid"><button type="button" onClick={() => choose("COMMERCANT")}><span className="profile-choice-icon icon-store"><Store size={28} /></span><span><strong>Je développe mon commerce</strong><small>Je vends des produits, je gère une boutique et je crée des opportunités.</small></span><ArrowUpRight size={18} /></button><button type="button" onClick={() => choose("UTILISATEUR")}><span className="profile-choice-icon icon-entrepreneur"><BriefcaseBusiness size={28} /></span><span><strong>Je fais grandir mon activité</strong><small>Je trouve des missions, je rencontre des entreprises et je construis mon réseau.</small></span><ArrowUpRight size={18} /></button></div></div><p className="onboarding-footnote">Vous êtes un administrateur ? <ContactEmail email="orionmarket9@gmail.com" className="onboarding-footnote-link">Contactez notre équipe</ContactEmail></p></main>;
}

export function StoreSelectionPage() {
  const navigate = useNavigate();
  const { activeStoreId, setActiveStoreId, session } = useOrion();
  const [stores, setStores] = useState<Array<{ id: string; name: string; category: string; location: string; color: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!session?.token) return;
    let isMounted = true;
    setLoading(true);
    setLoadError("");
    getMyStores(session.token)
      .then((response: StoreRecord[]) => {
        if (!isMounted) return;
        setStores(response.map((store) => ({
          id: String(store.id),
          name: store.nom,
          category: store.category ?? "Boutique",
          location: store.address ?? store.location ?? "Afrique",
          color: store.id % 2 === 0 ? "store-card-gold" : "store-card-coral",
        })));
      })
      .catch((reason: unknown) => {
        if (!isMounted) return;
        setStores([]);
        setLoadError(reason instanceof Error ? reason.message : "Impossible de charger vos boutiques.");
      })
      .finally(() => { if (isMounted) setLoading(false); });
    return () => { isMounted = false; };
  }, [session?.token, reloadKey]);

  const storeLimitReached = stores.length >= 1;
  return <main className="onboarding-shell store-selection-shell"><OrionBrand className="onboarding-brand" /><div className="onboarding-center"><span className="public-kicker">Espace commerçant</span><h1>Choisissez votre<br /><em>boutique active.</em></h1><p>Vous pourrez changer de boutique à tout moment depuis la barre latérale.</p>{loading ? <OrionLoader label="Chargement de vos boutiques…" /> : loadError ? <div className="store-selection-error" role="alert"><p>Impossible de vérifier vos boutiques : {loadError}</p><button type="button" className="button button-dark" onClick={() => setReloadKey((current) => current + 1)}>Réessayer</button></div> : <><div className="store-selection-grid">{stores.map((store) => <button type="button" key={store.id} className={`store-selection-card ${activeStoreId === store.id ? "is-active" : ""}`} onClick={() => { setActiveStoreId(store.id); navigate("/dashboard"); }}><span className={`store-card-art ${store.color}`}><Store size={28} /></span><span><strong>{store.name}</strong><small>{store.category}</small><small><MapPin size={12} /> {store.location}</small></span>{activeStoreId === store.id ? <span className="store-selected-check"><Check size={15} /></span> : <ArrowUpRight size={17} />}</button>)}{stores.length > 0 ? <button type="button" disabled={storeLimitReached} className={`store-selection-card add-store-card ${storeLimitReached ? "is-disabled" : ""}`} onClick={() => navigate("/dashboard/stores/add")} title={storeLimitReached ? "Vous ne pouvez gérer qu’une boutique par compte." : "Créer une boutique"}><span className="store-card-art store-card-empty"><Plus size={26} /></span><span><strong>Créer une boutique</strong><small>{storeLimitReached ? "Vous ne pouvez gérer qu’une boutique par compte." : "Ajouter un nouvel espace de vente"}</small></span>{storeLimitReached ? <span aria-hidden="true">—</span> : <ArrowUpRight size={17} />}</button> : null}</div>{stores.length === 0 ? <div className="store-selection-empty"><p>Aucune boutique n’est associée à ce compte commerçant.</p><button type="button" className="button button-dark" onClick={() => navigate("/dashboard/stores/add")}>Créer une boutique</button></div> : null}</>}</div></main>;
}
function EmptyState({ title, copy, action, onAction, icon = <Search size={30} /> }: { title: string; copy: string; action: string; onAction: () => void; icon?: ReactNode }) {
  return <div className="public-empty-state"><span>{icon}</span><h2>{title}</h2><p>{copy}</p><button type="button" className="public-secondary-button" onClick={onAction}>{action} <ArrowRight size={16} /></button></div>;
}
