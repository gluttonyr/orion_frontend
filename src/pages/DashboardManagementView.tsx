import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Banknote,
  BriefcaseBusiness,
  Check,
  ChevronLeft,
  Edit3,
  Eye,
  ImagePlus,
  Landmark,
  Mail,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Trash2,
  TrendingUp,
  UserRound,
  Heart,
  UsersRound,
  X,
} from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { catalogProducts, formatCfa, mapBackendProduct, opportunityCatalog, roleLabel, useOrion, type Product, type UserRole } from "../OrionContext";
import { categoryLabel, createProduct, getProductsByOwner, publishProduct, updateProduct, type ProductRecord } from "../lib/catalog-service";
import { apiRequest } from "../lib/api";
import { createMission, formatMissionRemuneration, getMissionById, getMissionCandidates, getMyApplications, getMyMissions, startMissionPublicationPayment, updateMission, updateMissionCandidateStatus, type MissionApplicationRecord, type MissionCandidate, type MissionRecord } from "../lib/mission-service";
import { getMyPurchases, purchaseStatusLabel, type PurchaseRecord } from "../lib/order-service";
import { getMyDeliveries, type CustomerDelivery } from "../lib/delivery-service";
import { CustomerDeliveryBlock } from "./DeliveryViews";
import { createStore, getMyStores, getStoreReports, setStoreActivation, updateStore, type StoreRecord as BackendStoreRecord } from "../lib/store-service";
import { MapPointPicker, type MapPoint } from "../components/MapPointPicker";
import { ContactEmail } from "../components/ContactEmail";
import { createHelpCategory, createHelpQuestion, deleteHelpCategory, deleteHelpQuestion, getHelpCategories, updateHelpCategory, updateHelpQuestion, type HelpCategory, type HelpQuestion } from "../lib/help-service";
import { getUploadUrl } from "../lib/api";
import { getCurrentUser, updateUser, type AuthUser } from "../lib/auth-service";
import { ClientHandoverScanner, SellerHandoverWallet, SellerOrdersView } from "../components/HandoverTools";
import { deleteAboutTeamMember, getAboutTeam, getAdminCarouselProducts, getAdminMerchantProducts, getAdminMerchants, getAdminOrders, getAdminUsers, getAdminWallet, getAdminDashboardStats, getSiteSettings, saveAboutTeamMember, saveSiteSettings, type AboutTeamMember, type AdminMerchant, type AdminMerchantProduct, type AdminOrder, type AdminPlatformWallet, type AdminUser, type AdminDashboardStats, type SiteSettingsRecord } from "../lib/admin-service";
import { changeAdminOrderStatus, type AdminOrderStatus } from "../lib/admin-service";
import { OrderStatusMenu } from "../components/OrderStatusMenu";
import { ORDER_STATUS_META } from "../lib/order-status";
import { toast } from "../components/ui/sonner";
import { createStoreCategory, deleteStoreCategory, getStoreCategories, updateStoreCategory, type StoreCategory } from "../lib/store-category-service";
import { createProductCategory, deleteProductCategory, getProductCategories, updateProductCategory, type ProductCategory } from "../lib/product-category-service";
import { createMissionType, deleteMissionType, getMissionTypes, updateMissionType, type MissionTypeRecord } from "../lib/mission-type-service";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../components/ui/alert-dialog";
import { OrionLoader } from "../components/OrionLoader";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ListPagination, usePagination } from "../components/ListPagination";
import { AdminDeliveryServicesView, CourierWebNotice, CouriersView, DeliveriesView, DeliveryManagerHome, DeliveryNotificationsView, DeliveryStatsView, DeliveryWalletView } from "./DeliveryViews";

type ManagementProps = { pathname: string; role: UserRole };

type StoreRecord = { id: string; name: string; category: string; description?: string; address?: string; location: string; logo?: string; products: number; revenue: string; status: string; color: string };
type WithdrawalMethod = { id: string; type: string; label: string; detail: string; status: string };

const withdrawalMethods: WithdrawalMethod[] = [
  { id: "wave-ci", type: "Mobile Money", label: "Wave Côte d'Ivoire", detail: "+225 07 08 24 18 40", status: "Principal" },
  { id: "bank-ci", type: "Compte bancaire", label: "NSIA Banque · •••• 4812", detail: "Abidjan, Côte d'Ivoire", status: "Vérifié" },
];

const orderStatusLabel = (status?: string | null) => (status ? ORDER_STATUS_META[status]?.label ?? status.replace(/_/g, " ") : "—");

function ManagementHeading({ eyebrow, title, description, action, onAction, actionDisabled = false }: { eyebrow: string; title: string; description: string; action?: string; onAction?: () => void; actionDisabled?: boolean }) {
  return <div className="management-heading"><div><span className="public-kicker">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>{action && onAction ? <button type="button" className="button button-dark" onClick={onAction} disabled={actionDisabled}><Plus size={15} /> {action}</button> : null}</div>;
}

function BackButton({ label = "Retour" }: { label?: string }) {
  const navigate = useNavigate();
  return <button type="button" className="back-link dashboard-back-link" onClick={() => navigate(-1)}><ChevronLeft size={15} /> {label}</button>;
}

function ManagementTable({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`management-table ${className}`.trim()}>{children}</div>;
}

function ProductAdminPrice({ price, promotionalPrice }: { price: number; promotionalPrice?: number | null }) {
  const hasPromotion = promotionalPrice != null && Number(promotionalPrice) > 0 && Number(promotionalPrice) < Number(price);
  return <span className={`dashboard-product-price ${hasPromotion ? "has-promotion" : ""}`}>
    <strong>{formatCfa(hasPromotion ? Number(promotionalPrice) : Number(price))}</strong>
    {hasPromotion ? <del>{formatCfa(Number(price))}</del> : null}
  </span>;
}

function StoresView() {
  const navigate = useNavigate();
  const { session } = useOrion();
  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [loadError, setLoadError] = useState<string>("");
  const [unplacedStoreId, setUnplacedStoreId] = useState<number | null>(null);

  useEffect(() => {
    if (!session?.token) return;
    let isMounted = true;
    getMyStores(session.token)
      .then((response: BackendStoreRecord[]) => {
        if (!isMounted) return;
        setUnplacedStoreId(response.find((store) => store.latitude == null || store.longitude == null)?.id ?? null);
        setStores(response.map((store) => ({
          id: String(store.id),
          name: store.nom,
          category: store.category ?? "Boutique",
          address: store.address,
          description: store.description,
          location: store.location ?? "Afrique",
          logo: store.logo ? getUploadUrl(store.logo) : undefined,
          products: store.nombreProduits ?? 0,
          revenue: "—",
          status: store.active ? "Active" : "Inactive",
          color: Number(store.id) % 2 === 0 ? "store-card-gold" : "store-card-coral",
        })));
      })
      .catch((error: unknown) => { if (isMounted) setLoadError(error instanceof Error ? error.message : "Impossible de charger vos boutiques."); });
    return () => { isMounted = false; };
  }, [session?.token]);

  const limitReached = stores.length >= 1;
  return <div className="management-view"><ManagementHeading eyebrow="COMMERCE" title="Mes boutiques" description="Chaque compte commerçant peut gérer une seule boutique." action={limitReached ? "Limite d’une boutique atteinte" : "Ajouter une boutique"} actionDisabled={limitReached} onAction={() => navigate("/dashboard/stores/add")} />{unplacedStoreId ? <div className="delivery-quote store-map-notice" role="status"><strong>Placez votre boutique sur la carte</strong><span>Sans ce point, vos clients ne peuvent pas se faire livrer : seul le retrait en boutique est possible.</span><button type="button" className="button button-dark" onClick={() => navigate(`/dashboard/stores/edit/${unplacedStoreId}`)}>Placer ma boutique</button></div> : null}{loadError ? <p className="auth-error">{loadError}</p> : stores.length === 0 ? <div className="store-list-empty"><Store size={22} /><p>Vous n’avez pas encore créé de boutique.</p></div> : <div className="store-management-grid">{stores.map((store) => <article className="store-management-card" key={store.id}><div className={`store-management-art ${store.color}`}>{store.logo ? <img src={store.logo} alt={`Logo de ${store.name}`} /> : <Store size={29} />}<button type="button" aria-label={`Modifier ${store.name}`} onClick={() => navigate(`/dashboard/stores/edit/${store.id}`)}><Edit3 size={15} /></button></div><div className="store-management-copy"><div><span className={`status-pill ${store.status === "Active" ? "status-green" : "status-gold"}`}><Check size={12} /> {store.status}</span><h3>{store.name}</h3><p>{store.category}</p>{store.description ? <p className="store-management-description">{store.description}</p> : null}<span><MapPin size={13} /> {store.address || store.location || "Adresse non renseignée"}</span></div><div className="store-management-stats"><span><strong>{store.products}</strong> produits</span><span><strong>{store.revenue}</strong></span></div></div><button type="button" className="store-manage-link" onClick={() => navigate("/dashboard/products")}>Gérer la boutique <ArrowRight size={15} /></button></article>)}</div>}</div>;
}
// The dashboard is mounted on /dashboard/* and matches paths by hand, so useParams() has no :id; read the last segment.
function useDashboardRouteId(): string | undefined {
  return useLocation().pathname.replace(/\/$/, "").split("/").pop() || undefined;
}

function StoreFormView({ edit = false }: { edit?: boolean }) {
  const navigate = useNavigate();
  const { session } = useOrion();
  const [saved, setSaved] = useState<boolean>(false);
  const id = useDashboardRouteId();
  const [form, setForm] = useState({ nom: "", category: "", description: "", address: "", location: "" });
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [categoryError, setCategoryError] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [point, setPoint] = useState<MapPoint | null>(null);
  const updateField = (key: keyof typeof form, value: string): void => setForm((current) => ({ ...current, [key]: value }));

  useEffect(() => {
    let isMounted = true;
    getStoreCategories()
      .then((rows) => {
        if (!isMounted) return;
        setCategories(rows);
        setForm((current) => ({ ...current, category: current.category || rows[0]?.nom || "" }));
      })
      .catch((error: unknown) => { if (isMounted) setCategoryError(error instanceof Error ? error.message : "Impossible de charger les catégories."); });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    if (!edit || !id || !session?.token) return;
    let isMounted = true;
    getMyStores(session.token).then((rows) => {
      const store = rows.find((row) => row.id === Number(id));
      if (isMounted && store) {
        setForm({ nom: store.nom, category: store.category ?? "", description: store.description ?? "", address: store.address ?? "", location: store.location ?? "" });
        if (store.latitude != null && store.longitude != null) setPoint({ latitude: store.latitude, longitude: store.longitude });
      }
    }).catch((error: unknown) => { if (isMounted) window.alert(error instanceof Error ? error.message : "Impossible de charger la boutique."); });
    return () => { isMounted = false; };
  }, [edit, id, session?.token]);

  useEffect(() => {
    if (!logoFile) { setLogoPreview(""); return; }
    const previewUrl = URL.createObjectURL(logoFile);
    setLogoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [logoFile]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    try {
      if (!session?.token) throw new Error("Vous devez vous reconnecter avant de créer une boutique.");
      if (!point) throw new Error("Placez votre boutique sur la carte avant de la créer : les livreurs partent de ce point.");
      const location = `https://www.google.com/maps/search/?api=1&query=${point.latitude},${point.longitude}`;
      const payload = { nom: form.nom, category: form.category, description: form.description, address: form.address.trim() || `Position GPS ${point.latitude}, ${point.longitude}`, location, latitude: point.latitude, longitude: point.longitude, logo: logoFile ?? undefined, active: true };
      if (edit && id) await updateStore(Number(id), payload, session.token);
      else await createStore(payload, session.token);
      setSaved(true);
      toast.success(edit ? "Votre boutique a bien été mise à jour." : "Votre boutique a bien été créée.");
      setTimeout(() => navigate("/dashboard/stores"), 500);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible de créer cette boutique.";
      toast.error(message);
    }
  };

  return <div className="management-view narrow-management-view"><BackButton label="Mes boutiques" /><ManagementHeading eyebrow={edit ? "Modifier une boutique" : "Nouvel espace de vente"} title={edit ? "Modifier la boutique" : "Créer une boutique"} description="Présentez votre activité avec une identité claire et accueillante." /><form className="management-form" onSubmit={submit}><div className="form-card"><div className="form-card-heading"><span className="form-card-icon"><Store size={18} /></span><div><h3>Informations principales</h3><p>Ces informations seront visibles par vos clients.</p></div></div><div className="form-grid"><label>Nom de la boutique<input required value={form.nom} onChange={(event) => updateField("nom", event.target.value)} placeholder="Ex. Atelier Naya" /></label><label>Catégorie<select required value={form.category} onChange={(event) => updateField("category", event.target.value)} disabled={!categories.length}><option value="">{categoryError ? "Erreur de chargement" : "Choisir une catégorie"}</option>{categories.map((category) => <option key={category.id} value={category.nom}>{category.nom}</option>)}</select>{categoryError ? <small className="auth-error">{categoryError}</small> : null}</label><label className="form-full">Description<textarea required value={form.description} onChange={(event) => updateField("description", event.target.value)} placeholder="Racontez ce que vous proposez..." /></label><div className="form-full checkout-delivery-map"><span className="checkout-field-label">Emplacement de la boutique *</span><MapPointPicker value={point} onChange={setPoint} onPlaceName={(name) => updateField("address", name)} searchPlaceholder="Où se trouve votre boutique ? Quartier, rue, repère…" hint="Les livreurs viendront chercher les commandes à ce point. Il sert aussi à calculer le prix de livraison." /></div><label className="store-logo-upload form-full">Logo ou image de la boutique<span className="store-logo-upload-control">{logoPreview ? <img src={logoPreview} alt="Aperçu du logo de la boutique" /> : <span className="store-logo-upload-placeholder"><ImagePlus size={22} /><span>Choisir une image</span></span>}<input type="file" accept="image/*" onChange={(event) => setLogoFile(event.target.files?.[0] ?? null)} /><span className="store-logo-upload-hint">JPG, PNG ou WebP</span></span></label></div></div><div className="management-form-actions"><button type="button" className="button button-quiet" onClick={() => navigate(-1)}>Annuler</button>{!point ? <small className="form-hint">Placez d’abord votre boutique sur la carte pour pouvoir la créer.</small> : null}<button type="submit" className="button button-dark" disabled={!categories.length || !point}>{saved ? <><Check size={15} /> Enregistrée</> : <>{edit ? "Enregistrer les modifications" : "Créer la boutique"} <ArrowRight size={15} /></>}</button></div></form></div>;
}
function ProductsView() {
  const navigate = useNavigate();
  const { session } = useOrion();
  const [query, setQuery] = useState<string>("");
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [publishingId, setPublishingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let isMounted = true;

    if (!session?.token || !session.userId) { setProducts([]); setLoading(false); return () => { isMounted = false; }; }
    setLoading(true);
    setLoadError("");
    getProductsByOwner(Number(session.userId), session.token)
      .then((response) => {
        if (!isMounted) return;
        setProducts(response);
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        setProducts([]);
        setLoadError(error instanceof Error ? error.message : "Impossible de charger vos produits.");
      })
      .finally(() => { if (isMounted) setLoading(false); });

    return () => {
      isMounted = false;
    };
  }, [session?.token, session?.userId, reloadKey]);

  const filtered = products.filter((product) => `${product.nom} ${product.categorie ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  const filteredPage = usePagination(filtered);

  const publish = async (product: ProductRecord) => {
    if (!session?.token) return;
    setPublishingId(product.id);
    try {
      await publishProduct(product.id, session.token);
      setProducts((current) => current.map((item) => item.id === product.id ? { ...item, statut: Number(item.stock) > 0 ? "Disponible" : "Rupture de stock" } : item));
      toast.success("Votre produit est maintenant publié.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de publier ce produit.");
    } finally { setPublishingId(null); }
  };

  if (loading) return <div className="management-view"><ManagementHeading eyebrow="CATALOGUE" title="Mes produits" description="Chargement de votre catalogue." /><OrionLoader label="Chargement de vos produits…" /></div>;
  if (loadError) return <div className="management-view"><ManagementHeading eyebrow="CATALOGUE" title="Mes produits" description="Le catalogue n’a pas pu être chargé." /><p className="auth-error" role="alert">{loadError}</p><button type="button" className="button button-dark" onClick={() => setReloadKey((current) => current + 1)}>Réessayer</button></div>;

  return <div className="management-view"><ManagementHeading eyebrow="CATALOGUE" title="Mes produits" description={`Forfait Standard : ${products.length}/40 produits dans votre boutique.`} action={products.length >= 40 ? "Limite de 40 produits atteinte" : "Ajouter un produit"} actionDisabled={products.length >= 40} onAction={() => navigate("/dashboard/products/add")} /><div className="management-toolbar"><div className="public-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher dans mes produits" /></div><button type="button" className="button button-quiet"><Settings2 size={15} /> Filtres</button></div><ManagementTable className="product-management-table"><div className="management-table-head"><span>Produit</span><span>Catégorie</span><span>Stock</span><span>Prix</span><span>Statut</span><span /></div>{filteredPage.pageItems.map((product) => { const isDraft = product.statut === "Brouillon"; return <div className="management-table-row" key={product.id}><div className="management-product-cell"><img src={getUploadUrl(product.image) || "https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=1200&q=88"} alt="" /><div><strong>{product.nom}</strong><small>{Number(product.likesCount ?? 0)} j’aime</small></div></div><span>{categoryLabel(product.categorie)}</span><span className={Number(product.stock) < 10 ? "table-warning" : ""}>{Number(product.stock)} unités</span><ProductAdminPrice price={Number(product.prix ?? 0)} promotionalPrice={product.prixPromotionnel} /><span className={`status-pill ${isDraft ? "status-gold" : "status-green"}`}>{isDraft ? "Brouillon" : <><Check size={12} /> {Number(product.stock) > 0 ? "En ligne" : "Rupture"}</>}</span><div className="table-actions">{isDraft ? <button type="button" className="product-publish-button" disabled={publishingId !== null} onClick={() => void publish(product)}>{publishingId === product.id ? "Publication…" : "Publier"}</button> : null}<button type="button" onClick={() => navigate(`/dashboard/products/${product.id}`)} aria-label="Voir"><Eye size={15} /></button><button type="button" onClick={() => navigate(`/dashboard/products/edit/${product.id}`)} aria-label="Modifier"><Pencil size={15} /></button></div></div>; })}<ListPagination {...filteredPage} /></ManagementTable></div>;
}

function MerchantStorefrontView() {
  const navigate = useNavigate();
  const { session, activeStoreId } = useOrion();
  const [store, setStore] = useState<BackendStoreRecord | null>(null);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const productsPage = usePagination(products);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    if (!session?.token) { setLoading(false); return () => { active = false; }; }
    setLoading(true);
    getMyStores(session.token).then(async (stores) => {
      const current = stores.find((item) => String(item.id) === activeStoreId) ?? stores[0] ?? null;
      if (!active) return;
      setStore(current);
      if (!current?.proprietaireId) { setProducts([]); return; }
      const items = await getProductsByOwner(current.proprietaireId, session.token);
      if (active) setProducts(items.filter((item) => item.statut !== "Brouillon"));
    }).catch(() => { if (active) { setStore(null); setProducts([]); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session?.token, activeStoreId]);
  const publicUrl = store ? `${window.location.origin}/store/${store.id}` : "";
  const copyLink = async () => {
    if (!publicUrl) return;
    try { await navigator.clipboard.writeText(publicUrl); toast.success("Lien de la boutique copié."); }
    catch { toast.error("Impossible de copier le lien. Vous pouvez le sélectionner manuellement."); }
  };
  if (loading) return <div className="management-view"><OrionLoader label="Chargement de votre boutique…" /></div>;
  if (!store) return <div className="management-view"><ManagementHeading eyebrow="Votre vitrine" title="Votre boutique" description="Créez votre boutique pour présenter vos produits aux clients." action="Créer ma boutique" onAction={() => window.location.assign("/dashboard/stores/add")} /></div>;
  return <div className="management-view merchant-storefront-management">
    <div className="storefront-management-toolbar"><div><span className="public-kicker">Aperçu de votre vitrine</span><h2>Votre boutique, côté client</h2><p>Voici la page que vos clients peuvent consulter et partager.</p></div><div><a className="button button-dark" href={publicUrl} target="_blank" rel="noreferrer"><Eye size={15} /> Voir la page publique</a></div></div>
    <section className="storefront-hero"><div className="storefront-hero-art" aria-hidden="true"><span>ORION</span><i>✳</i><b>O</b></div><div className="storefront-hero-content"><div className="storefront-brand">{store.logo ? <img src={getUploadUrl(store.logo)} alt={`Logo ${store.nom}`} /> : <span><Store size={27} /></span>}<div><span className="storefront-eyebrow">Boutique Orion <i /> {store.category || "Créateur indépendant"}</span><h1>{store.nom}</h1><p>{store.address ? <><MapPin size={14} /> {store.address}</> : store.location && /^https?:\/\//i.test(store.location) ? <a className="storefront-map-link" href={store.location} target="_blank" rel="noreferrer"><MapPin size={14} /> Voir la localisation</a> : store.location ? <><MapPin size={14} /> {store.location}</> : "Une boutique locale sur Orion"}</p></div></div><div className="storefront-hero-count"><strong>{products.length}</strong><span>produit{products.length === 1 ? "" : "s"}<br />visible{products.length === 1 ? "" : "s"}</span></div></div>{store.description ? <p className="storefront-description">{store.description}</p> : null}</section>
    <div className="storefront-share-link"><span>Votre lien public</span><a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a><button type="button" onClick={() => void copyLink()}>Copier</button></div>
    <div className="storefront-products-heading"><div><span className="public-kicker">Catalogue public</span><h2>Produits visibles par vos clients</h2></div><span>{products.length} produit{products.length === 1 ? "" : "s"}</span></div>
    {products.length ? <div className="public-products-grid">{productsPage.pageItems.map((product) => { const item = mapBackendProduct(product); return <article className="public-product-card marketplace-product-card" key={product.id} role="link" tabIndex={0} onClick={() => navigate(`/product/${product.id}`)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); navigate(`/product/${product.id}`); } }}><div className="public-product-image"><Link className="public-product-image-link" to={`/product/${product.id}`}><img src={item.image} alt={item.name} /></Link></div><div className="public-product-info"><div><p className="public-product-category">{item.category}</p><Link to={`/product/${product.id}`}><h3>{item.name}</h3></Link></div><strong>{formatCfa(Number(product.prixPromotionnel || product.prix))}</strong></div></article>; })}<ListPagination {...productsPage} /></div> : <div className="store-list-empty"><ShoppingBag size={23} /><p>Aucun produit publié n’est encore visible dans votre boutique.</p><button type="button" className="button button-dark" onClick={() => window.location.assign("/dashboard/products")}>Gérer mes produits</button></div>}
  </div>;
}

function ProductFormView({ edit = false }: { edit?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useOrion();
  const productId = Number(location.pathname.split("/").pop());
  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [loadingProduct, setLoadingProduct] = useState<boolean>(edit);
  const [saved, setSaved] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>("");
  const [mainImageFile, setMainImageFile] = useState<File | null>(null);
  const [secondaryImageFiles, setSecondaryImageFiles] = useState<File[]>([]);
  const [clearSecondaryImages, setClearSecondaryImages] = useState(false);
  const [mainImagePreview, setMainImagePreview] = useState("");
  const [productCategories, setProductCategories] = useState<ProductCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [form, setForm] = useState({
    nom: "",
    categorie: "Mode",
    description: "",
    prix: "",
    prixPromotionnel: "",
    stock: "",
    image: "",
  });

  useEffect(() => {
    let isMounted = true;
    getProductCategories()
      .then((rows) => {
        if (!isMounted) return;
        setProductCategories(rows);
        if (!edit) setForm((current) => ({ ...current, categorie: rows.some((row) => row.libellé === current.categorie) ? current.categorie : rows[0]?.libellé ?? "" }));
      })
      .catch((error: unknown) => { if (isMounted) setFormError(error instanceof Error ? error.message : "Impossible de charger les catégories de produits."); })
      .finally(() => { if (isMounted) setCategoriesLoading(false); });
    return () => { isMounted = false; };
  }, [edit]);

  useEffect(() => {
    if (!edit || !session?.token || !session.userId || !Number.isSafeInteger(productId)) {
      setLoadingProduct(false);
      return;
    }
    let isMounted = true;
    getProductsByOwner(Number(session.userId), session.token)
      .then((products) => {
        if (!isMounted) return;
        const existing = products.find((item) => item.id === productId);
        if (!existing) { setFormError("Ce produit est introuvable dans votre catalogue."); return; }
        setProduct(existing);
        const category = categoryLabel(existing.categorie, "Mode");
        const promotionalPrice = existing.prixPromotionnel == null ? "" : String(existing.prixPromotionnel);
        setForm({ nom: existing.nom, categorie: category, description: existing.description ?? "", prix: String(existing.prix), prixPromotionnel: promotionalPrice, stock: String(existing.stock), image: existing.image ?? "" });
      })
      .catch((error: unknown) => { if (isMounted) setFormError(error instanceof Error ? error.message : "Impossible de charger ce produit."); })
      .finally(() => { if (isMounted) setLoadingProduct(false); });
    return () => { isMounted = false; };
  }, [edit, productId, session?.token, session?.userId]);

  const updateField = (key: "nom" | "categorie" | "description" | "prix" | "prixPromotionnel" | "stock" | "image", value: string): void => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  useEffect(() => {
    if (!mainImageFile) { setMainImagePreview(""); return; }
    const previewUrl = URL.createObjectURL(mainImageFile);
    setMainImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [mainImageFile]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setFormError("");
    const regularPrice = Number(form.prix);
    const promotionalPrice = form.prixPromotionnel.trim() ? Number(form.prixPromotionnel) : null;
    if (promotionalPrice !== null && (!Number.isSafeInteger(promotionalPrice) || promotionalPrice <= 0 || promotionalPrice >= regularPrice)) {
      setFormError("Le prix promotionnel doit être un montant entier positif inférieur au prix normal.");
      return;
    }
    try {
      setSubmitting(true);
      if (!session?.token) throw new Error("Connectez-vous avec votre compte commerçant pour gérer vos produits.");
      const selectedCategory = productCategories.find((category) => category.libellé === form.categorie);
      if (!selectedCategory) throw new Error("Choisissez une catégorie de produit valide.");
      if (!form.nom.trim() || !form.description.trim() || (!edit && !mainImageFile) || !Number.isFinite(regularPrice) || regularPrice <= 0 || !Number.isSafeInteger(Number(form.stock)) || Number(form.stock) < 0) {
        throw new Error("Vérifiez le nom, la description, l’image, le prix et le stock du produit.");
      }
      const payload = {
        nom: form.nom.trim(),
        categorieId: selectedCategory.id,
        description: form.description.trim(),
        prix: regularPrice,
        prixPromotionnel: promotionalPrice,
        stock: Number(form.stock),
        image: mainImageFile ?? undefined,
        images_secondaires: secondaryImageFiles.length ? secondaryImageFiles : undefined,
        clearImagesSecondaires: clearSecondaryImages ? true : undefined,
      };
      if (edit) {
        if (!product) throw new Error("Le produit à modifier n’est pas chargé.");
        await updateProduct(product.id, payload, session.token);
      } else {
        await createProduct(payload, session.token);
      }
      setSaved(true);
      toast.success(edit ? "Votre produit a bien été modifié." : "Votre produit a bien été créé.");
      navigate("/dashboard/products");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Impossible d’enregistrer ce produit.");
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="management-view narrow-management-view">
    <BackButton label="Mes produits" />
    <ManagementHeading eyebrow={edit ? "Modifier le produit" : "Nouveau produit"} title={edit ? "Modifier le produit" : "Ajouter un produit"} description="Renseignez les informations du produit et téléversez ses photos." />
    {loadingProduct ? <OrionLoader label="Chargement du produit…" /> : null}
    {formError ? <p className="auth-error" role="alert">{formError}</p> : null}
    <form className="management-form" onSubmit={submit}>
      <div className="form-card">
        <div className="form-card-heading"><span className="form-card-icon"><Package size={18} /></span><div><h3>Détails du produit</h3><p>Une fiche claire améliore la découverte et la conversion.</p></div></div>
        <div className="form-grid">
          <label>Nom du produit<input required value={form.nom} onChange={(event) => updateField("nom", event.target.value)} /></label>
          <label>Catégorie<select required value={form.categorie} onChange={(event) => updateField("categorie", event.target.value)} disabled={categoriesLoading || !productCategories.length}><option value="">{categoriesLoading ? "Chargement…" : "Choisir une catégorie"}</option>{productCategories.map((category) => <option key={category.id} value={category.libellé}>{category.libellé}</option>)}</select></label>
          <label className="form-full">Description<textarea required value={form.description} onChange={(event) => updateField("description", event.target.value)} /></label>
          <label>Prix normal (FCFA)<input required min="1" step="1" type="number" value={form.prix} onChange={(event) => updateField("prix", event.target.value)} /></label>
          <label>Prix promotionnel (FCFA)<input min="1" step="1" max={form.prix ? Number(form.prix) - 1 : undefined} type="number" value={form.prixPromotionnel} onChange={(event) => updateField("prixPromotionnel", event.target.value)} placeholder="Facultatif" /></label>
          <label>Stock disponible<input required min="0" step="1" type="number" value={form.stock} onChange={(event) => updateField("stock", event.target.value)} /></label>
          <div className="form-full product-upload-field"><span className="product-upload-label">Image principale <small>1 image obligatoire</small></span><label className="product-image-drop" htmlFor="product-main-image">{mainImagePreview || form.image ? <img src={mainImagePreview || getUploadUrl(form.image)} alt="Aperçu de l’image principale" /> : <span className="product-upload-placeholder"><ImagePlus size={23} /><strong>Choisir l’image principale</strong><small>JPG, PNG ou WebP</small></span>}<span className="product-image-drop-action">{mainImageFile ? "Changer l’image" : edit && form.image ? "Remplacer l’image" : "Parcourir les fichiers"}</span><input id="product-main-image" required={!edit && !mainImageFile} type="file" accept="image/*" onChange={(event) => setMainImageFile(event.target.files?.[0] ?? null)} /></label>{mainImageFile ? <small className="product-upload-filename">{mainImageFile.name}</small> : null}</div>
          <div className="form-full product-upload-field"><span className="product-upload-label">Images secondaires <small>Jusqu’à 3 images</small></span><label className="product-secondary-drop" htmlFor="product-secondary-images"><ImagePlus size={19} /><span><strong>Ajouter des images secondaires</strong><small>Sélectionnez jusqu’à trois fichiers</small></span><input id="product-secondary-images" type="file" accept="image/*" multiple onChange={(event) => { const selected = Array.from(event.target.files ?? []); if (selected.length > 3) { setFormError("Sélectionnez au maximum trois images secondaires."); event.target.value = ""; return; } setFormError(""); setSecondaryImageFiles(selected); setClearSecondaryImages(false); }} /></label>{secondaryImageFiles.length ? <div className="product-secondary-list">{secondaryImageFiles.map((file) => <span key={`${file.name}-${file.lastModified}`}><ImagePlus size={14} />{file.name}</span>)}</div> : product?.images_secondaires?.length && !clearSecondaryImages ? <div className="product-secondary-thumbs">{product.images_secondaires.map((image) => <img key={image} src={getUploadUrl(image)} alt="Image secondaire actuelle" />)}</div> : clearSecondaryImages ? <small className="product-upload-filename">Les images secondaires seront supprimées.</small> : null}{product?.images_secondaires?.length ? <button type="button" className="product-clear-secondary" onClick={() => { setSecondaryImageFiles([]); setClearSecondaryImages(true); }}>Supprimer les images secondaires</button> : null}</div>
        </div>
      </div>
      <div className="management-form-actions"><button type="button" className="button button-quiet" onClick={() => navigate(-1)}>Annuler</button><button type="submit" className="button button-dark" disabled={submitting || loadingProduct || (edit && !product)}>{saved ? <><Check size={15} /> Enregistré</> : submitting ? "Enregistrement…" : <>{edit ? "Enregistrer les modifications" : "Publier le produit"} <ArrowRight size={15} /></>}</button></div>
    </form>
  </div>;
}

function ProductManagementDetail() {
  const navigate = useNavigate();
  const id = useDashboardRouteId();
  const { session } = useOrion();
  const [product, setProduct] = useState<Product | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session?.token || !session.userId || !id) { setLoading(false); return; }
    let isMounted = true;
    getProductsByOwner(Number(session.userId), session.token)
      .then((products) => {
        if (!isMounted) return;
        const record = products.find((item) => String(item.id) === id);
        if (record) setProduct(mapBackendProduct(record));
        else setError("Ce produit est introuvable dans votre catalogue.");
      })
      .catch((reason: unknown) => { if (isMounted) setError(reason instanceof Error ? reason.message : "Impossible de charger ce produit."); })
      .finally(() => { if (isMounted) setLoading(false); });
    return () => { isMounted = false; };
  }, [id, session?.token, session?.userId]);
  useEffect(() => { setSelectedImage(product?.image ?? null); }, [product?.id, product?.image]);
  if (loading) return <div className="management-view"><BackButton label="Mes produits" /><OrionLoader label="Chargement du produit…" /></div>;
  if (error || !product) return <div className="management-view"><BackButton label="Mes produits" /><p className="auth-error" role="alert">{error || "Produit introuvable."}</p></div>;
  const galleryImages = Array.from(new Set([product.image, ...(product.secondaryImages ?? [])].filter(Boolean)));
  const isDraft = product.status === "Brouillon";
  return <div className="management-view product-management-detail"><BackButton label="Mes produits" /><div className="management-detail-hero"><div className="management-detail-gallery"><img className="management-detail-main-image" src={selectedImage || product.image} alt={product.name} />{galleryImages.length > 1 ? <div className="management-detail-thumbs">{galleryImages.map((image, index) => <button type="button" key={`${image}-${index}`} className={(selectedImage || product.image) === image ? "is-active" : ""} onClick={() => setSelectedImage(image)} aria-label={`Afficher l’image ${index + 1} de ${product.name}`}><img src={image} alt="" /></button>)}</div> : null}</div><div><span className={`status-pill ${isDraft ? "status-gold" : "status-green"}`}>{isDraft ? "Brouillon" : <><Check size={12} /> {product.status === "Rupture de stock" ? "Rupture de stock" : "En ligne"}</>}</span><span className="public-kicker">{product.category}</span><h2>{product.name}</h2><p>{product.description}</p><div className="management-detail-price">{formatCfa(product.price)} <small>· {product.stock} en stock</small></div><div className="management-detail-actions"><button type="button" className="button button-dark" onClick={() => navigate(`/dashboard/products/edit/${product.id}`)}><Pencil size={15} /> Modifier</button></div></div></div><div className="management-kpi-grid"><div className="management-kpi"><TrendingUp size={18} /><span>Vues produit</span><strong>2 840</strong><small>+18,4% ce mois</small></div><div className="management-kpi"><Package size={18} /><span>Commandes</span><strong>48</strong><small>+12 depuis le mois dernier</small></div><div className="management-kpi"><Star size={18} /><span>Note moyenne</span><strong>4,9 / 5</strong><small>24 avis vérifiés</small></div></div></div>;
}

function OpportunityManagementView() {
  const navigate = useNavigate();
  const { session } = useOrion();
  const [opportunities, setOpportunities] = useState<Array<(typeof opportunityCatalog)[number] & { candidatureCount: number }>>([]);
  const opportunitiesPage = usePagination(opportunities);
  const [loadError, setLoadError] = useState<string>("");
  const [paymentOpportunity, setPaymentOpportunity] = useState<{ id: string; title: string } | null>(null);
  const [startingPayment, setStartingPayment] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (!session?.token) { setOpportunities([]); return () => { isMounted = false; }; }
    getMyMissions(session.token)
      .then((response) => {
        if (!isMounted) return;
        const mapped = response.map((mission: MissionRecord) => ({
          id: String(mission.id),
          title: mission.titre,
          company: "Boutique Orion",
          type: mission.type ?? "Mission rémunérée",
          location: mission.localisation ?? "Afrique",
          amount: formatMissionRemuneration(mission.montant, mission.frequencePaiement),
          duration: mission.dureeMission ? `${mission.dureeMission} mois` : "Flexible",
          description: mission.description ?? mission.descriptionCourte ?? "Mission disponible",
          statut: mission.statut ?? "brouillon",
          candidatureCount: mission.candidatures?.length ?? 0,
          accent: "gold",
        }));
        setOpportunities(mapped);
      })
      .catch((error: unknown) => { if (isMounted) setLoadError(error instanceof Error ? error.message : "Impossible de charger vos opportunités."); });
    return () => {
      isMounted = false;
    };
  }, [session?.token]);

  const confirmPublicationPayment = async () => {
    if (!session?.token || !paymentOpportunity || startingPayment) return;
    setStartingPayment(true);
    try {
      const payment = await startMissionPublicationPayment(Number(paymentOpportunity.id), session.token);
      window.location.assign(payment.payment_url);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible de démarrer le paiement.";
      toast.error(message);
      setPaymentOpportunity(null);
    } finally {
      setStartingPayment(false);
    }
  };

  return <>
    <div className="management-view">
      <ManagementHeading eyebrow="Opportunités publiées" title="Mes opportunités" description="Une mission devient accessible aux entrepreneurs après confirmation des frais de publication de 500 FCFA." action="Créer une opportunité" onAction={() => navigate("/dashboard/opportunities/create")} />
      {loadError ? <p className="auth-error">{loadError}</p> : opportunities.length === 0 ? <div className="store-list-empty"><BriefcaseBusiness size={22} /><p>Vous n’avez pas encore créé d’opportunité.</p></div> : <div className="management-opportunity-list">{opportunitiesPage.pageItems.map((opportunity) => <article className="management-opportunity-row" key={opportunity.id}><div className="management-opportunity-placeholder"><BriefcaseBusiness size={25} strokeWidth={1.25} /></div><div><span className={`public-opportunity-tag tag-${opportunity.accent}`}>{opportunity.type}</span><h3>{opportunity.title}</h3><p><MapPin size={13} /> {opportunity.location} · <strong>{opportunity.amount}</strong></p></div><span className={`status-pill ${opportunity.statut === "ouverte" ? "status-green" : ""}`}>{opportunity.statut === "ouverte" ? "Publiée" : "Brouillon · paiement requis"}</span>{opportunity.statut !== "ouverte" ? <button type="button" className="button button-dark" onClick={() => setPaymentOpportunity({ id: opportunity.id, title: opportunity.title })}>Payer 500 FCFA</button> : null}<div className="table-actions"><button type="button" aria-label={`Voir les candidatures pour ${opportunity.title}`} className="opportunity-candidates-link" onClick={() => navigate(`/dashboard/opportunities/${opportunity.id}`)}><Eye size={15} />{opportunity.candidatureCount > 0 ? <span className="opportunity-candidates-dot" aria-label={`${opportunity.candidatureCount} candidature(s)`} /> : null}</button><button type="button" onClick={() => navigate(`/dashboard/opportunities/edit/${opportunity.id}`)}><Pencil size={15} /></button></div></article>)}<ListPagination {...opportunitiesPage} /></div>}
    </div>
    <AlertDialog open={paymentOpportunity !== null} onOpenChange={(open) => { if (!open && !startingPayment) setPaymentOpportunity(null); }}>
      <AlertDialogContent className="publication-payment-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Confirmer la publication ?</AlertDialogTitle>
          <AlertDialogDescription>Vous êtes sur le point de payer 500 FCFA pour publier « {paymentOpportunity?.title} ». Ce paiement rendra votre opportunité accessible aux candidats sur Orion.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="button button-quiet" disabled={startingPayment}>Annuler</AlertDialogCancel>
          <AlertDialogAction className="button button-dark" disabled={startingPayment} onClick={(event) => { event.preventDefault(); void confirmPublicationPayment(); }}>{startingPayment ? "Ouverture du paiement…" : "Confirmer et payer 500 FCFA"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}

function EntrepreneurOpportunitiesView() {
  const navigate = useNavigate();
  const { session } = useOrion();
  const [applications, setApplications] = useState<MissionApplicationRecord[]>([]);
  const applicationsPage = usePagination(applications);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    let isMounted = true;
    if (!session?.token) { setLoading(false); setApplications([]); return () => { isMounted = false; }; }
    setLoading(true);
    getMyApplications(session.token)
      .then((response) => { if (isMounted) setApplications(response); })
      .catch((reason: unknown) => { if (isMounted) setError(reason instanceof Error ? reason.message : "Impossible de charger vos candidatures."); })
      .finally(() => { if (isMounted) setLoading(false); });
    return () => { isMounted = false; };
  }, [session?.token]);

  return <div className="management-view"><ManagementHeading eyebrow="Votre parcours" title="Mes candidatures" description="Suivez les réponses et l’avancement des missions auxquelles vous avez postulé." action="Découvrir des opportunités" onAction={() => navigate("/opportunities")} />{error ? <p className="auth-error" role="alert">{error}</p> : null}{loading ? <OrionLoader label="Chargement de vos candidatures…" /> : applications.length === 0 ? <div className="store-list-empty"><BriefcaseBusiness size={22} /><p>Vous n’avez pas encore postulé à une opportunité.</p><button type="button" className="button button-dark" onClick={() => navigate("/opportunities")}>Parcourir les missions <ArrowRight size={15} /></button></div> : <div className="management-opportunity-list">{applicationsPage.pageItems.map((application) => { const status = String(application.candidature.statut ?? "en_attente").toLowerCase(); const statusLabel = status.includes("accept") ? "Acceptée" : status.includes("refus") ? "Refusée" : "En attente"; const statusClass = status.includes("accept") ? "status-green" : status.includes("refus") ? "status-coral" : "status-gold"; const company = [application.commercant?.prenom, application.commercant?.nom].filter(Boolean).join(" ") || "Équipe Orion"; return <article className="management-opportunity-row" key={application.id}><div className="management-opportunity-placeholder"><BriefcaseBusiness size={25} strokeWidth={1.25} /></div><div><span className="public-opportunity-tag tag-gold">{application.type ?? "Mission"}</span><h3>{application.titre}</h3><p><MapPin size={13} /> {application.localisation || "Afrique"} · <strong>{formatMissionRemuneration(application.montant, application.frequencePaiement)}</strong></p><small>Organisation : {company} · Candidature envoyée le {new Date(application.candidature.dateCandidature).toLocaleDateString("fr-FR")}</small></div><span className={`status-pill ${statusClass}`}>{statusLabel}</span><button type="button" className="button button-quiet" onClick={() => navigate(`/opportunities/${application.id}`)}>Voir la mission <ArrowRight size={14} /></button></article>; })}<ListPagination {...applicationsPage} /></div>}</div>;
}

/** Commande à récupérer soi-même : où se trouve la boutique, avec l'itinéraire depuis la position du client. */
function PickupPlace({ shop }: { shop: NonNullable<NonNullable<PurchaseRecord["remises"]>[number]["boutique"]> }) {
  const placed = shop.latitude != null && shop.longitude != null;
  const destination = placed ? `${shop.latitude},${shop.longitude}` : shop.address ?? shop.nom;
  return <div className="pickup-place">
    <span className="pickup-place-icon"><MapPin size={16} /></span>
    <div className="pickup-place-text"><small>À récupérer chez</small><strong>{shop.nom}</strong>{shop.address ? <span>{shop.address}</span> : null}</div>
    <div className="pickup-place-actions">
      {placed ? <a className="button button-secondary" href={`https://www.openstreetmap.org/?mlat=${shop.latitude}&mlon=${shop.longitude}#map=18/${shop.latitude}/${shop.longitude}`} target="_blank" rel="noreferrer">Voir sur la carte</a> : null}
      <a className="button button-dark" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`} target="_blank" rel="noreferrer">Itinéraire</a>
    </div>
  </div>;
}

function ClientOrdersView() {
  const navigate = useNavigate();
  const { session } = useOrion();
  const [orders, setOrders] = useState<PurchaseRecord[]>([]);
  const [deliveries, setDeliveries] = useState<CustomerDelivery[]>([]);
  const refreshDeliveries = () => { if (session?.token) getMyDeliveries(session.token).then(setDeliveries).catch(() => setDeliveries([])); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refreshDeliveries, [session?.token]);
  const ordersPage = usePagination(orders);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  useEffect(() => {
    let isMounted = true;
    if (!session?.token) { setOrders([]); setLoading(false); return () => { isMounted = false; }; }
    getMyPurchases(session.token)
      .then((response) => { if (isMounted) setOrders(response); })
      .catch((reason: unknown) => { if (isMounted) setError(reason instanceof Error ? reason.message : "Impossible de charger vos commandes."); })
      .finally(() => { if (isMounted) setLoading(false); });
    return () => { isMounted = false; };
  }, [session?.token]);
  return <div className="management-view"><ManagementHeading eyebrow="Votre parcours d'achat" title="Mes commandes" description="Consultez vos achats et confirmez la remise au vendeur avec son QR." action="Explorer le marketplace" onAction={() => navigate("/marketplace")} />{error ? <p className="auth-error" role="alert">{error}</p> : null}{loading ? <OrionLoader label="Chargement de vos commandes…" /> : orders.length === 0 ? <div className="store-list-empty"><ShoppingBag size={22} /><p>Vous n’avez pas encore de commande.</p><button type="button" className="button button-dark" onClick={() => navigate("/marketplace")}>Découvrir les produits <ArrowRight size={15} /></button></div> : <div className="purchase-list">{ordersPage.pageItems.map((order) => <article className="purchase-card" key={order.id}><div><span className="public-kicker">{order.reference || `COMMANDE #${order.id}`}</span><h2>{order.produits?.map((product) => product.nom).join(", ") || "Commande Orion"}</h2><p>{order.date_achat ? new Date(order.date_achat).toLocaleDateString("fr-FR") : "Date indisponible"}</p></div><div><strong>{formatCfa(Number(order.prix_total ?? 0))}</strong><span className="purchase-status">{purchaseStatusLabel(order.statut)}</span></div>{deliveries.some((delivery) => delivery.venteId === order.id) ? <CustomerDeliveryBlock delivery={deliveries.find((delivery) => delivery.venteId === order.id)!} onRefresh={refreshDeliveries} /> : order.remises?.map((remise) => <div className="purchase-remise" key={remise.id}><strong>{remise.articles.map((item) => `${item.nom} × ${item.quantite}`).join(", ")} · {formatCfa(remise.montant)}</strong>{remise.statut === "bloquee" && remise.boutique ? <PickupPlace shop={remise.boutique} /> : null}{remise.statut === "bloquee" && session?.token ? <ClientHandoverScanner token={session.token} orderId={order.id} onConfirmed={() => setOrders((current) => current.map((item) => item.id !== order.id ? item : { ...item, remises: item.remises?.map((r) => r.id === remise.id ? { ...r, statut: "liberee" } : r) }))} /> : <span className="purchase-status">{remise.statut === "liberee" ? "Remise confirmée" : remise.statut === "remboursee" ? "Remboursée" : "En attente de paiement"}</span>}</div>)}</article>)}<ListPagination {...ordersPage} /></div>}</div>;
}

function formatRequirementLines(value: string): string {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[•·*-]\s*/, ""))
    .filter(Boolean)
    .map((line) => `• ${line}`)
    .join("\n");
}

function OpportunityFormView({ edit = false }: { edit?: boolean }) {
  const navigate = useNavigate();
  const id = useDashboardRouteId();
  const { session } = useOrion();
  const [saved, setSaved] = useState<boolean>(false);
  const [existingMission, setExistingMission] = useState<MissionRecord | null>(null);
  const [loadError, setLoadError] = useState("");
  const [missionTypes, setMissionTypes] = useState<MissionTypeRecord[]>([]);
  const [typesLoading, setTypesLoading] = useState(true);
  const opportunity = opportunityCatalog[0];
  const [form, setForm] = useState({
    titre: "",
    type: "Mission rémunérée",
    localisation: "",
    description: "",
    montant: "",
    frequencePaiement: "fixe",
    dureeMission: "",
    requis: "",
  });

  useEffect(() => {
    let isMounted = true;
    getMissionTypes()
      .then((rows) => { if (isMounted) setMissionTypes(rows); })
      .catch((error: unknown) => { if (isMounted) setLoadError(error instanceof Error ? error.message : "Impossible de charger les types de mission."); })
      .finally(() => { if (isMounted) setTypesLoading(false); });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    if (!edit || !id || !session?.token) return;
    getMissionById(Number(id), session.token)
      .then((mission) => {
        setExistingMission(mission);
        setForm({
          titre: mission.titre,
          type: mission.type ?? "Mission rémunérée",
          localisation: mission.localisation ?? "",
          description: mission.description ?? "",
          montant: String(mission.montant ?? ""),
          frequencePaiement: mission.frequencePaiement ?? "fixe",
          dureeMission: String(mission.dureeMission ?? 1),
          requis: formatRequirementLines(mission.requis ?? ""),
        });
      })
      .catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "Impossible de charger cette mission."));
  }, [edit, id, session?.token]);

  const updateField = (key: keyof typeof form, value: string): void => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    try {
      if (!session?.token) throw new Error("Vous devez vous reconnecter pour publier une opportunité.");
      const payload = {
        titre: form.titre || opportunity.title,
        type: form.type,
        localisation: form.localisation || opportunity.location,
        description: form.description || opportunity.description,
        descriptionCourte: (form.description || opportunity.description).slice(0, 180),
        montant: Number(form.montant || opportunity.amount.replace(/\D/g, "") || 0),
        frequencePaiement: form.frequencePaiement,
        dureeMission: Number(form.dureeMission || 1),
        datePublication: new Date().toISOString(),
        dateLimiteCandidature: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(),
        requis: formatRequirementLines(form.requis) || "• Expérience confirmée",
      };
      let created: MissionRecord;
      if (edit && id) {
        created = await updateMission(Number(id), payload, session.token);
      } else {
        created = await createMission(payload, session.token);
      }
      setSaved(true);
      if (created.publicationPayee === false) {
        toast.success(edit ? "Modifications enregistrées. Vous pourrez confirmer le paiement depuis vos opportunités." : "Brouillon enregistré. Vous pourrez confirmer le paiement depuis vos opportunités.");
        navigate("/dashboard/opportunities");
        return;
      }
      toast.success(edit ? "Votre opportunité a bien été modifiée." : "Votre opportunité est publiée.");
      navigate("/dashboard/opportunities");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Impossible de publier cette opportunité.";
      window.alert(message);
    }
  };

  return <div className="management-view narrow-management-view"><BackButton label="Mes opportunités" /><ManagementHeading eyebrow={edit ? "Modifier l'opportunité" : "Nouvelle opportunité"} title={edit ? "Modifier l'opportunité" : "Créer une opportunité"} description={edit && existingMission?.publicationPayee ? "Modifiez les informations de votre mission publiée." : "Enregistrez votre brouillon, puis confirmez les frais de 500 FCFA pour rendre l’opportunité accessible."} />{loadError ? <p className="auth-error">{loadError}</p> : null}<form className="management-form" onSubmit={submit}><div className="form-card"><div className="form-card-heading"><span className="form-card-icon"><BriefcaseBusiness size={18} /></span><div><h3>Brief de la mission</h3><p>Décrivez le projet et les conditions de collaboration.</p></div></div><div className="form-grid"><label className="form-full">Titre de l'opportunité<input required value={form.titre} onChange={(event) => updateField("titre", event.target.value)} placeholder="Ex. Photographe produit pour..." /></label><label>Type de mission<select required value={form.type} onChange={(event) => updateField("type", event.target.value)} disabled={typesLoading || missionTypes.length === 0}><option value="">{typesLoading ? "Chargement des types…" : "Choisir un type"}</option>{existingMission?.type && !missionTypes.some((missionType) => missionType.nom === existingMission.type) ? <option value={existingMission.type}>{existingMission.type} (type archivé)</option> : null}{missionTypes.map((missionType) => <option key={missionType.id} value={missionType.nom}>{missionType.nom}</option>)}</select></label><label>Localisation<input required value={form.localisation} onChange={(event) => updateField("localisation", event.target.value)} placeholder="Ville · À distance" /></label><label>Montant / rémunération<input required type="number" min="0" step="1" value={form.montant} onChange={(event) => updateField("montant", event.target.value)} placeholder="Ex. 250000" /></label><label>Fréquence de rémunération<select required value={form.frequencePaiement} onChange={(event) => updateField("frequencePaiement", event.target.value)}><option value="fixe">Une seule fois</option><option value="journalier">Par jour</option><option value="hebdomadaire">Par semaine</option><option value="mensuel">Par mois</option><option value="annuel">Par an</option></select></label><label>Durée de la mission (mois)<input required type="number" min="1" step="1" value={form.dureeMission} onChange={(event) => updateField("dureeMission", event.target.value)} placeholder="Ex. 2" /></label><label className="form-full">Description<textarea required className="form-textarea-tall" value={form.description} onChange={(event) => updateField("description", event.target.value)} placeholder="Quel est le contexte, le besoin et le résultat attendu ?" /></label><label className="form-full">Prérequis<textarea className="form-textarea-tall" value={form.requis} onChange={(event) => updateField("requis", event.target.value)} onKeyDown={(event) => { if (event.key !== "Enter") return; const input = event.currentTarget; const start = input.selectionStart; const end = input.selectionEnd; const next = `${input.value.slice(0, start)}\n• ${input.value.slice(end)}`; event.preventDefault(); updateField("requis", next); requestAnimationFrame(() => input.setSelectionRange(start + 3, start + 3)); }} placeholder="Saisissez un prérequis par ligne" /></label></div></div><div className="management-form-actions"><button type="button" className="button button-quiet" onClick={() => navigate(-1)}>Annuler</button><button type="submit" className="button button-dark" disabled={typesLoading || missionTypes.length === 0 || saved}>{saved ? "Enregistrement…" : edit ? "Enregistrer les modifications" : <>Créer le brouillon <ArrowRight size={15} /></>}</button></div></form></div>;
}

function OpportunityManagementDetail({ id }: { id: string }) {
  const navigate = useNavigate();
  const { session } = useOrion();
  const [mission, setMission] = useState<MissionRecord | null>(null);
  const [candidates, setCandidates] = useState<MissionCandidate[]>([]);
  const candidatesPage = usePagination(candidates);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    if (!id) {
      setLoading(false);
      setError("Identifiant d’opportunité invalide.");
      return () => { isMounted = false; };
    }
    setLoading(true);
    setMission(null);
    setCandidates([]);
    setError("");
    const loadMission = async (): Promise<MissionRecord | null> => {
      if (!session?.token) throw new Error("Connectez-vous avec le compte commerçant pour consulter cette opportunité.");
      const ownedMissions = await getMyMissions(session.token);
      return ownedMissions.find((item) => Number(item.id) === Number(id)) ?? null;
    };

    const candidateRequest = session?.token
      ? getMissionCandidates(Number(id), session.token)
      : Promise.reject(new Error("Connectez-vous avec le compte commerçant pour consulter les candidatures."));
    Promise.allSettled([loadMission(), candidateRequest])
      .then(([missionResult, candidatesResult]) => {
        if (!isMounted) return;
        if (missionResult.status === "fulfilled" && missionResult.value) setMission(missionResult.value);
        else setError(missionResult.status === "rejected" && missionResult.reason instanceof Error
          ? missionResult.reason.message
          : "Cette opportunité n’existe plus ou n’est pas accessible.");
        if (candidatesResult.status === "fulfilled") setCandidates(candidatesResult.value);
        else if (missionResult.status === "fulfilled" && missionResult.value) {
          setError(candidatesResult.reason instanceof Error ? candidatesResult.reason.message : "Impossible de charger les candidatures.");
        }
      })
      .catch((loadError: unknown) => { if (isMounted) setError(loadError instanceof Error ? loadError.message : "Impossible de charger les candidatures."); })
      .finally(() => { if (isMounted) setLoading(false); });
    return () => { isMounted = false; };
  }, [id, session?.token]);

  const changeCandidateStatus = async (candidate: MissionCandidate, statut: "acceptee" | "refusee"): Promise<void> => {
    if (!id || !session?.token) return;
    setUpdatingUserId(candidate.userId);
    setError("");
    try {
      const updated = await updateMissionCandidateStatus(Number(id), candidate.userId, statut, session.token);
      setCandidates((current) => current.map((item) => item.userId === candidate.userId ? { ...item, statut } : item));
      if (statut === "acceptee" && updated.discussionId) navigate(`/dashboard/messages?discussionId=${updated.discussionId}`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Impossible de mettre à jour cette candidature.");
    } finally { setUpdatingUserId(null); }
  };

  if (loading) return <div className="management-view"><BackButton label="Mes opportunités" /><OrionLoader label="Chargement de l’opportunité et des candidatures…" /></div>;
  if (!mission) return <div className="management-view"><BackButton label="Mes opportunités" /><ManagementHeading eyebrow="CANDIDATURES" title="Opportunité introuvable" description={error || `La requête n’a pas fourni l’opportunité #${id}.`} /></div>;

  return <div className="management-view"><BackButton label="Mes opportunités" /><div className="management-opportunity-detail"><div className="management-opportunity-detail-placeholder"><BriefcaseBusiness size={54} strokeWidth={1.15} /></div><div><span className="public-opportunity-tag tag-gold">{mission.type ?? "Opportunité"}</span><h2>{mission.titre}</h2><p>{mission.description}</p><div className="opportunity-detail-facts"><span><MapPin size={15} /> {mission.localisation}</span><span><Banknote size={15} /> {formatMissionRemuneration(mission.montant, mission.frequencePaiement)}</span><span><Package size={15} /> {mission.dureeMission ?? "Flexible"} mois</span></div>{mission.requis ? <p className="mission-requirements-detail"><strong>Prérequis</strong><br />{mission.requis}</p> : null}<button type="button" className="button button-dark" onClick={() => navigate(`/dashboard/opportunities/edit/${mission.id}`)}><Pencil size={15} /> Modifier l'opportunité</button></div></div><section className="candidate-panel"><div className="panel-heading"><div><span className="public-kicker">Candidatures</span><h2>Profils intéressés</h2></div><span className="candidate-count">{candidates.length} candidature{candidates.length === 1 ? "" : "s"}</span></div>{error ? <p className="auth-error">{error}</p> : null}{candidates.length === 0 ? <div className="store-list-empty"><BriefcaseBusiness size={22} /><p>Aucune candidature pour le moment.</p></div> : candidatesPage.pageItems.map((candidate) => {
    const firstName = candidate.candidat?.prenom ?? "";
    const lastName = candidate.candidat?.nom ?? "";
    const name = `${firstName} ${lastName}`.trim() || `Candidat #${candidate.userId}`;
    const initials = name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
    const statusLabel = candidate.statut === "acceptee" ? "Acceptée" : candidate.statut === "refusee" ? "Refusée" : "En attente";
    const acceptedExists = candidates.some((item) => item.userId !== candidate.userId && item.statut === "acceptee");
    return <div className="candidate-row" key={candidate.userId}>{candidate.candidat?.image ? <img className="candidate-profile-photo" src={getUploadUrl(candidate.candidat.image)} alt={`Photo de ${name}`} /> : <span className="avatar avatar-default avatar-rose">{initials}</span>}<div className="candidate-profile-copy"><strong>{name}</strong>{candidate.candidat?.specialite ? <span>{candidate.candidat.specialite}</span> : null}{candidate.candidat?.email ? <span className="candidate-contact-line"><Mail size={12} /> <ContactEmail email={candidate.candidat.email} className="candidate-email-button">{candidate.candidat.email}</ContactEmail></span> : null}{candidate.candidat?.telephone ? <span className="candidate-contact-line"><Phone size={12} /> <a href={`tel:${candidate.candidat.telephone}`}>{candidate.candidat.telephone}</a></span> : null}{candidate.candidat?.adresse ? <span className="candidate-contact-line"><MapPin size={12} /> {candidate.candidat.adresse}</span> : null}{candidate.message ? <small>{candidate.message}</small> : null}</div><span className="candidate-time">{new Date(candidate.dateCandidature).toLocaleDateString("fr-FR")}</span><span className={`status-pill ${candidate.statut === "acceptee" ? "status-green" : candidate.statut === "refusee" ? "status-gold" : ""}`}>{statusLabel}</span>{candidate.statut !== "refusee" ? <><button type="button" className="button button-quiet" disabled={updatingUserId !== null} onClick={() => changeCandidateStatus(candidate, "refusee")}>{updatingUserId === candidate.userId ? "Mise à jour…" : "Refuser"}</button>{candidate.statut === "en_attente" ? <button type="button" className="button button-dark" disabled={updatingUserId !== null || acceptedExists} title={acceptedExists ? "Refusez d’abord la candidature acceptée." : undefined} onClick={() => changeCandidateStatus(candidate, "acceptee")}>{updatingUserId === candidate.userId ? "Mise à jour…" : "Accepter"}</button> : null}</> : null}</div>;
  })}<ListPagination {...candidatesPage} /></section></div>;
}

function SubscriptionsView() {
  const { session } = useOrion();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => { if (!session?.token) return; let active = true; apiRequest<any>("/plan/current", { headers: { Authorization: `Bearer ${session.token}` } }).then((value) => { if (active) setData(value); }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Impossible de charger l’abonnement."); }); return () => { active = false; }; }, [session?.token]);
  const plan = data?.subscription;
  const usage = data?.usage;
  return <div className="management-view"><ManagementHeading eyebrow="Offre de lancement" title="Abonnement Standard" description="Un forfait gratuit pour commencer à vendre sur Orion." />{error ? <p className="auth-error">{error}</p> : !data ? <OrionLoader label="Chargement de votre abonnement…" /> : <><div className="subscription-current"><div className="subscription-current-icon"><ShieldCheck size={20} /></div><div><span>Votre forfait actif</span><strong>{plan?.titre ?? "Standard"} · Gratuit</strong><p>{usage?.boutiques ?? 0}/{plan?.nombreBoutiques ?? 1} boutique · {usage?.produits ?? 0}/{plan?.nombreProduits ?? 40} produits</p></div></div><div className="plan-grid"><article className="plan-card"><span className="plan-name">Standard</span><h3>0 FCFA<small> · gratuit au lancement</small></h3><p>Les fonctions essentielles pour lancer votre boutique.</p><ul><li><Check size={14} /> 1 boutique gérable</li><li><Check size={14} /> Jusqu’à 40 produits</li><li><Check size={14} /> Forfait actif automatiquement</li></ul><span className="status-pill status-green">Forfait actuel</span></article></div></>}</div>;
}

function SubscriptionCheckoutView() {
  const navigate = useNavigate();
  useEffect(() => { navigate("/dashboard/subscriptions", { replace: true }); }, [navigate]);
  return <div className="management-view"><p>Le forfait Standard gratuit est le seul disponible au lancement.</p></div>;
}

function SubscriptionSuccessView() {
  const navigate = useNavigate();
  useEffect(() => { navigate("/dashboard/subscriptions", { replace: true }); }, [navigate]);
  return <div className="management-view"><p>Aucun paiement d’abonnement n’est requis pour le forfait Standard.</p></div>;
}

function WithdrawalMethodsView() {
  const navigate = useNavigate();
  return <div className="management-view"><ManagementHeading eyebrow="Votre argent" title="Moyens de retrait" description="Gérez les comptes sur lesquels Orion vous verse vos revenus." action="Ajouter un moyen" onAction={() => navigate("/dashboard/withdrawal-methods/add")} /><div className="withdrawal-method-list">{withdrawalMethods.map((method) => <article className="withdrawal-method-card" key={method.id}><span className="withdrawal-method-icon">{method.type === "Mobile Money" ? <Banknote size={21} /> : <Landmark size={21} />}</span><div><span>{method.type}</span><strong>{method.label}</strong><p>{method.detail}</p></div><span className={`status-pill ${method.status === "Principal" ? "status-gold" : "status-green"}`}>{method.status}</span><button type="button" onClick={() => navigate(`/dashboard/withdrawal-methods/edit/${method.id}`)} aria-label={`Modifier ${method.label}`}><Pencil size={15} /></button></article>)}</div><div className="withdrawal-note"><ShieldCheck size={18} /><p>Vos données financières sont chiffrées. Orion ne stocke jamais vos codes secrets Mobile Money.</p></div></div>;
}

function WithdrawalFormView({ edit = false }: { edit?: boolean }) {
  const navigate = useNavigate();
  const [method, setMethod] = useState<string>("mobile");
  const submit = (event: FormEvent<HTMLFormElement>): void => { event.preventDefault(); navigate("/dashboard/withdrawal-methods"); };
  return <div className="management-view narrow-management-view"><BackButton label="Moyens de retrait" /><ManagementHeading eyebrow={edit ? "Modifier un moyen" : "Nouveau moyen de retrait"} title={edit ? "Modifier le compte" : "Ajouter un compte"} description="Les revenus validés seront versés sur ce compte." /><form className="management-form" onSubmit={submit}><div className="form-card"><div className="payment-options withdrawal-type-options"><label className={method === "mobile" ? "is-active" : ""}><input type="radio" name="withdrawal" checked={method === "mobile"} onChange={() => setMethod("mobile")} /><Banknote size={19} /><span><strong>Mobile Money</strong><small>Wave, Orange, MTN, Moov</small></span></label><label className={method === "bank" ? "is-active" : ""}><input type="radio" name="withdrawal" checked={method === "bank"} onChange={() => setMethod("bank")} /><Landmark size={19} /><span><strong>Compte bancaire</strong><small>Banques locales et régionales</small></span></label></div><div className="form-grid"><label>Nom du compte<input required defaultValue={edit ? "Wave Côte d'Ivoire" : ""} placeholder="Ex. Wave Côte d'Ivoire" /></label><label>{method === "mobile" ? "Numéro de téléphone" : "Numéro de compte"}<input required defaultValue={edit ? "+225 07 08 24 18 40" : ""} placeholder={method === "mobile" ? "+225 07 00 00 00 00" : "0000000000"} /></label><label className="form-full">Nom du titulaire<input required defaultValue={edit ? "Jean Dupont" : ""} placeholder="Tel qu'indiqué sur le compte" /></label></div></div><div className="management-form-actions"><button type="button" className="button button-quiet" onClick={() => navigate(-1)}>Annuler</button><button type="submit" className="button button-dark">Enregistrer <Check size={15} /></button></div></form></div>;
}

function ProfileView() {
  const { session, updateSession, logout } = useOrion();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [saved, setSaved] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!session?.token) return;
    let isMounted = true;
    getCurrentUser(session.token)
      .then((user) => {
        if (!isMounted) return;
        setProfile(user);
        updateSession({ userId: user.id, email: user.email, name: [user.prenom, user.nom].filter(Boolean).join(" "), image: user.image });
      })
      .catch((reason: unknown) => {
        if (!isMounted) return;
        const message = reason instanceof Error ? reason.message : "Impossible de charger le profil.";
        setError(message);
        if (/token invalide|token.*expiré/i.test(message)) {
          logout();
          navigate("/login", { replace: true, state: { from: "/dashboard/profile" } });
        }
      })
      .finally(() => { if (isMounted) setIsLoading(false); });
    return () => { isMounted = false; };
  }, [session?.token]);

  useEffect(() => {
    if (!photo) { setPhotoPreview(""); return; }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const updateField = <K extends keyof AuthUser>(field: K, value: AuthUser[K]): void => {
    setProfile((current) => current ? { ...current, [field]: value } : current);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!session?.token || !profile) return;
    setIsSaving(true);
    setError("");
    const payload = new FormData();
    ["prenom", "nom", "email", "contact", "date_naissance", "adresse", "specialite", "localisation"].forEach((field) => {
      payload.append(field, String(profile[field as keyof AuthUser] ?? ""));
    });
    if (password) payload.append("password", password);
    if (photo) payload.append("image", photo);
    try {
      const updated = await updateUser(profile.id, payload, session.token);
      setProfile(updated);
      setPassword("");
      setPhoto(null);
      updateSession({ userId: updated.id, email: updated.email, name: [updated.prenom, updated.nom].filter(Boolean).join(" "), image: updated.image });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d'enregistrer le profil.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <div className="management-view narrow-management-view"><ManagementHeading eyebrow="Votre identité Orion" title="Profil" description="Chargement de vos informations…" /></div>;
  if (!profile) return <div className="management-view narrow-management-view"><ManagementHeading eyebrow="Votre identité Orion" title="Profil" description="Impossible de charger vos informations." />{error ? <p className="auth-error">{error}</p> : null}</div>;

  const displayName = [profile.prenom, profile.nom].filter(Boolean).join(" ");
  const profileImage = photoPreview || (profile.image ? getUploadUrl(profile.image) : "");
  return <div className="management-view narrow-management-view">
    <ManagementHeading eyebrow="Votre identité Orion" title="Profil" description="Mettez à jour les informations enregistrées sur votre compte." />
    <div className="profile-header-card">
      <button type="button" className="profile-large-avatar profile-avatar-button" onClick={() => fileInput.current?.click()} aria-label="Choisir une photo de profil">
        {profileImage ? <img src={profileImage} alt="Photo de profil" /> : displayName.slice(0, 2).toUpperCase()}
        <span className="profile-avatar-edit"><ImagePlus size={14} /></span>
      </button>
      <input ref={fileInput} className="sr-only" type="file" accept="image/*" onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} />
      <div><span className="public-kicker">Profil personnel</span><h3>{displayName || profile.email}</h3><p>{roleLabel(profile.role)} · {profile.email}</p></div>
      <button type="button" className="button button-quiet" onClick={() => fileInput.current?.click()}><ImagePlus size={15} /> Changer la photo</button>
    </div>
    <form className="management-form" onSubmit={submit}>
      <div className="form-card">
        <div className="form-card-heading"><span className="form-card-icon"><Settings2 size={18} /></span><div><h3>Informations personnelles</h3><p>Modifiez les informations associées à votre compte Orion.</p></div></div>
        <div className="form-grid">
          <label>Prénom<input required value={profile.prenom ?? ""} onChange={(event) => updateField("prenom", event.target.value)} /></label>
          <label>Nom<input required value={profile.nom ?? ""} onChange={(event) => updateField("nom", event.target.value)} /></label>
          <label>Email<input required type="email" value={profile.email} onChange={(event) => updateField("email", event.target.value)} /></label>
          <label>Téléphone<input value={profile.contact ?? ""} onChange={(event) => updateField("contact", event.target.value)} /></label>
          <label>Date de naissance<input type="date" value={profile.date_naissance?.slice(0, 10) ?? ""} onChange={(event) => updateField("date_naissance", event.target.value)} /></label>
          <div className="profile-role-locked form-full"><span>Rôle du compte</span><strong>{roleLabel(profile.role)}</strong><small>Le rôle choisi à la création du compte ne peut pas être modifié.</small></div>
          <label className="form-full">Adresse<input value={profile.adresse ?? ""} onChange={(event) => updateField("adresse", event.target.value)} /></label>
          <label>Spécialité<input value={profile.specialite ?? ""} onChange={(event) => updateField("specialite", event.target.value)} /></label>
          <label>Localisation<input value={profile.localisation ?? ""} onChange={(event) => updateField("localisation", event.target.value)} /></label>
          <label className="form-full">Nouveau mot de passe<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Laissez vide pour le conserver" /></label>
        </div>
      </div>
      {error ? <p className="auth-error">{error}</p> : null}
      <div className="management-form-actions"><button type="submit" className="button button-dark" disabled={isSaving}>{saved ? <><Check size={15} /> Profil enregistré</> : isSaving ? "Enregistrement…" : <>Enregistrer le profil <ArrowRight size={15} /></>}</button></div>
    </form>
  </div>;
}
function InternalCheckoutView() {
  const navigate = useNavigate();
  return <div className="management-view"><BackButton label="Marketplace interne" /><ManagementHeading eyebrow="Achat interne" title="Finaliser l'achat" description="Achetez un produit sans quitter votre espace Orion." /><div className="internal-checkout-card"><div className="checkout-order-line"><img src={catalogProducts[0].image} alt="" /><div><strong>{catalogProducts[0].name}</strong><span>{catalogProducts[0].store} · {formatCfa(catalogProducts[0].price)}</span></div></div><div className="checkout-summary-total"><span>Total</span><strong>{formatCfa(catalogProducts[0].price)}</strong></div><button type="button" className="button button-dark" onClick={() => navigate("/dashboard")}>Confirmer le paiement <ArrowRight size={15} /></button></div></div>;
}

function AdminDashboardView() {
  const { session } = useOrion();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session?.token) return;
    let active = true;
    const loadStats = () => {
      getAdminDashboardStats(session.token!)
        .then((result) => { if (active) { setStats(result); setError(""); } })
        .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Impossible de charger les indicateurs."); });
    };
    loadStats();
    const refreshTimer = window.setInterval(loadStats, 30_000);
    window.addEventListener("focus", loadStats);
    return () => { active = false; window.clearInterval(refreshTimer); window.removeEventListener("focus", loadStats); };
  }, [session?.token]);

  const chartColors = ["#84133a", "#c47c52", "#d9b66f"];
  return <div className="management-view admin-management-view admin-dashboard-view">
    <ManagementHeading eyebrow="Vue d’ensemble" title="Tableau de bord" description="Les indicateurs réels d’Orion : ventes payées, comptes, catalogue et engagement." />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {!stats && !error ? <OrionLoader label="Chargement des données de la plateforme…" /> : null}
    {stats ? <>
      <div className="admin-dashboard-kpis">
        <article><span><Banknote size={17} /> Chiffre d’affaires payé</span><strong>{formatCfa(stats.revenue)}</strong><small>Commandes au statut payé</small></article>
        <article><span><ShoppingBag size={17} /> Ventes confirmées</span><strong>{stats.paidOrders.toLocaleString("fr-FR")}</strong><small>{stats.allOrders.toLocaleString("fr-FR")} commandes au total</small></article>
        <article><span><UsersRound size={17} /> Utilisateurs inscrits</span><strong>{stats.users.toLocaleString("fr-FR")}</strong><small>{stats.merchants.toLocaleString("fr-FR")} commerçants</small></article>
        <article><span><Package size={17} /> Produits publiés</span><strong>{stats.publishedProducts.toLocaleString("fr-FR")}</strong><small>{stats.products.toLocaleString("fr-FR")} produits au catalogue</small></article>
        <article><span><Heart size={17} /> J’aime reçus</span><strong>{stats.totalLikes.toLocaleString("fr-FR")}</strong><small>Likes enregistrés sur les produits</small></article>
      </div>
      <div className="admin-dashboard-chart-grid">
        <section className="admin-dashboard-panel admin-sales-panel"><div className="admin-dashboard-panel-heading"><div><span className="public-kicker">Évolution</span><h3>Chiffre d’affaires</h3></div><span className="admin-chart-legend"><i /> Ventes payées · 6 mois</span></div><div className="admin-chart-area"><ResponsiveContainer width="100%" height="100%"><AreaChart data={stats.monthlySales} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}><defs><linearGradient id="adminRevenueGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8a1538" stopOpacity={0.22} /><stop offset="95%" stopColor="#8a1538" stopOpacity={0.01} /></linearGradient></defs><CartesianGrid stroke="#efe7e2" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#8b7e7e", fontSize: 11 }} /><YAxis axisLine={false} tickLine={false} width={72} tick={{ fill: "#8b7e7e", fontSize: 10 }} tickFormatter={(value: number) => `${Math.round(value / 1000)}k`} /><Tooltip formatter={(value) => [formatCfa(Number(value)), "Ventes payées"]} contentStyle={{ border: "1px solid #eee5dd", borderRadius: 12, fontSize: 12 }} /><Area type="monotone" dataKey="revenue" stroke="#861438" strokeWidth={3} fill="url(#adminRevenueGradient)" activeDot={{ r: 5, strokeWidth: 0, fill: "#861438" }} /></AreaChart></ResponsiveContainer></div></section>
        <section className="admin-dashboard-panel"><div className="admin-dashboard-panel-heading"><div><span className="public-kicker">Communauté</span><h3>Comptes par profil</h3></div></div><div className="admin-role-chart"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={stats.userRoles} dataKey="value" nameKey="name" innerRadius={61} outerRadius={91} paddingAngle={4} stroke="none">{stats.userRoles.map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip formatter={(value, name) => [`${Number(value).toLocaleString("fr-FR")} comptes`, name]} contentStyle={{ border: "1px solid #eee5dd", borderRadius: 12, fontSize: 12 }} /></PieChart></ResponsiveContainer><div className="admin-role-total"><strong>{stats.users.toLocaleString("fr-FR")}</strong><span>comptes</span></div></div><div className="admin-role-legend">{stats.userRoles.map((role, index) => <div key={role.name}><i style={{ background: chartColors[index % chartColors.length] }} /><span>{role.name}</span><strong>{role.value.toLocaleString("fr-FR")}</strong></div>)}</div></section>
        <section className="admin-dashboard-panel"><div className="admin-dashboard-panel-heading"><div><span className="public-kicker">Activité commerciale</span><h3>Commandes payées</h3></div><span className="admin-panel-total">{stats.paidOrders.toLocaleString("fr-FR")}</span></div><div className="admin-chart-area admin-orders-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={stats.monthlySales} margin={{ top: 12, right: 10, left: -18, bottom: 0 }}><CartesianGrid stroke="#efe7e2" strokeDasharray="4 5" vertical={false} /><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#8b7e7e", fontSize: 11 }} /><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#8b7e7e", fontSize: 10 }} /><Tooltip formatter={(value) => [Number(value).toLocaleString("fr-FR"), "Commandes payées"]} contentStyle={{ border: "1px solid #eee5dd", borderRadius: 12, fontSize: 12 }} /><Bar dataKey="orders" fill="#c28a63" radius={[6, 6, 0, 0]} maxBarSize={35} /></BarChart></ResponsiveContainer></div></section>
        <section className="admin-dashboard-panel admin-top-liked-panel"><div className="admin-dashboard-panel-heading"><div><span className="public-kicker">Engagement</span><h3>Produits les plus aimés</h3></div><Heart size={17} /></div>{stats.topLikedProducts.length ? <div className="admin-top-liked-list">{stats.topLikedProducts.map((product, index) => <div className="admin-top-liked-row" key={product.id}><span>{String(index + 1).padStart(2, "0")}</span><strong title={product.name}>{product.name}</strong><div><i style={{ width: `${Math.max(5, product.likes / Math.max(1, stats.topLikedProducts[0].likes) * 100)}%` }} /></div><b>{product.likes.toLocaleString("fr-FR")}</b></div>)}</div> : <div className="admin-chart-empty"><Heart size={20} /><span>Les premiers likes apparaîtront ici.</span></div>}</section>
      </div>
      <p className="admin-dashboard-footnote"><TrendingUp size={14} /> Le chiffre d’affaires inclut uniquement les commandes marquées comme payées. Les graphiques affichent les six derniers mois, avec zéro lorsqu’il n’y a pas eu d’activité.</p>
    </> : null}
  </div>;
}

const userRoleLabel = (role?: string) => role === "ADMIN" ? "Administrateur" : role === "COMMERCANT" ? "Commerçant" : role === "GESTIONNAIRE_LIVRAISON" ? "Gestionnaire de livraison" : role === "LIVREUR" ? "Livreur" : "Jeune entrepreneur";

function AdminUserAvatar({ user, large = false }: { user: AdminUser; large?: boolean }) {
  const initials = `${user.prenom?.[0] ?? ""}${user.nom?.[0] ?? ""}`.toUpperCase();
  return <span className={`admin-user-avatar ${large ? "is-large" : ""}`}>{user.image ? <img src={getUploadUrl(user.image)} alt="" /> : initials || <UserRound size={large ? 30 : 16} />}</span>;
}

function AdminUserDialog({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  const birthDate = user?.date_naissance && !Number.isNaN(new Date(user.date_naissance).getTime()) ? new Date(user.date_naissance).toLocaleDateString("fr-FR") : user?.date_naissance;
  const details: Array<[string, string | undefined]> = user ? [
    ["E-mail", user.email], ["Téléphone", user.contact], ["Adresse", user.adresse], ["Localisation", user.localisation],
    ["Pays", user.pays], ["Date de naissance", birthDate], ["Spécialité", user.specialite],
  ] : [];
  return <DialogPrimitive.Root open={Boolean(user)} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogPrimitive.Portal><DialogPrimitive.Overlay className="admin-user-dialog-overlay" /><DialogPrimitive.Content className="admin-user-dialog" aria-describedby={undefined}>
      {user ? <>
        <DialogPrimitive.Close className="admin-user-dialog-close" aria-label="Fermer"><X size={18} /></DialogPrimitive.Close>
        <div className="admin-user-dialog-head"><AdminUserAvatar user={user} large /><div><span className="status-pill">{userRoleLabel(user.role)}</span><DialogPrimitive.Title>{[user.prenom, user.nom].filter(Boolean).join(" ") || "Sans nom"}</DialogPrimitive.Title><small>Compte #{user.id}</small></div></div>
        <dl className="admin-user-dialog-details">{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value?.trim() ? value : "Non renseigné"}</dd></div>)}</dl>
      </> : null}
    </DialogPrimitive.Content></DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}

function AdminUsersView() {
  const { session } = useOrion();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  useEffect(() => {
    let active = true;
    if (!session?.token) { setLoading(false); setError("Votre session administrateur est introuvable. Reconnectez-vous."); return () => { active = false; }; }
    setLoading(true);
    setError("");
    getAdminUsers(session.token)
      .then((response) => {
        if (!active) return;
        if (!Array.isArray(response)) throw new Error("Le serveur a renvoyé une liste d’utilisateurs au format inattendu.");
        setUsers(response.filter((user): user is AdminUser => Boolean(user && typeof user === "object")));
      })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Impossible de charger les utilisateurs."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [session?.token]);
  const filtered = users.filter((user) => `${user.prenom ?? ""} ${user.nom ?? ""} ${user.email ?? ""} ${user.role ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const filteredPage = usePagination(filtered);
  return <div className="management-view admin-management-view"><ManagementHeading eyebrow="ADMINISTRATION" title="Tous les utilisateurs" description={`${users.length} compte${users.length === 1 ? "" : "s"} enregistré${users.length === 1 ? "" : "s"} sur Orion.`} /><div className="management-toolbar"><div className="public-search"><Search size={16} /><input aria-label="Rechercher un utilisateur" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nom, e-mail ou rôle" /></div></div>{error ? <p className="auth-error" role="alert">{error}</p> : loading ? <OrionLoader label="Chargement des utilisateurs…" /> : <ManagementTable><div className="management-table-head admin-users-head"><span>Utilisateur</span><span>E-mail</span><span>RÔLE</span><span>Localisation</span></div>{filtered.length === 0 ? <div className="admin-users-empty">{users.length === 0 ? "Aucun utilisateur n’est encore enregistré." : "Aucun utilisateur ne correspond à cette recherche."}</div> : filteredPage.pageItems.map((user, index) => <button type="button" className="management-table-row admin-users-row" key={user.id ?? `user-${index}`} onClick={() => setSelectedUser(user)} aria-label={`Voir le profil de ${[user.prenom, user.nom].filter(Boolean).join(" ") || user.email}`}><div className="management-product-cell"><AdminUserAvatar user={user} /><div><strong>{[user.prenom, user.nom].filter(Boolean).join(" ") || "Sans nom"}</strong><small>Compte #{user.id}</small></div></div><span>{user.email || "—"}</span><span className="status-pill">{userRoleLabel(user.role)}</span><span>{user.localisation || "—"}</span></button>)}<ListPagination {...filteredPage} /></ManagementTable>}<AdminUserDialog user={selectedUser} onClose={() => setSelectedUser(null)} /></div>;
}

type HelpDraft = { kind: "category" | "question"; id: number | null; categoryId?: number; titre: string; description: string };

function AdminHelpView() {
  const { session } = useOrion();
  const [categories, setCategories] = useState<HelpCategory[]>([]);
  const categoriesPage = usePagination(categories);
  const [draft, setDraft] = useState<HelpDraft | null>(null);
  const [newCategory, setNewCategory] = useState({ titre: "", description: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const reload = async () => {
    setError("");
    try { setCategories(await getHelpCategories()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de charger l’aide."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, []);

  const run = async (action: (token: string) => Promise<unknown>, success: string) => {
    if (!session?.token) return false;
    setSaving(true);
    try { await action(session.token); await reload(); toast.success(success); return true; }
    catch (reason) { const message = reason instanceof Error ? reason.message : "L’opération a échoué."; setError(message); toast.error(message); return false; }
    finally { setSaving(false); }
  };
  const addCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (await run((token) => createHelpCategory(newCategory, token), "Catégorie ajoutée.")) setNewCategory({ titre: "", description: "" });
  };
  const saveDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;
    const payload = { titre: draft.titre, description: draft.description };
    const saved = draft.kind === "category"
      ? await run((token) => draft.id ? updateHelpCategory(draft.id, payload, token) : createHelpCategory(payload, token), "Catégorie enregistrée.")
      : await run((token) => draft.id ? updateHelpQuestion(draft.id, payload, token) : createHelpQuestion(draft.categoryId ?? 0, payload, token), "Question enregistrée.");
    if (saved) setDraft(null);
  };
  const removeCategory = (category: HelpCategory) => { if (window.confirm(`Supprimer la catégorie « ${category.titre} » et ses ${category.questions.length} question(s) ?`)) void run((token) => deleteHelpCategory(category.id, token), "Catégorie supprimée."); };
  const removeQuestion = (question: HelpQuestion) => { if (window.confirm(`Supprimer la question « ${question.titre} » ?`)) void run((token) => deleteHelpQuestion(question.id, token), "Question supprimée."); };
  const isEditing = (kind: HelpDraft["kind"], id: number | null, categoryId?: number) => draft?.kind === kind && draft.id === id && (id !== null || draft.categoryId === categoryId);
  const draftForm = (questionMode: boolean) => draft ? <form className="admin-help-form" onSubmit={saveDraft}>
    <label>{questionMode ? "Question" : "Titre"}<input required autoFocus maxLength={questionMode ? 255 : 150} value={draft.titre} onChange={(event) => setDraft({ ...draft, titre: event.target.value })} /></label>
    <label>{questionMode ? "Réponse" : "Description"}{questionMode ? <textarea required maxLength={5000} rows={4} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /> : <input maxLength={500} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />}</label>
    <div><button className="button button-dark" disabled={saving || !draft.titre.trim() || (questionMode && !draft.description.trim())}>Enregistrer</button><button type="button" className="button button-quiet" onClick={() => setDraft(null)}>Annuler</button></div>
  </form> : null;

  return <div className="management-view admin-management-view"><ManagementHeading eyebrow="ADMINISTRATION" title="Centre d’aide" description="Les catégories et questions ci-dessous sont affichées sur la page publique Aide." />
    <form className="store-category-add admin-help-add" onSubmit={addCategory}><label>Nouvelle catégorie<input required maxLength={150} value={newCategory.titre} onChange={(event) => setNewCategory({ ...newCategory, titre: event.target.value })} placeholder="Ex. Livraison" /></label><label>Description<input maxLength={500} value={newCategory.description} onChange={(event) => setNewCategory({ ...newCategory, description: event.target.value })} placeholder="Ex. Délais, adresse, suivi" /></label><button className="button button-dark" disabled={saving || !newCategory.titre.trim()}><Plus size={15} /> Ajouter</button></form>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {loading ? <OrionLoader label="Chargement de l’aide…" /> : <div className="admin-help-list">
      {categoriesPage.pageItems.map((category) => <section className="admin-help-category" key={category.id}>
        {isEditing("category", category.id) ? draftForm(false) : <div className="admin-help-category-heading"><div><strong>{category.titre}</strong>{category.description ? <small>{category.description}</small> : null}</div><div><button type="button" className="table-icon-button" aria-label={`Modifier ${category.titre}`} onClick={() => setDraft({ kind: "category", id: category.id, titre: category.titre, description: category.description })}><Pencil size={15} /></button><button type="button" className="table-icon-button danger" aria-label={`Supprimer ${category.titre}`} disabled={saving} onClick={() => removeCategory(category)}><Trash2 size={15} /></button></div></div>}
        <div className="admin-help-questions">
          {category.questions.map((question) => isEditing("question", question.id) ? <div key={question.id}>{draftForm(true)}</div> : <article className="admin-help-question" key={question.id}><div><strong>{question.titre}</strong><p>{question.description}</p></div><div><button type="button" className="table-icon-button" aria-label={`Modifier ${question.titre}`} onClick={() => setDraft({ kind: "question", id: question.id, categoryId: category.id, titre: question.titre, description: question.description })}><Pencil size={15} /></button><button type="button" className="table-icon-button danger" aria-label={`Supprimer ${question.titre}`} disabled={saving} onClick={() => removeQuestion(question)}><Trash2 size={15} /></button></div></article>)}
          {!category.questions.length ? <p className="admin-help-empty">Aucune question dans cette catégorie.</p> : null}
          {isEditing("question", null, category.id) ? draftForm(true) : <button type="button" className="button button-quiet admin-help-add-question" onClick={() => setDraft({ kind: "question", id: null, categoryId: category.id, titre: "", description: "" })}><Plus size={15} /> Ajouter une question</button>}
        </div>
      </section>)}<ListPagination {...categoriesPage} />
      {!categories.length ? <p>Aucune catégorie d’aide pour le moment.</p> : null}
    </div>}
  </div>;
}

function AdminStoreCategoriesView() {
  const { session } = useOrion();
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const categoriesPage = usePagination(categories);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const reload = async () => {
    setError("");
    try { setCategories(await getStoreCategories()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de charger les catégories."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, []);

  const addCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session?.token || !newName.trim()) return;
    setSaving(true);
    try { await createStoreCategory(newName.trim(), session.token); setNewName(""); await reload(); toast.success("Catégorie ajoutée."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible d’ajouter la catégorie."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };
  const saveCategory = async (id: number) => {
    if (!session?.token || !editingName.trim()) return;
    setSaving(true);
    try { await updateStoreCategory(id, editingName.trim(), session.token); setEditingId(null); setEditingName(""); await reload(); toast.success("Catégorie mise à jour."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible de modifier la catégorie."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };
  const removeCategory = async (id: number, nom: string) => {
    if (!session?.token || !window.confirm(`Supprimer la catégorie « ${nom} » ?`)) return;
    setSaving(true);
    try { await deleteStoreCategory(id, session.token); await reload(); toast.success("Catégorie supprimée."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible de supprimer la catégorie."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };

  return <div className="management-view admin-management-view"><ManagementHeading eyebrow="ADMINISTRATION" title="Catégories de boutique" description="Les catégories ci-dessous sont proposées aux commerçants lors de la création de leur boutique." />
    <form className="store-category-add" onSubmit={addCategory}><label>Nouvelle catégorie<input required maxLength={100} value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Ex. Artisanat" /></label><button className="button button-dark" disabled={saving || !newName.trim()}><Plus size={15} /> Ajouter</button></form>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {loading ? <OrionLoader label="Chargement des catégories…" /> : <div className="store-category-admin-list">{categoriesPage.pageItems.map((category) => <article className="store-category-admin-row" key={category.id}>{editingId === category.id ? <input aria-label="Nom de la catégorie" maxLength={100} value={editingName} onChange={(event) => setEditingName(event.target.value)} /> : <strong>{category.nom}</strong>}<div>{editingId === category.id ? <><button type="button" className="button button-dark" disabled={saving || !editingName.trim()} onClick={() => void saveCategory(category.id)}>Enregistrer</button><button type="button" className="button button-quiet" onClick={() => setEditingId(null)}>Annuler</button></> : <><button type="button" className="table-icon-button" aria-label={`Modifier ${category.nom}`} onClick={() => { setEditingId(category.id); setEditingName(category.nom); }}><Pencil size={15} /></button><button type="button" className="table-icon-button danger" aria-label={`Supprimer ${category.nom}`} disabled={saving} onClick={() => void removeCategory(category.id, category.nom)}><Trash2 size={15} /></button></>}</div></article>)}<ListPagination {...categoriesPage} />{!categories.length ? <p>Aucune catégorie définie.</p> : null}</div>}
  </div>;
}

function AdminProductCategoriesView() {
  const { session } = useOrion();
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const categoriesPage = usePagination(categories);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const reload = async () => {
    setError("");
    try { setCategories(await getProductCategories()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de charger les catégories de produits."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, []);

  const addCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session?.token || !newName.trim()) return;
    setSaving(true);
    try { await createProductCategory(newName.trim(), session.token); setNewName(""); await reload(); toast.success("Catégorie de produit ajoutée."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible d’ajouter la catégorie."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };
  const saveCategory = async (id: number) => {
    if (!session?.token || !editingName.trim()) return;
    setSaving(true);
    try { await updateProductCategory(id, editingName.trim(), session.token); setEditingId(null); setEditingName(""); await reload(); toast.success("Catégorie de produit mise à jour."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible de modifier la catégorie."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };
  const removeCategory = async (id: number, name: string) => {
    if (!session?.token || !window.confirm(`Supprimer la catégorie « ${name} » ? Les produits associés ne seront plus catégorisés.`)) return;
    setSaving(true);
    try { await deleteProductCategory(id, session.token); await reload(); toast.success("Catégorie de produit supprimée."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible de supprimer la catégorie."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };

  return <div className="management-view admin-management-view"><ManagementHeading eyebrow="ADMINISTRATION" title="Catégories de produits" description="Les catégories ci-dessous sont proposées aux commerçants lors de la création d’un produit." />
    <form className="store-category-add" onSubmit={addCategory}><label>Nouvelle catégorie<input required maxLength={100} value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Ex. Artisanat" /></label><button className="button button-dark" disabled={saving || !newName.trim()}><Plus size={15} /> Ajouter</button></form>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {loading ? <OrionLoader label="Chargement des catégories…" /> : <div className="store-category-admin-list">{categoriesPage.pageItems.map((category) => <article className="store-category-admin-row" key={category.id}>{editingId === category.id ? <input aria-label="Nom de la catégorie" maxLength={100} value={editingName} onChange={(event) => setEditingName(event.target.value)} /> : <strong>{category.libellé}</strong>}<div>{editingId === category.id ? <><button type="button" className="button button-dark" disabled={saving || !editingName.trim()} onClick={() => void saveCategory(category.id)}>Enregistrer</button><button type="button" className="button button-quiet" onClick={() => setEditingId(null)}>Annuler</button></> : <><button type="button" className="table-icon-button" aria-label={`Modifier ${category.libellé}`} onClick={() => { setEditingId(category.id); setEditingName(category.libellé); }}><Pencil size={15} /></button><button type="button" className="table-icon-button danger" aria-label={`Supprimer ${category.libellé}`} disabled={saving} onClick={() => void removeCategory(category.id, category.libellé)}><Trash2 size={15} /></button></>}</div></article>)}<ListPagination {...categoriesPage} />{!categories.length ? <p>Aucune catégorie définie.</p> : null}</div>}
  </div>;
}

function AdminMissionTypesView() {
  const { session } = useOrion();
  const [missionTypes, setMissionTypes] = useState<MissionTypeRecord[]>([]);
  const missionTypesPage = usePagination(missionTypes);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const reload = async () => {
    setError("");
    try { setMissionTypes(await getMissionTypes()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de charger les types de mission."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, []);

  const addType = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session?.token || !newName.trim()) return;
    setSaving(true);
    try { await createMissionType(newName.trim(), session.token); setNewName(""); await reload(); toast.success("Type de mission ajouté."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible d’ajouter le type de mission."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };
  const saveType = async (id: number) => {
    if (!session?.token || !editingName.trim()) return;
    setSaving(true);
    try { await updateMissionType(id, editingName.trim(), session.token); setEditingId(null); setEditingName(""); await reload(); toast.success("Type de mission mis à jour."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible de modifier le type de mission."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };
  const removeType = async (id: number, nom: string) => {
    if (!session?.token || !window.confirm(`Supprimer le type « ${nom} » ? Les opportunités déjà créées garderont leur type.`)) return;
    setSaving(true);
    try { await deleteMissionType(id, session.token); await reload(); toast.success("Type de mission supprimé."); }
    catch (reason) { const message = reason instanceof Error ? reason.message : "Impossible de supprimer le type de mission."; setError(message); toast.error(message); }
    finally { setSaving(false); }
  };

  return <div className="management-view admin-management-view"><ManagementHeading eyebrow="ADMINISTRATION" title="Types de mission" description="Les types ci-dessous sont proposés aux commerçants lors de la création d’une opportunité." />
    <form className="store-category-add" onSubmit={addType}><label>Nouveau type<input required maxLength={100} value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Ex. Stage rémunéré" /></label><button className="button button-dark" disabled={saving || !newName.trim()}><Plus size={15} /> Ajouter</button></form>
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {loading ? <OrionLoader label="Chargement des types de mission…" /> : <div className="store-category-admin-list">{missionTypesPage.pageItems.map((missionType) => <article className="store-category-admin-row" key={missionType.id}>{editingId === missionType.id ? <input aria-label="Nom du type de mission" maxLength={100} value={editingName} onChange={(event) => setEditingName(event.target.value)} /> : <strong>{missionType.nom}</strong>}<div>{editingId === missionType.id ? <><button type="button" className="button button-dark" disabled={saving || !editingName.trim()} onClick={() => void saveType(missionType.id)}>Enregistrer</button><button type="button" className="button button-quiet" onClick={() => setEditingId(null)}>Annuler</button></> : <><button type="button" className="table-icon-button" aria-label={`Modifier ${missionType.nom}`} onClick={() => { setEditingId(missionType.id); setEditingName(missionType.nom); }}><Pencil size={15} /></button><button type="button" className="table-icon-button danger" aria-label={`Supprimer ${missionType.nom}`} disabled={saving} onClick={() => void removeType(missionType.id, missionType.nom)}><Trash2 size={15} /></button></>}</div></article>)}<ListPagination {...missionTypesPage} />{!missionTypes.length ? <p>Aucun type de mission défini.</p> : null}</div>}
  </div>;
}

function AdminOrdersView() {
  const { session } = useOrion();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [pendingChange, setPendingChange] = useState<{ order: AdminOrder; target: AdminOrderStatus } | null>(null);
  const [updatingOrder, setUpdatingOrder] = useState(false);

  const loadOrders = async () => {
    if (!session?.token) return;
    setLoading(true);
    try {
      setOrders(await getAdminOrders(session.token));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger les commandes.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!session?.token) return;
    void loadOrders();
  }, [session?.token]);

  const applyStatusChange = async () => {
    if (!session?.token || !pendingChange) return;
    const { order, target } = pendingChange;
    setUpdatingOrder(true);
    try {
      const updated = await changeAdminOrderStatus(order.id, target, session.token);
      setOrders((current) => current.map((item) => item.id === order.id ? { ...item, statut: updated.statut, allowedTransitions: updated.allowedTransitions } : item));
      toast.success(`Commande ${order.reference || `#${order.id}`} : ${ORDER_STATUS_META[target].label.toLowerCase()}.`);
      setPendingChange(null);
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "Impossible de modifier le statut de cette commande.");
    } finally {
      setUpdatingOrder(false);
    }
  };

  const filtered = orders.filter((order) => {
    const sellers = order.vendeurs?.map((seller) => `${seller.prenom} ${seller.nom} ${seller.email}`).join(" ") ?? "";
    return `${order.reference} ${order.id} ${order.utilisateur?.email ?? order.clientEmail ?? ""} ${sellers} ${order.statut}`.toLowerCase().includes(query.trim().toLowerCase());
  });
  const filteredPage = usePagination(filtered);
  return <div className="management-view admin-management-view"><ManagementHeading eyebrow="ADMINISTRATION" title="Toutes les commandes" description={`${orders.length} commande${orders.length === 1 ? "" : "s"}, tous les comptes confondus.`} /><div className="management-toolbar"><div className="public-search"><Search size={16} /><input aria-label="Rechercher une commande" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Référence, client, vendeur ou statut" /></div></div>{error ? <p className="auth-error" role="alert">{error}</p> : loading ? <OrionLoader label="Chargement des commandes…" /> : <ManagementTable className="admin-order-table"><div className="management-table-head admin-order-head"><span>Commande</span><span>Client</span><span>VENDEUR(S)</span><span>Produits</span><span>Total</span><span>Statut</span><span /></div>{filteredPage.pageItems.map((order) => {
    const customerName = [order.clientPrenom ?? order.utilisateur?.prenom, order.clientNom ?? order.utilisateur?.nom].filter(Boolean).join(" ") || order.clientEmail || order.utilisateur?.email || "Client invité";
    const sellerNames = order.vendeurs?.map((seller) => `${seller.prenom} ${seller.nom}`.trim()).filter(Boolean).join(", ") || "—";
    return <Fragment key={order.id}>
      <div className="management-table-row admin-order-row">
        <div><strong>{order.reference || `Commande #${order.id}`}</strong><small>#{order.id} · {order.date_achat ? new Date(order.date_achat).toLocaleDateString("fr-FR") : "Date inconnue"}</small></div>
        <span>{customerName}</span>
        <span>{sellerNames}</span>
        <span>{order.produits?.map((product) => product.nom).join(", ") || "—"}</span>
        <strong>{formatCfa(Number(order.prix_total ?? 0))}</strong>
        <span className={`status-pill ${ORDER_STATUS_META[order.statut]?.tone ?? "status-gold"}`}>{orderStatusLabel(order.statut)}</span>
        <div className="table-actions"><button type="button" className="button button-quiet" onClick={() => setSelectedOrderId(selectedOrderId === order.id ? null : order.id)}>{selectedOrderId === order.id ? "Fermer" : "Détails"}</button><OrderStatusMenu current={order.statut} allowed={order.allowedTransitions} onSelect={(target) => setPendingChange({ order, target })} /></div>
      </div>
      {selectedOrderId === order.id ? <div className="admin-order-detail">
        <div className="admin-order-detail-section"><span className="public-kicker">Client</span><strong>{customerName}</strong><span>{order.clientEmail ?? order.utilisateur?.email ?? "E-mail indisponible"}</span><span>{order.clientTelephone ?? order.utilisateur?.contact ?? "Téléphone indisponible"}</span></div>
        <div className="admin-order-detail-section"><span className="public-kicker">VENDEUR(S)</span>{order.vendeurs?.length ? order.vendeurs.map((seller) => <div className="admin-order-contact" key={seller.id}><strong>{[seller.prenom, seller.nom].filter(Boolean).join(" ")}</strong><span>{seller.email}</span><span>{seller.contact || "Téléphone indisponible"}</span></div>) : <span>Vendeur indisponible</span>}</div>
        <div className="admin-order-detail-section"><span className="public-kicker">Livraison</span><span>{order.adresseLivraison || "Adresse indisponible"}</span></div>
        <div className="admin-order-detail-section admin-order-detail-products"><span className="public-kicker">Articles</span>{order.produits?.map((product, index) => <div className="admin-order-product-line" key={`${product.id}-${index}`}><span>{product.nom} × {Number(order.quantites?.[index] ?? 1)}</span><strong>{formatCfa(Number(order.prix_unitaires?.[index] ?? product.prix ?? 0) * Number(order.quantites?.[index] ?? 1))}</strong></div>)}</div>
      </div> : null}
    </Fragment>;
  })}<ListPagination {...filteredPage} /></ManagementTable>}
    <AlertDialog open={Boolean(pendingChange)} onOpenChange={(open) => { if (!open && !updatingOrder) setPendingChange(null); }}>
      <AlertDialogContent className="admin-order-complete-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>{pendingChange ? `Passer la commande à « ${ORDER_STATUS_META[pendingChange.target].label} » ?` : ""}</AlertDialogTitle>
          <AlertDialogDescription>
            {pendingChange ? <>Commande {pendingChange.order.reference || `#${pendingChange.order.id}`} · actuellement « {orderStatusLabel(pendingChange.order.statut)} ».<br /><br />{ORDER_STATUS_META[pendingChange.target].consequence}</> : null}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={updatingOrder}>Annuler</AlertDialogCancel>
          <AlertDialogAction disabled={updatingOrder} onClick={(event) => { event.preventDefault(); void applyStatusChange(); }}>{updatingOrder ? "Enregistrement…" : "Confirmer"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}

function AdminWalletView() {
  const { session } = useOrion();
  const [wallet, setWallet] = useState<AdminPlatformWallet | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!session?.token) return;
    getAdminWallet(session.token).then(setWallet).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Impossible de charger le portefeuille plateforme."));
  }, [session?.token]);
  return <div className="management-view admin-management-view"><ManagementHeading eyebrow="Finances Orion" title="Portefeuille plateforme" description="Suivez les commissions retenues sur les commandes et les remboursements enregistrés." />{error ? <p className="auth-error">{error}</p> : !wallet ? <OrionLoader label="Chargement du portefeuille…" /> : <><section className="wallet-metrics admin-wallet-metrics"><article className="stat-card"><span>Solde plateforme</span><strong>{formatCfa(wallet.solde)}</strong><small>Commissions nettes après remboursements</small></article><article className="stat-card"><span>Commissions cumulées</span><strong>{formatCfa(wallet.totalCommissions)}</strong><small>Retenues comptabilisées</small></article><article className="stat-card"><span>Commissions remboursées</span><strong>{formatCfa(wallet.totalRemboursements)}</strong><small>Reprises lors des remboursements</small></article></section>{wallet.updatedAt ? <p className="withdrawal-note">Dernière mise à jour : {new Date(wallet.updatedAt).toLocaleString("fr-FR")}</p> : null}</>}</div>;
}

function AdminReportsView() {
  const { session } = useOrion();
  const [reports, setReports] = useState<Array<{ id: number; boutiqueId: number; produitId?: number | null; motif: string; dateCreation: string; boutique?: { id: number; nom: string; active?: boolean }; produit?: { id: number; nom: string } | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    if (!session?.token) return;
    setLoading(true);
    try {
      const payload = await getStoreReports(session.token);
      setReports(payload.map((report) => ({
        id: report.id,
        boutiqueId: report.boutiqueId,
        produitId: report.produitId,
        motif: report.motif,
        dateCreation: report.dateCreation,
        boutique: report.boutique ? { id: report.boutique.id, nom: report.boutique.nom, active: report.boutique.active } : undefined,
        produit: report.produit ? { id: report.produit.id, nom: report.produit.nom } : null,
      })));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de charger les signalements.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [session?.token]);

  const toggleState = async (boutiqueId: number, active: boolean) => {
    if (!session?.token) return;
    try {
      await setStoreActivation(boutiqueId, active, session.token);
      await load();
      toast.success(active ? "La boutique a été réactivée." : "La boutique a été désactivée et n’est plus visible sur le site.");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Impossible de modifier le statut de la boutique.";
      toast.error(message);
    }
  };

  return <div className="management-view admin-management-view"><ManagementHeading eyebrow="MODÉRATION" title="Signalements de boutiques" description="Consultez les boutiques signalées et désactivez-les sans jamais les supprimer définitivement." />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {loading ? <OrionLoader label="Chargement des signalements…" /> : (
      <ManagementTable className="admin-reports-table">
        <div className="management-table-head admin-reports-head"><span>Boutique</span><span>Produit</span><span>MOTIF</span><span>Date</span><span>Statut</span><span>Action</span></div>
        {reports.length === 0 ? <div className="admin-users-empty">Aucun signalement pour le moment.</div> : reports.map((report) => (
          <div className="management-table-row admin-reports-row" key={report.id}>
            <div><strong>{report.boutique?.nom ?? `Boutique #${report.boutiqueId}`}</strong><small>#{report.boutiqueId}</small></div>
            <div>{report.produit ? <><strong>{report.produit.nom}</strong><small>Produit #{report.produit.id}</small></> : <span className="admin-report-store-only">Boutique entière</span>}</div>
            <span>{report.motif || "Aucun détail fourni"}</span>
            <span>{new Date(report.dateCreation).toLocaleDateString("fr-FR")}</span>
            <span className={`status-pill ${report.boutique?.active === false ? "status-gold" : "status-green"}`}>{report.boutique?.active === false ? "Désactivée" : "Active"}</span>
            <div className="table-actions"><button type="button" className="button button-secondary" onClick={() => void toggleState(report.boutiqueId, !(report.boutique?.active === false))}>{report.boutique?.active === false ? "Réactiver" : "Désactiver"}</button></div>
          </div>
        ))}
      </ManagementTable>
    )}
  </div>;
}

function AdminAboutTeamSection() {
  const { session } = useOrion();
  const [members, setMembers] = useState<AboutTeamMember[]>([]);
  const [editing, setEditing] = useState<AboutTeamMember | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [bio, setBio] = useState("");
  const [position, setPosition] = useState("0");
  const [photo, setPhoto] = useState<File | undefined>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const refresh = () => getAboutTeam().then(setMembers).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Impossible de charger l’équipe."));
  useEffect(() => { void refresh(); }, []);
  const reset = () => { setEditing(null); setName(""); setRole(""); setBio(""); setPosition(String(members.length)); setPhoto(undefined); };
  const selectMember = (member: AboutTeamMember) => { setEditing(member); setName(member.name); setRole(member.role); setBio(member.bio ?? ""); setPosition(String(member.position)); setPhoto(undefined); };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!session?.token) return;
    setSaving(true); setError("");
    try { await saveAboutTeamMember(session.token, { name, role, bio, position: Number(position) || 0, photo }, editing?.id); await refresh(); reset(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible d’enregistrer ce profil."); }
    finally { setSaving(false); }
  };
  const remove = async (member: AboutTeamMember) => {
    if (!session?.token || !window.confirm(`Supprimer le profil de ${member.name} ?`)) return;
    try { await deleteAboutTeamMember(session.token, member.id); await refresh(); if (editing?.id === member.id) reset(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de supprimer ce profil."); }
  };
  return <section className="panel admin-team-panel"><div className="panel-heading"><div><span className="public-kicker">Page à propos</span><h2>Membres de l’administration</h2></div><span>{members.length} profil{members.length > 1 ? "s" : ""}</span></div><p>Ces profils seront visibles publiquement dans la section « Les personnes derrière ORION ».</p>{error ? <p className="auth-error" role="alert">{error}</p> : null}<div className="admin-team-list">{members.map((member) => <article className="admin-team-row" key={member.id}>{member.photo ? <img src={getUploadUrl(member.photo)} alt="" /> : <span className="admin-team-initials">{member.name.slice(0, 1).toUpperCase()}</span>}<div><strong>{member.name}</strong><span>{member.role}</span></div><button type="button" className="button button-secondary" onClick={() => selectMember(member)}>Modifier</button><button type="button" className="button button-secondary" onClick={() => void remove(member)}>Supprimer</button></article>)}</div><form className="admin-team-form" onSubmit={submit}><h3>{editing ? `Modifier ${editing.name}` : "Ajouter un profil"}</h3><div className="form-grid"><label>Nom affiché<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} /></label><label>Fonction<input value={role} onChange={(event) => setRole(event.target.value)} placeholder="Ex. Fondateur, administration…" required maxLength={120} /></label><label className="form-full">Présentation<textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={4} maxLength={1200} placeholder="Quelques mots sur son rôle au sein d’ORION" /></label><label>Ordre d’affichage<input type="number" min="0" value={position} onChange={(event) => setPosition(event.target.value)} /></label><label>Photo de profil<input type="file" accept="image/*" onChange={(event) => setPhoto(event.target.files?.[0])} /></label></div><div className="management-form-actions"><button type="submit" className="button button-dark" disabled={saving}>{saving ? "Enregistrement…" : editing ? "Enregistrer les modifications" : "Ajouter le profil"} <Check size={15} /></button>{editing ? <button type="button" className="button button-secondary" onClick={reset}>Annuler</button> : null}</div></form></section>;
}

function AdminSettingsView() {
  const { session } = useOrion();
  const [settings, setSettings] = useState<SiteSettingsRecord | null>(null);
  const [heroFiles, setHeroFiles] = useState<File[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<AdminMerchantProduct[]>([]);
  const [merchants, setMerchants] = useState<AdminMerchant[]>([]);
  const [merchantSearch, setMerchantSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [selectedMerchantId, setSelectedMerchantId] = useState<number | null>(null);
  const [merchantProducts, setMerchantProducts] = useState<AdminMerchantProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [imagesChanged, setImagesChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!session?.token) return;
    Promise.all([
      getSiteSettings(),
      getAdminMerchants(session.token),
      getAdminCarouselProducts(session.token),
    ]).then(([siteSettings, merchantList, carouselProducts]) => {
      setSettings(siteSettings);
      setMerchants(merchantList);
      setSelectedProducts(carouselProducts);
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Impossible de charger les réglages du site."));
  }, [session?.token]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session?.token || !settings) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const nextSettings = await saveSiteSettings(session.token, heroFiles, settings.heroImages, selectedProducts.map((product) => product.id));
      setSettings(nextSettings);
      setHeroFiles([]); setImagesChanged(false);
      setMessage("Les réglages de la page d’accueil ont été enregistrés.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible d’enregistrer les réglages."); }
    finally { setSaving(false); }
  };

  // Aperçus des fichiers choisis : créés et libérés dans le même effet (sûr aussi en StrictMode).
  const [heroFileUrls, setHeroFileUrls] = useState<string[]>([]);
  useEffect(() => {
    const urls = heroFiles.map((file) => URL.createObjectURL(file));
    setHeroFileUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [heroFiles]);
  const heroPreview = [...(settings?.heroImages ?? []).map((file) => getUploadUrl(file)), ...heroFileUrls];

  const heroCount = settings?.heroImages.length ?? 0;
  const heroRemaining = Math.max(0, 3 - heroCount - heroFiles.length);
  const carouselChanged = JSON.stringify(settings?.carouselProductIds ?? []) !== JSON.stringify(selectedProducts.map((product) => product.id));
  const filteredMerchants = merchants.filter((merchant) => `${merchant.prenom} ${merchant.nom} ${merchant.email}`.toLowerCase().includes(merchantSearch.trim().toLowerCase()));
  const filteredMerchantsPage = usePagination(filteredMerchants);
  const filteredProducts = merchantProducts.filter((product) => `${product.nom} ${typeof product.categorie === "string" ? product.categorie : product.categorie ? Object.values(product.categorie)[0] ?? "" : ""}`.toLowerCase().includes(productSearch.trim().toLowerCase()));
  const filteredProductsPage = usePagination(filteredProducts);
  const selectedMerchant = merchants.find((merchant) => merchant.id === selectedMerchantId);

  const chooseMerchant = async (merchant: AdminMerchant) => {
    if (!session?.token) return;
    setSelectedMerchantId(merchant.id);
    setProductSearch(""); setMerchantProducts([]); setLoadingProducts(true);
    try { setMerchantProducts(await getAdminMerchantProducts(session.token, merchant.id)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Impossible de charger les produits de ce marchand."); }
    finally { setLoadingProducts(false); }
  };

  const toggleProduct = (product: AdminMerchantProduct) => {
    setSelectedProducts((current) => current.some((selected) => selected.id === product.id)
      ? current.filter((selected) => selected.id !== product.id)
      : current.length < 10 ? [...current, product] : current);
  };

  const removeHeroImage = (index: number) => {
    if (index < heroCount) {
      setSettings((current) => current ? { ...current, heroImages: current.heroImages.filter((_, imageIndex) => imageIndex !== index) } : current);
      setImagesChanged(true);
    } else setHeroFiles((current) => current.filter((_, fileIndex) => fileIndex !== index - heroCount));
  };

  return <div className="management-view admin-management-view">
    <ManagementHeading eyebrow="Contenu public" title="Images de la page d’accueil" description="Publiez les affiches de vos événements (Noël, promotions, foires) et choisissez jusqu’à 10 produits pour le carrousel de la page d’accueil." />
    {error ? <p className="auth-error" role="alert">{error}</p> : null}
    {message ? <p className="handover-success">{message}</p> : null}
    <form className="admin-settings-form" onSubmit={submit}>
      <section className="panel admin-image-panel">
        <div className="panel-heading"><div><span className="public-kicker">Bannière d’événements</span><h2>Affiches de l’accueil</h2></div><span>{heroCount + heroFiles.length}/3 images</span></div>
        <label className="admin-image-picker"><ImagePlus size={18} /><span>{heroRemaining ? `Ajouter des images (maximum ${heroRemaining} de plus)` : "Limite de 3 images atteinte"}</span><input type="file" accept="image/*" multiple disabled={!heroRemaining} onChange={(event) => {
          // Copier les fichiers AVANT de vider le champ : la FileList est vivante et se vide avec lui.
          const picked = Array.from(event.currentTarget.files ?? []).slice(0, heroRemaining);
          event.currentTarget.value = "";
          if (picked.length) { setHeroFiles((current) => [...current, ...picked].slice(0, 3 - heroCount)); setMessage(""); }
        }} /></label>
        {heroFiles.length ? <p className="admin-image-pending" role="status">{heroFiles.length} nouvelle{heroFiles.length > 1 ? "s" : ""} image{heroFiles.length > 1 ? "s" : ""} sélectionnée{heroFiles.length > 1 ? "s" : ""} : {heroFiles.map((file) => file.name).join(", ")}. Cliquez sur « Enregistrer les réglages » pour les publier.</p> : null}
        <div className="admin-image-grid">{heroPreview.map((src, index) => <div className="admin-image-preview-item" key={`${src}-${index}`}><img src={src} alt={`Visuel d’en-tête ${index + 1}`} /><button type="button" aria-label={`Retirer l’image d’en-tête ${index + 1}`} onClick={() => removeHeroImage(index)}><Trash2 size={15} /></button></div>)}</div>
        <p>Les affiches défilent sous la bande de produits de l’accueil. Format large conseillé : 1600 × 450 px. Retirez une affiche avec la corbeille, puis enregistrez pour appliquer le changement.</p>
      </section>

      <section className="panel admin-image-panel admin-carousel-product-panel">
        <div className="panel-heading"><div><span className="public-kicker">Carrousel produits</span><h2>Produits à mettre en avant</h2></div><span>{selectedProducts.length}/10 produits</span></div>
        <p>Recherchez un marchand, puis choisissez les produits publiés qui défileront sur l’accueil.</p>
        <label className="admin-merchant-search">Rechercher un marchand<input value={merchantSearch} onChange={(event) => setMerchantSearch(event.target.value)} placeholder="Nom, prénom ou adresse e-mail" /></label>
        <div className="admin-merchant-list">{filteredMerchantsPage.pageItems.map((merchant) => <button type="button" key={merchant.id} className={`admin-merchant-option ${selectedMerchantId === merchant.id ? "is-selected" : ""}`} onClick={() => void chooseMerchant(merchant)}><Store size={16} /><span><strong>{merchant.prenom} {merchant.nom}</strong><small>{merchant.email}</small></span><ArrowRight size={15} /></button>)}<ListPagination {...filteredMerchantsPage} />{!filteredMerchants.length ? <p>Aucun marchand trouvé.</p> : null}</div>
        {selectedMerchant ? <div className="admin-merchant-products">
          <div className="panel-heading"><h3>Produits de {selectedMerchant.prenom} {selectedMerchant.nom}</h3><span>{merchantProducts.length} produit{merchantProducts.length === 1 ? "" : "s"}</span></div>
          <label className="admin-product-search">Rechercher dans ses produits<input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Nom ou catégorie du produit" /></label>
          {loadingProducts ? <OrionLoader label="Chargement des produits…" /> : <div className="admin-product-choice-list">{filteredProductsPage.pageItems.map((product) => {
            const isSelected = selectedProducts.some((selected) => selected.id === product.id);
            const category = typeof product.categorie === "string" ? product.categorie : product.categorie ? Object.values(product.categorie)[0] ?? "Produit" : "Produit";
            return <article className="admin-product-choice" key={product.id}>{product.image ? <img src={getUploadUrl(product.image)} alt="" /> : <span className="admin-product-choice-placeholder"><Package size={18} /></span>}<div><strong>{product.nom}</strong><small>{String(category)} - {formatCfa(Number(product.prix))}</small></div><button type="button" className="button button-secondary" disabled={!isSelected && selectedProducts.length >= 10} onClick={() => toggleProduct(product)}>{isSelected ? "Retirer" : "Ajouter"}</button></article>;
          })}<ListPagination {...filteredProductsPage} />{!filteredProducts.length && !loadingProducts ? <p>Ce marchand n’a pas de produit publié.</p> : null}</div>}
        </div> : null}
        {selectedProducts.length ? <div className="admin-selected-products"><h3>Sélection du carrousel</h3><div className="admin-selected-product-list">{selectedProducts.map((product, index) => <article className="admin-product-choice" key={product.id}>{product.image ? <img src={getUploadUrl(product.image)} alt="" /> : <span className="admin-product-choice-placeholder"><Package size={18} /></span>}<div><strong>{index + 1}. {product.nom}</strong><small>{formatCfa(Number(product.prix))}</small></div><button type="button" className="button button-secondary" onClick={() => toggleProduct(product)}>Retirer</button></article>)}</div></div> : <p className="admin-carousel-empty">Aucun produit sélectionné pour le carrousel.</p>}
      </section>

      <div className="management-form-actions"><button type="submit" className="button button-dark" disabled={saving || !settings || (!imagesChanged && !heroFiles.length && !carouselChanged)}>{saving ? "Enregistrement…" : "Enregistrer les réglages"} <Check size={15} /></button></div>
    </form>
    <AdminAboutTeamSection />
  </div>;
}

export function DashboardRouteView({ pathname, role }: ManagementProps) {
  const normalized: string = pathname.replace(/\/$/, "");
  if (role === "ADMIN") {
    if (normalized === "/dashboard/overview" || normalized === "/dashboard") return <AdminDashboardView />;
    if (normalized === "/dashboard/users") return <AdminUsersView />;
    if (normalized === "/dashboard/store-categories") return <AdminStoreCategoriesView />;
    if (normalized === "/dashboard/help") return <AdminHelpView />;
    if (normalized === "/dashboard/product-categories") return <AdminProductCategoriesView />;
    if (normalized === "/dashboard/mission-types") return <AdminMissionTypesView />;
    if (normalized === "/dashboard/orders") return <AdminOrdersView />;
    if (normalized === "/dashboard/wallet") return <AdminWalletView />;
    if (normalized === "/dashboard/reports") return <AdminReportsView />;
    if (normalized === "/dashboard/settings") return <AdminSettingsView />;
    if (normalized === "/dashboard/delivery-services") return <AdminDeliveryServicesView />;
    return null;
  }
  if (role === "GESTIONNAIRE_LIVRAISON") {
    if (normalized === "/dashboard/livraisons") return <DeliveriesView />;
    if (normalized === "/dashboard/livreurs") return <CouriersView />;
    if (normalized === "/dashboard/notifications") return <DeliveryNotificationsView />;
    if (normalized === "/dashboard/statistiques") return <DeliveryStatsView />;
    if (normalized === "/dashboard/caisse") return <DeliveryWalletView />;
    return <DeliveryManagerHome />;
  }
  if (role === "LIVREUR") return <CourierWebNotice />;
  if (role !== "COMMERCANT" && normalized.startsWith("/dashboard/opportunities")) {
    if (normalized === "/dashboard/opportunities") return <EntrepreneurOpportunitiesView />;
    return <div className="management-view"><BackButton label="Opportunités" /><ManagementHeading eyebrow="OPPORTUNITÉ" title="Découvrez cette mission" description="Consultez le détail et poursuivez votre candidature depuis le site public." /><button type="button" className="button button-dark" onClick={() => window.location.assign(`/opportunities/${normalized.split("/").pop()}`)}>Voir le détail <ArrowRight size={15} /></button></div>;
  }
  if (normalized === "/dashboard/orders") return role === "COMMERCANT" ? <SellerOrdersView /> : <ClientOrdersView />;
  if (normalized === "/dashboard/wallet") return role === "COMMERCANT" ? <SellerHandoverWallet /> : <ClientOrdersView />;
  if (normalized === "/dashboard/analytics") return role === "COMMERCANT" ? null : <ClientOrdersView />;
  if (normalized === "/dashboard/marketplace" && role === "COMMERCANT") return <MerchantStorefrontView />;
  if (normalized === "/dashboard/stores") return <StoresView />;
  if (normalized === "/dashboard/stores/add") return <StoreFormView />;
  if (normalized.startsWith("/dashboard/stores/edit/")) return <StoreFormView edit />;
  if (normalized === "/dashboard/products") return <ProductsView />;
  if (normalized === "/dashboard/products/add") return <ProductFormView />;
  if (normalized.startsWith("/dashboard/products/edit/")) return <ProductFormView edit />;
  if (normalized.startsWith("/dashboard/products/")) return <ProductManagementDetail />;
  if (normalized === "/dashboard/opportunities") return <OpportunityManagementView />;
  if (normalized === "/dashboard/opportunities/create") return <OpportunityFormView />;
  if (normalized.startsWith("/dashboard/opportunities/edit/")) return <OpportunityFormView edit />;
  if (normalized.startsWith("/dashboard/opportunities/")) return <OpportunityManagementDetail id={normalized.split("/").pop() ?? ""} />;
  if (normalized === "/dashboard/subscriptions") return <SubscriptionsView />;
  if (normalized.startsWith("/dashboard/subscriptions/checkout/")) return <SubscriptionCheckoutView />;
  if (normalized === "/dashboard/subscriptions/success") return <SubscriptionSuccessView />;
  if (normalized === "/dashboard/withdrawal-methods") return <WithdrawalMethodsView />;
  if (normalized === "/dashboard/withdrawal-methods/add") return <WithdrawalFormView />;
  if (normalized.startsWith("/dashboard/withdrawal-methods/edit/")) return <WithdrawalFormView edit />;
  if (normalized === "/dashboard/profile") return <ProfileView />;
  if (normalized === "/dashboard/checkout") return <InternalCheckoutView />;
  if (normalized.startsWith("/dashboard/product/")) return <ProductManagementDetail />;
  return null;
}

export function getManagementPageCopy(pathname: string, role: UserRole = "COMMERCANT"): { eyebrow: string; title: string; description: string } | null {
  const normalized: string = pathname.replace(/\/$/, "");
  if (role === "ADMIN") {
    if (normalized === "/dashboard/overview" || normalized === "/dashboard") return { eyebrow: "ADMINISTRATION", title: "Tableau de bord", description: "Suivez les ventes, les comptes, le catalogue et l’engagement sur Orion." };
    if (normalized === "/dashboard/help") return { eyebrow: "ADMINISTRATION", title: "Centre d’aide", description: "Gérez les catégories et les questions de la page Aide." };
    if (normalized === "/dashboard/store-categories") return { eyebrow: "ADMINISTRATION", title: "Catégories de boutique", description: "Ajoutez et gérez les catégories proposées aux commerçants." };
    if (normalized === "/dashboard/product-categories") return { eyebrow: "ADMINISTRATION", title: "Catégories de produits", description: "Ajoutez et gérez les catégories proposées aux commerçants." };
    if (normalized === "/dashboard/mission-types") return { eyebrow: "ADMINISTRATION", title: "Types de mission", description: "Ajoutez et gérez les types proposés lors de la création d’une opportunité." };
    if (normalized === "/dashboard/users") return { eyebrow: "ADMINISTRATION", title: "Utilisateurs", description: "Consultez tous les comptes Orion et leurs profils." };
    if (normalized === "/dashboard/orders") return { eyebrow: "ADMINISTRATION", title: "Commandes", description: "Suivez toutes les commandes de la plateforme." };
    if (normalized === "/dashboard/wallet") return { eyebrow: "ADMINISTRATION", title: "Portefeuille plateforme", description: "Consultez les commissions et le solde global d’Orion." };
    if (normalized === "/dashboard/reports") return { eyebrow: "MODÉRATION", title: "Signalements de boutiques", description: "Passez en revue les boutiques signalées et réglez les problèmes sans supprimer les données." };
    if (normalized === "/dashboard/settings") return { eyebrow: "ADMINISTRATION", title: "Réglages du site", description: "Gérez les images affichées sur la page d’accueil." };
    if (normalized === "/dashboard/delivery-services") return { eyebrow: "LIVRAISON", title: "Services de livraison", description: "Gérez les entreprises de livraison partenaires." };
    return null;
  }
  if (role === "GESTIONNAIRE_LIVRAISON") {
    const titles: Record<string, string> = { "/dashboard/livraisons": "Livraisons", "/dashboard/livreurs": "Livreurs", "/dashboard/notifications": "Notifications", "/dashboard/statistiques": "Statistiques", "/dashboard/caisse": "Caisse" };
    return { eyebrow: "LIVRAISON", title: titles[normalized] ?? "Tableau de bord", description: "Gérez les livraisons de votre service." };
  }
  if (role === "LIVREUR") return { eyebrow: "LIVRAISON", title: "Espace livreur", description: "Vos courses sont dans l’app mobile Orion." };
  if (normalized === "/dashboard/stores") return { eyebrow: "COMMERCE", title: "Mes boutiques", description: "Gérez vos espaces de vente et choisissez la boutique active." };
  if (normalized.includes("/stores/add")) return { eyebrow: "Nouvel espace de vente", title: "Créer une boutique", description: "Présentez votre activité avec une identité claire et accueillante." };
  if (normalized.includes("/stores/edit")) return { eyebrow: "Modifier une boutique", title: "Modifier la boutique", description: "Mettez à jour les informations de votre espace de vente." };
  if (normalized === "/dashboard/products") return { eyebrow: "CATALOGUE", title: "Mes produits", description: "Ajoutez, modifiez et suivez les produits de votre boutique active." };
  if (normalized === "/dashboard/marketplace") return { eyebrow: "Votre boutique", title: "Ma vitrine publique", description: "Prévisualisez et partagez la boutique telle que vos clients la voient." };
  if (normalized.includes("/products/add")) return { eyebrow: "Nouveau produit", title: "Ajouter un produit", description: "Donnez aux clients les bonnes informations pour choisir avec confiance." };
  if (normalized.includes("/products/edit")) return { eyebrow: "Modifier le produit", title: "Modifier le produit", description: "Mettez à jour une fiche produit claire et utile." };
  if (normalized.includes("/products/")) return { eyebrow: "Détail produit", title: "Détail du produit", description: "Suivez la performance de ce produit dans votre boutique." };
  if (normalized === "/dashboard/opportunities") return role === "COMMERCANT" ? { eyebrow: "Opportunités publiées", title: "Mes opportunités", description: "Publiez des missions qui attirent les bons profils." } : { eyebrow: "Mon parcours", title: "Mes candidatures", description: "Suivez les missions auxquelles vous avez postulé et les réponses reçues." };
  if (normalized === "/dashboard/orders") return role === "COMMERCANT"
    ? { eyebrow: "Ventes de votre boutique", title: "Commandes reçues", description: "Consultez les achats de vos produits et gérez les remises aux clients." }
    : { eyebrow: "Votre parcours d'achat", title: "Mes commandes", description: "Consultez les achats liés à votre compte Orion." };
  if (normalized === "/dashboard/wallet") return { eyebrow: "Votre argent", title: role === "COMMERCANT" ? "Portefeuille" : "Mon portefeuille", description: "Suivez vos revenus, vos paiements et l’activité de votre compte." };
  if (normalized === "/dashboard/analytics") return role === "COMMERCANT" ? null : { eyebrow: "Vue d'ensemble", title: "Mes analyses", description: "Comprenez ce qui crée de la valeur dans votre activité Orion." };
  if (normalized.includes("/opportunities/create")) return { eyebrow: "Nouvelle opportunité", title: "Créer une opportunité", description: "Un brief précis attire des candidatures plus pertinentes." };
  if (normalized.includes("/opportunities/edit")) return { eyebrow: "Modifier l'opportunité", title: "Modifier l'opportunité", description: "Mettez à jour les conditions de votre mission." };
  if (normalized.includes("/opportunities/")) return { eyebrow: "CANDIDATURES", title: "Détail de l'opportunité", description: "Consultez les profils et traitez les candidatures." };
  if (normalized === "/dashboard/subscriptions") return { eyebrow: "Offre de lancement", title: "Abonnement Standard", description: "Forfait gratuit avec une boutique et jusqu’à 40 produits." };
  if (normalized.includes("/subscriptions/checkout")) return { eyebrow: "Offre de lancement", title: "Abonnement Standard", description: "Aucun paiement n’est requis pour le forfait Standard." };
  if (normalized === "/dashboard/subscriptions/success") return { eyebrow: "Offre de lancement", title: "Abonnement Standard", description: "Le forfait Standard gratuit est actif automatiquement." };
  if (normalized === "/dashboard/withdrawal-methods") return { eyebrow: "Votre argent", title: "Moyens de retrait", description: "Gérez les comptes sur lesquels Orion vous verse vos revenus." };
  if (normalized.includes("/withdrawal-methods/")) return { eyebrow: "Moyen de retrait", title: "Configurer un compte", description: "Les revenus validés seront versés sur ce compte." };
  if (normalized === "/dashboard/profile") return { eyebrow: "Votre identité Orion", title: "Profil", description: "Gardez vos informations et votre contexte à jour." };
  if (normalized === "/dashboard/checkout") return { eyebrow: "Achat interne", title: "Finaliser l'achat", description: "Achetez un produit sans quitter votre espace Orion." };
  if (normalized.startsWith("/dashboard/product/")) return { eyebrow: "Détail produit", title: "Détail du produit", description: "Consultez un produit depuis votre espace connecté." };
  return null;
}
