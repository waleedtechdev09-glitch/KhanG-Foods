"use client";

import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  Grid2X2,
  History,
  LayoutDashboard,
  LogOut,
  LockKeyhole,
  Minus,
  Package,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  Wallet,
  X,
} from "lucide-react";
import Image from "next/image";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "../lib/supabase/client";
import type { Database, Json } from "../lib/supabase/database.types";

type Category = string;
type Pricing = "piece" | "weight";
type SaleStatus = "paid" | "pending";
type BillingDatePreset = "today" | "last-month" | "last-year" | "custom" | "all-time";
type DropdownOption = { value: string; label: string };
type Product = {
  id: number;
  name: string;
  category: Category;
  price: number;
  pricing: Pricing;
  image: string;
  description: string;
};
type CartItem = {
  key: string;
  productId: number;
  name: string;
  price: number;
  quantity: number;
  pricing: Pricing | "custom";
  image: string;
  note?: string;
};
type Sale = {
  invoice: string;
  customer: string;
  date: string;
  createdAt: string;
  subtotal: number;
  discount: number;
  amount: number;
  method: string;
  cashReceived: number;
  change: number;
  items: CartItem[];
  waiterName: string;
  tableNumber: string;
  status: SaleStatus;
};
type RestaurantSettings = {
  name: string;
  address: string;
  phone: string;
  footer: string;
  logo: string;
  invoicePrefix: string;
  currency: string;
};
type ProductForm = {
  name: string;
  category: Category;
  price: string;
  pricing: Pricing;
  image: string;
};
type Modal =
  | { type: "custom" }
  | { type: "weight"; product: Product }
  | { type: "product"; product?: Product }
  | { type: "invoice"; sale: Sale }
  | { type: "receipt"; sale?: Sale }
  | {
      type: "confirm";
      title: string;
      message: string;
      confirmLabel: string;
      icon: "delete" | "clear" | "logout";
      action: () => void | Promise<void>;
    }
  | null;

type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type CategoryRow = Database["public"]["Tables"]["categories"]["Row"];
type SaleRow = Database["public"]["Tables"]["sales"]["Row"];
type SettingsRow = Database["public"]["Tables"]["restaurant_settings"]["Row"];

const RESTAURANT_LOGO_CACHE_KEY = "khan-g-foods-restaurant-logo";
const money = (value: number) =>
  `Rs. ${Math.round(value).toLocaleString("en-PK")}`;
const defaultRestaurant: RestaurantSettings = {
  name: "KHAN G FOODS",
  address: "",
  phone: "",
  footer: "Thank you for dining with us. See you again soon!",
  logo: "",
  invoicePrefix: "KGF",
  currency: "PKR",
};

const emptyProductForm: ProductForm = {
  name: "",
  category: "",
  price: "",
  pricing: "piece",
  image: "",
};

function mapCategoryRows(rows: CategoryRow[]): Category[] {
  return rows.map((row) => row.name);
}

function mapProductRow(row: ProductRow): Product {
  if (row.pricing !== "piece" && row.pricing !== "weight") {
    throw new Error(`Unsupported pricing method for ${row.name}.`);
  }
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    pricing: row.pricing,
    image: row.image_url ?? "",
    description: row.description,
  };
}

function mapCartItems(value: Json): CartItem[] {
  if (!Array.isArray(value)) {
    throw new Error("A saved sale has an invalid item list.");
  }

  return value.map((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new Error("A saved sale has an invalid item.");
    }
    const item = entry as { [key: string]: Json | undefined };
    const pricing = item.pricing;
    if (
      typeof item.key !== "string" ||
      typeof item.productId !== "number" ||
      typeof item.name !== "string" ||
      typeof item.price !== "number" ||
      typeof item.quantity !== "number" ||
      (pricing !== "piece" && pricing !== "weight" && pricing !== "custom") ||
      typeof item.image !== "string" ||
      (item.note !== undefined && typeof item.note !== "string")
    ) {
      throw new Error("A saved sale has an invalid item.");
    }

    return {
      key: item.key,
      productId: item.productId,
      name: item.name,
      price: item.price,
      quantity: item.quantity,
      pricing,
      image: item.image,
      ...(typeof item.note === "string" ? { note: item.note } : {}),
    };
  });
}

function mapSaleRow(row: SaleRow): Sale {
  if (row.status !== "paid" && row.status !== "pending") {
    throw new Error(`Unsupported payment status for invoice ${row.invoice}.`);
  }

  return {
    invoice: row.invoice,
    customer: row.customer,
    date: new Date(row.created_at).toLocaleString("en-PK", {
      dateStyle: "medium",
      timeStyle: "short",
    }),
    createdAt: row.created_at,
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    amount: Number(row.amount),
    method: row.method,
    cashReceived: Number(row.cash_received),
    change: Number(row.change),
    items: mapCartItems(row.items),
    waiterName: row.waiter_name ?? "",
    tableNumber: row.table_number ?? "",
    status: row.status,
  };
}

function mapSettingsRow(row: SettingsRow): RestaurantSettings {
  return {
    name: row.name,
    address: row.address,
    phone: row.phone,
    footer: row.footer,
    logo: row.logo_url ?? "",
    invoicePrefix: row.invoice_prefix,
    currency: row.currency,
  };
}

function serializeCartItems(items: CartItem[]): Json {
  return items.map((item) => ({
    key: item.key,
    productId: item.productId,
    name: item.name,
    price: item.price,
    quantity: item.quantity,
    pricing: item.pricing,
    image: item.image,
    ...(item.note ? { note: item.note } : {}),
  }));
}

function ProductPhoto({
  src,
  className = "",
}: {
  src: string;
  className?: string;
}) {
  return (
    <div
      className={`product-photo ${className}${src ? "" : " product-photo-placeholder"}`}
      style={src ? { backgroundImage: `url("${src}")` } : undefined}
      role="img"
      aria-label={src ? "Product image" : "No product image"}
    >
      {!src && <UtensilsCrossed size={21} aria-hidden="true" />}
    </div>
  );
}

function AuthLayout({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const [brandLogo, setBrandLogo] = useState("");

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      setBrandLogo(
        window.localStorage.getItem(RESTAURANT_LOGO_CACHE_KEY) ?? "",
      );
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  return (
    <main className="auth-screen">
      <div className="auth-layout">
        <section className="auth-card">
          <div className="auth-card-brand">
            <span className="auth-brand">
              <Image
                src={brandLogo || "/logo.jpg"}
                alt="KHAN G FOODS logo"
                width={42}
                height={42}
                unoptimized
                onError={(event) => {
                  if (!event.currentTarget.src.endsWith("/logo.jpg")) {
                    event.currentTarget.src = "/logo.jpg";
                  }
                }}
              />
            </span>
            <span className="auth-card-brand-copy"><b>KHAN G FOODS</b><small>RESTAURANT & CAFE</small></span>
          </div>
          {eyebrow && <span className="auth-card-eyebrow">{eyebrow}</span>}
          <h2>{title}</h2>
          <p className="auth-card-description">{description}</p>
          {children}
        </section>
      </div>
    </main>
  );
}

export default function PosWorkspace() {
  const [supabase] = useState(createSupabaseBrowserClient);
  const [clock, setClock] = useState<Date | null>(null);
  const [activePage, setActivePage] = useState("POS");
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const paymentMethod = "Cash";
  const [discountInput, setDiscountInput] = useState("0");
  const [waiterName, setWaiterName] = useState("");
  const [tableNumber, setTableNumber] = useState("");
  const [saleStatus, setSaleStatus] = useState<SaleStatus>("paid");
  const [billingDatePreset, setBillingDatePreset] =
    useState<BillingDatePreset>("today");
  const [billingStatusFilter, setBillingStatusFilter] =
    useState<"all" | SaleStatus>("all");
  const [billingStartDate, setBillingStartDate] = useState("");
  const [billingEndDate, setBillingEndDate] = useState("");
  const [markingSaleInvoices, setMarkingSaleInvoices] = useState<string[]>([]);
  const [modal, setModal] = useState<Modal>(null);
  const [productForm, setProductForm] = useState<ProductForm>(emptyProductForm);
  const [customProduct, setCustomProduct] = useState("");
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [customQuantity, setCustomQuantity] = useState("1");
  const [customNotes, setCustomNotes] = useState("");
  const [toast, setToast] = useState("");
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [restaurant, setRestaurant] = useState<RestaurantSettings>(defaultRestaurant);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState("");
  const [dataLoading, setDataLoading] = useState(false);
  const [dataReady, setDataReady] = useState(false);
  const [dataError, setDataError] = useState("");
  const [dataLoadAttempt, setDataLoadAttempt] = useState(0);
  const [productSaving, setProductSaving] = useState(false);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [productImageUploading, setProductImageUploading] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const previousAuthUserId = useRef<string | null>(null);
  const pendingAutoPrintInvoice = useRef<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  function printThermalReceipt() {
    const paper = document.querySelector<HTMLElement>(
      ".thermal-print-area .receipt-paper",
    );
    if (!paper) return;

    // Collect the @media print rules so the receipt can be measured as it will print.
    const printRules: string[] = [];
    const collect = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSMediaRule && rule.media.mediaText === "print") {
          for (const inner of Array.from(rule.cssRules)) {
            if (inner instanceof CSSStyleRule) printRules.push(inner.cssText);
          }
        } else if ("cssRules" in rule) {
          collect((rule as CSSGroupingRule).cssRules);
        }
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        collect(sheet.cssRules);
      } catch {
        // Cross-origin stylesheets cannot be read.
      }
    }

    const overrides = `
      html, body { width: 80mm !important; min-width: 0 !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; }
      .modal-backdrop, .thermal-print-area, .thermal-print-area .receipt-panel { width: 80mm !important; }
      .thermal-print-area .receipt-paper {
        width: 72mm !important; max-width: 72mm !important;
        margin: 0 auto !important; padding: 2mm !important; box-shadow: none !important;
      }
    `;

    const printStyles = document.createElement("style");
    printStyles.textContent = printRules.join("\n") + overrides;
    document.head.appendChild(printStyles);
    const heightMm = Math.ceil((paper.getBoundingClientRect().height * 25.4) / 96) + 4;

    // "80mm auto" is invalid CSS, so the page needs a real height.
    const pageSize = `size: 80mm ${Math.max(heightMm, 81)}mm; margin: 0;`;
    printStyles.media = "print";
    printStyles.textContent = `
      @page { ${pageSize} }
      @page thermalReceipt { ${pageSize} }
      ${overrides}
    `;

    let cleanupTimer = 0;
    const cleanup = () => {
      printStyles.remove();
      window.removeEventListener("afterprint", cleanup);
      window.clearTimeout(cleanupTimer);
    };
    window.addEventListener("afterprint", cleanup, { once: true });
    cleanupTimer = window.setTimeout(cleanup, 60_000);
    window.print();
  }

  useEffect(() => {
    const updateClock = () => setClock(new Date());
    updateClock();
    const interval = window.setInterval(updateClock, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!dataReady) return;
    if (restaurant.logo) {
      window.localStorage.setItem(RESTAURANT_LOGO_CACHE_KEY, restaurant.logo);
    } else {
      window.localStorage.removeItem(RESTAURANT_LOGO_CACHE_KEY);
    }
  }, [dataReady, restaurant.logo]);

  useEffect(() => {
    if (
      modal?.type !== "receipt" ||
      !modal.sale ||
      pendingAutoPrintInvoice.current !== modal.sale.invoice
    ) {
      return;
    }

    const invoice = modal.sale.invoice;
    let cancelled = false;
    let timeoutId: number | undefined;
    let frameId: number | undefined;
    let finishLogoWait: (() => void) | undefined;
    const logo = document.querySelector<HTMLImageElement>(
      ".thermal-print-area .receipt-logo",
    );
    const logoReady = new Promise<void>((resolve) => {
      if (!logo || logo.complete) {
        resolve();
        return;
      }

      const finish = () => {
        logo.removeEventListener("load", finish);
        logo.removeEventListener("error", finish);
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
        resolve();
      };
      finishLogoWait = finish;
      logo.addEventListener("load", finish, { once: true });
      logo.addEventListener("error", finish, { once: true });
      timeoutId = window.setTimeout(finish, 3000);
    });

    void logoReady.then(() => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (cancelled) return;

      frameId = window.requestAnimationFrame(() => {
        if (
          cancelled ||
          pendingAutoPrintInvoice.current !== invoice
        ) {
          return;
        }
        pendingAutoPrintInvoice.current = null;
        printThermalReceipt();
      });
    });

    return () => {
      cancelled = true;
      finishLogoWait?.();
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (frameId !== undefined) window.cancelAnimationFrame(frameId);
    };
  }, [modal]);

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    const updateUser = (nextUser: User | null) => {
      if (previousAuthUserId.current !== (nextUser?.id ?? null)) {
        previousAuthUserId.current = nextUser?.id ?? null;
        setDataReady(false);
        setDataLoading(false);
        setProducts([]);
        setSales([]);
        setCart([]);
        setCategories([]);
        setCategory("All");
        setQuery("");
        setRestaurant(defaultRestaurant);
      }
      setUser(nextUser);
      setAuthError("");
      setAuthLoading(false);
    };
    const handleSession = (session: Session | null) => {
      updateUser(session?.user ?? null);
    };
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      handleSession(session);
    });

    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthError(error.message);
          setAuthLoading(false);
          return;
        }
        handleSession(data.session);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAuthError(
          error instanceof Error ? error.message : "Unable to restore your session.",
        );
        setAuthLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    const client = supabase;
    const owner = user;
    if (!client || !owner) return;

    let active = true;
    async function loadWorkspace(
      client: NonNullable<typeof supabase>,
      owner: User,
    ) {
      setDataLoading(true);
      setDataReady(false);
      setDataError("");

      try {
        const [
          categoryResult,
          productResult,
          settingsResult,
          salesResult,
        ] = await Promise.all([
          client.from("categories").select("*").order("sort_order"),
          client.from("products").select("*").order("id"),
          client
            .from("restaurant_settings")
            .select("*")
            .eq("owner_id", owner.id)
            .maybeSingle(),
          client
            .from("sales")
            .select("*")
            .order("created_at", { ascending: false }),
        ]);

        if (categoryResult.error) throw categoryResult.error;
        if (productResult.error) throw productResult.error;
        if (settingsResult.error) throw settingsResult.error;
        if (salesResult.error) throw salesResult.error;

        if (!active) return;
        setCategories(mapCategoryRows(categoryResult.data));
        setProducts(productResult.data.map(mapProductRow));
        setSales(salesResult.data.map(mapSaleRow));
        setRestaurant(
          settingsResult.data
            ? mapSettingsRow(settingsResult.data)
            : defaultRestaurant,
        );
        setCart([]);
        setDataReady(true);
      } catch (error: unknown) {
        if (!active) return;
        setDataError(
          error instanceof Error
            ? error.message
            : "Unable to load your Supabase workspace.",
        );
      } finally {
        if (active) setDataLoading(false);
      }
    }

    void loadWorkspace(client, owner);
    return () => {
      active = false;
    };
  }, [dataLoadAttempt, supabase, user]);

  const filteredProducts = useMemo(
    () =>
      products.filter((product) => {
        const categoryMatches =
          query.trim() !== "" ||
          category === "All" ||
          product.category === category;
        const queryMatches = product.name
          .toLowerCase()
          .includes(query.trim().toLowerCase());
        return categoryMatches && queryMatches;
      }),
    [category, products, query],
  );

  const subtotal = cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );
  const discount = Math.min(
    subtotal,
    Math.max(0, Number.parseFloat(discountInput) || 0),
  );
  const total = Math.max(0, subtotal - discount);
  const cashReceived = total;
  const change = 0;
  const categoryTabs = ["All", ...categories];

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;

    setAuthSubmitting(true);
    setAuthError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: authEmail.trim(),
        password: authPassword,
      });
      if (error) setAuthError(error.message);
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error ? error.message : "Authentication failed.",
      );
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      showToast(`Could not sign out: ${error.message}`);
      return;
    }
    setActivePage("POS");
    setCart([]);
    showToast("Signed out");
  }

  function requestSignOut() {
    setModal({
      type: "confirm",
      title: "Sign out of KHAN G FOODS?",
      message: "You’ll need to sign in again to continue using this workspace.",
      confirmLabel: "Sign out",
      icon: "logout",
      action: signOut,
    });
  }

  async function uploadImage(
    file: File,
    folder: "products" | "restaurant",
  ): Promise<string | null> {
    if (!supabase || !user) {
      showToast("Sign in before uploading images");
      return null;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      showToast("Choose a PNG, JPG, or WebP image");
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast("Image must be 5 MB or smaller");
      return null;
    }

    try {
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.slice(6);
      const path = `${user.id}/${folder}/${crypto.randomUUID()}.${extension}`;
      const { error } = await supabase.storage
        .from("khan-g-foods-images")
        .upload(path, file, {
          cacheControl: "3600",
          contentType: file.type,
          upsert: false,
        });
      if (error) {
        showToast(`Image upload failed: ${error.message}`);
        return null;
      }
      return supabase.storage
        .from("khan-g-foods-images")
        .getPublicUrl(path).data.publicUrl;
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Image upload failed.",
      );
      return null;
    }
  }

  async function handleProductImageUpload(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setProductImageUploading(true);
    const image = await uploadImage(file, "products");
    if (image) {
      setProductForm((current) => ({ ...current, image }));
      showToast("Product image uploaded");
    }
    setProductImageUploading(false);
  }

  async function handleLogoUpload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setLogoUploading(true);
    try {
      const logo = await uploadImage(file, "restaurant");
      if (!logo || !supabase || !user) return;

      const { error } = await supabase
        .from("restaurant_settings")
        .upsert(
          {
            owner_id: user.id,
            logo_url: logo,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "owner_id" },
        );
      if (error) {
        showToast(`Logo uploaded but could not be saved: ${error.message}`);
        return;
      }

      setRestaurant((current) => ({ ...current, logo }));
      setSaved(true);
      showToast("Restaurant logo uploaded and saved");
      window.setTimeout(() => setSaved(false), 3500);
    } catch (error: unknown) {
      showToast(
        error instanceof Error
          ? `Could not save restaurant logo: ${error.message}`
          : "Could not save restaurant logo.",
      );
    } finally {
      setLogoUploading(false);
    }
  }

  function addProduct(product: Product, quantity = 1) {
    const key = `${product.id}-${quantity}-${product.pricing}`;
    setCart((current) => {
      const existing = current.find((item) => item.key === key);
      if (existing) {
        return current.map((item) =>
          item.key === key
            ? {
                ...item,
                quantity:
                  item.pricing === "weight"
                    ? Math.round((item.quantity + quantity) * 100) / 100
                    : item.quantity + quantity,
              }
            : item,
        );
      }
      return [
        ...current,
        {
          key,
          productId: product.id,
          name: product.name,
          price: product.price,
          quantity,
          pricing: product.pricing,
          image: product.image,
        },
      ];
    });
  }

  function changeQuantity(key: string, delta: number) {
    setCart((current) =>
      current
        .map((item) => ({
          ...item,
          quantity:
            item.pricing === "weight"
              ? Math.round((item.quantity + delta) * 100) / 100
              : item.quantity + delta,
        }))
        .filter((item) => item.key !== key || item.quantity > 0),
    );
  }

  function removeCartItem(key: string) {
    setCart((current) => current.filter((item) => item.key !== key));
  }

  function requestRemoveCartItem(item: CartItem) {
    setModal({
      type: "confirm",
      title: "Remove this item?",
      message: `${item.name} will be removed from the current order.`,
      confirmLabel: "Remove item",
      icon: "delete",
      action: () => removeCartItem(item.key),
    });
  }

  function requestClearOrder() {
    if (cart.length === 0) return;
    setModal({
      type: "confirm",
      title: "Clear this order?",
      message: `Remove all ${cart.length} item${cart.length === 1 ? "" : "s"} from the current order?`,
      confirmLabel: "Clear order",
      icon: "clear",
      action: () => {
        setCart([]);
        setDiscountInput("0");
        showToast("Order cleared");
      },
    });
  }

  function addCustomItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number.parseFloat(customPrice);
    const quantity = Number.parseFloat(customQuantity);
    if (!customName.trim() || !Number.isFinite(price) || price <= 0) {
      showToast("Enter a product name and a valid selling price");
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      showToast("Quantity must be greater than zero");
      return;
    }
    setCart((current) => [
      ...current,
      {
        key: `custom-${Date.now()}`,
        productId: 0,
        name: customName.trim(),
        price,
        quantity,
        pricing: "custom",
        image:
          products.find((product) => product.id === Number(customProduct))
            ?.image ?? "",
        note: customNotes.trim() || undefined,
      },
    ]);
    setModal(null);
    setCustomName("");
    setCustomPrice("");
    setCustomQuantity("1");
    setCustomNotes("");
    setCustomProduct("");
  }

  function openProductForm(product?: Product) {
    setProductForm(
      product
        ? {
            name: product.name,
            category: product.category,
            price: String(product.price),
            pricing: product.pricing,
            image: product.image,
          }
        : { ...emptyProductForm, category: categories[0] ?? "" },
    );
    setModal({ type: "product", product });
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const price = Number.parseFloat(productForm.price);
    const categoryName = productForm.category.trim();
    if (
      !productForm.name.trim() ||
      !categoryName ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      showToast("Enter a product name, category, and valid price");
      return;
    }
    if (modal?.type !== "product" || !supabase || !user) return;
    if (productImageUploading) {
      showToast("Wait for the product image upload to finish");
      return;
    }

    setProductSaving(true);
    const productData = {
      owner_id: user.id,
      name: productForm.name.trim(),
      category: categoryName,
      price,
      pricing: productForm.pricing,
      image_url: productForm.image || null,
      description: modal.product?.description ?? "",
    };

    try {
      if (!categories.includes(categoryName)) {
        const { data: categoryRow, error: categoryError } = await supabase
          .from("categories")
          .upsert(
            {
              owner_id: user.id,
              name: categoryName,
              sort_order: categories.length,
            },
            { onConflict: "owner_id,name" },
          )
          .select("*")
          .single();
        if (categoryError) {
          showToast(`Could not save product category: ${categoryError.message}`);
          return;
        }
        setCategories((current) =>
          current.includes(categoryRow.name)
            ? current
            : [...current, categoryRow.name],
        );
      }

      if (modal.product) {
        const { data, error } = await supabase
          .from("products")
          .update(productData)
          .eq("owner_id", user.id)
          .eq("id", modal.product.id)
          .select("*")
          .single();
        if (error) {
          showToast(`Could not update product: ${error.message}`);
          return;
        }
        const updatedProduct = mapProductRow(data);
        setProducts((current) =>
          current.map((product) =>
            product.id === updatedProduct.id ? updatedProduct : product,
          ),
        );
        showToast("Product details updated");
      } else {
        const { data, error } = await supabase
          .from("products")
          .insert(productData)
          .select("*")
          .single();
        if (error) {
          showToast(`Could not add product: ${error.message}`);
          return;
        }
        setProducts((current) => [...current, mapProductRow(data)]);
        showToast("New product added");
      }
      setModal(null);
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Could not save product.",
      );
    } finally {
      setProductSaving(false);
    }
  }

  async function deleteProduct(product: Product) {
    if (!supabase || !user) return;

    const { error } = await supabase
      .from("products")
      .delete()
      .eq("owner_id", user.id)
      .eq("id", product.id);
    if (error) {
      showToast(`Could not remove product: ${error.message}`);
      return;
    }
    setProducts((current) =>
      current.filter((entry) => entry.id !== product.id),
    );
    setCart((current) =>
      current.filter((entry) => entry.productId !== product.id),
    );
    showToast(`${product.name} removed`);
  }

  function requestDeleteProduct(product: Product) {
    setModal({
      type: "confirm",
      title: "Delete this product?",
      message: `${product.name} will be permanently removed from your menu.`,
      confirmLabel: "Delete product",
      icon: "delete",
      action: () => deleteProduct(product),
    });
  }

  async function saveSettings() {
    if (!supabase || !user) return;
    if (logoUploading) {
      showToast("Wait for the logo upload to finish");
      return;
    }

    setSettingsSaving(true);
    const { error } = await supabase.from("restaurant_settings").upsert(
      {
        owner_id: user.id,
        name: restaurant.name.trim(),
        address: restaurant.address.trim(),
        phone: restaurant.phone.trim(),
        footer: restaurant.footer.trim(),
        logo_url: restaurant.logo || null,
        invoice_prefix: restaurant.invoicePrefix.trim() || "KGF",
        currency: restaurant.currency,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "owner_id" },
    );
    setSettingsSaving(false);
    if (error) {
      showToast(`Could not save settings: ${error.message}`);
      return;
    }

    setRestaurant((current) => ({
      ...current,
      name: current.name.trim(),
      address: current.address.trim(),
      phone: current.phone.trim(),
      footer: current.footer.trim(),
      invoicePrefix: current.invoicePrefix.trim() || "KGF",
    }));
    setSaved(true);
    showToast("Restaurant settings saved to Supabase");
    window.setTimeout(() => setSaved(false), 3500);
  }

  function printReceipt() {
    pendingAutoPrintInvoice.current = null;
    printThermalReceipt();
  }

  async function completePayment() {
    if (cart.length === 0) {
      showToast("Add an item before completing the order");
      return;
    }
    if (!supabase || !user) return;

    setPaymentSaving(true);
    try {
      const { data, error } = await supabase
        .from("sales")
        .insert({
          owner_id: user.id,
          customer: "Walk-in customer",
          subtotal,
          discount,
          amount: total,
          method: paymentMethod,
          cash_received: saleStatus === "paid" ? cashReceived : 0,
          change: saleStatus === "paid" ? change : 0,
          items: serializeCartItems(cart),
          waiter_name: waiterName.trim() || null,
          table_number: tableNumber.trim() || null,
          status: saleStatus,
        })
        .select("*")
        .single();
      if (error) {
        showToast(`Payment could not be saved: ${error.message}`);
        return;
      }

      const sale = mapSaleRow(data);
      setSales((current) => [sale, ...current]);
      setCart([]);
      setDiscountInput("0");
      setWaiterName("");
      setTableNumber("");
      setSaleStatus("paid");
      pendingAutoPrintInvoice.current = sale.invoice;
      setModal({ type: "receipt", sale });
      showToast(
        sale.status === "paid"
          ? `${sale.invoice} marked paid`
          : `${sale.invoice} saved as pending`,
      );
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : "Payment could not be saved.",
      );
    } finally {
      setPaymentSaving(false);
    }
  }

  function previewSaleReceipt(sale: Sale) {
    setModal({ type: "receipt", sale });
  }

  async function markSalePaid(sale: Sale) {
    if (!supabase || !user || sale.status === "paid") return;
    if (markingSaleInvoices.includes(sale.invoice)) return;

    setMarkingSaleInvoices((current) => [...current, sale.invoice]);
    try {
      const { data, error } = await supabase
        .from("sales")
        .update({ status: "paid" })
        .eq("owner_id", user.id)
        .eq("invoice", sale.invoice)
        .eq("status", "pending")
        .select("*")
        .maybeSingle();

      if (error) {
        showToast(`Could not mark ${sale.invoice} paid: ${error.message}`);
        return;
      }
      if (!data) {
        showToast(`${sale.invoice} is already paid or is no longer available`);
        return;
      }

      const updatedSale = mapSaleRow(data);
      setSales((current) =>
        current.map((entry) =>
          entry.invoice === updatedSale.invoice ? updatedSale : entry,
        ),
      );
      showToast(`${sale.invoice} marked paid and locked`);
    } catch (error: unknown) {
      showToast(
        error instanceof Error
          ? `Could not mark ${sale.invoice} paid: ${error.message}`
          : `Could not mark ${sale.invoice} paid.`,
      );
    } finally {
      setMarkingSaleInvoices((current) =>
        current.filter((invoice) => invoice !== sale.invoice),
      );
    }
  }

  const navItems = [
    { name: "POS", icon: ShoppingCart },
    { name: "Dashboard", icon: LayoutDashboard },
    { name: "Products", icon: Package },
    { name: "Billings", icon: History },
    { name: "Settings", icon: Settings },
  ];

  const today = clock ?? new Date(0);
  const isToday = (value: string) => {
    const date = new Date(value);
    return (
      date.getFullYear() === today.getFullYear() &&
      date.getMonth() === today.getMonth() &&
      date.getDate() === today.getDate()
    );
  };
  const todaySales = sales.filter((sale) => isToday(sale.createdAt));
  const todayRevenue = todaySales.reduce((sum, sale) => sum + sale.amount, 0);
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.amount, 0);
  const billingDateSales = sales.filter((sale) => {
    const saleDate = new Date(sale.createdAt);
    if (Number.isNaN(saleDate.getTime())) return false;
    if (billingDatePreset === "all-time") return true;

    let start: Date;
    let end: Date;
    if (billingDatePreset === "today") {
      start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    } else if (billingDatePreset === "last-month") {
      start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      end = new Date(today.getFullYear(), today.getMonth(), 1);
    } else if (billingDatePreset === "last-year") {
      start = new Date(today.getFullYear() - 1, 0, 1);
      end = new Date(today.getFullYear(), 0, 1);
    } else {
      if (!billingStartDate || !billingEndDate) return false;
      start = new Date(`${billingStartDate}T00:00:00`);
      end = new Date(`${billingEndDate}T00:00:00`);
      if (
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        end < start
      ) {
        return false;
      }
      end.setDate(end.getDate() + 1);
    }

    return saleDate >= start && saleDate < end;
  });
  const filteredBillingSales = billingDateSales.filter(
    (sale) => billingStatusFilter === "all" || sale.status === billingStatusFilter,
  );
  const paidBillingSales = billingDateSales.filter(
    (sale) => sale.status === "paid",
  );
  const billingRevenue = paidBillingSales.reduce(
    (sum, sale) => sum + sale.amount,
    0,
  );
  const pendingRevenue = billingDateSales
    .filter((sale) => sale.status === "pending")
    .reduce((sum, sale) => sum + sale.amount, 0);
  const weekStart = new Date(today);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - 6);
  const weeklySales = sales.filter(
    (sale) => new Date(sale.createdAt).getTime() >= weekStart.getTime(),
  );
  const weeklyRevenue = weeklySales.reduce((sum, sale) => sum + sale.amount, 0);
  const weeklyDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    const daySales = weeklySales.filter((sale) => {
      const saleDate = new Date(sale.createdAt);
      return (
        saleDate.getFullYear() === date.getFullYear() &&
        saleDate.getMonth() === date.getMonth() &&
        saleDate.getDate() === date.getDate()
      );
    });
    return {
      label: date.toLocaleDateString("en-PK", { weekday: "short" }),
      revenue: daySales.reduce((sum, sale) => sum + sale.amount, 0),
    };
  });
  const chartMax = Math.max(1000, ...weeklyDays.map((day) => day.revenue));
  const chartLinePath = weeklyDays
    .map(
      (day, index) =>
        `${index === 0 ? "M" : "L"} ${index * 120} ${190 - (day.revenue / chartMax) * 150}`,
    )
    .join(" ");
  const chartAreaPath = `${chartLinePath} L720 210 L0 210 Z`;
  const bestSellers = products
    .map((product) => ({
      product,
      sold: weeklySales
        .flatMap((sale) => sale.items)
        .filter((item) => item.productId === product.id)
        .reduce((sum, item) => sum + item.quantity, 0),
    }))
    .sort((left, right) => right.sold - left.sold)
    .slice(0, 4);
  const receiptSale = modal?.type === "receipt" ? modal.sale : undefined;
  const receiptItems = receiptSale?.items ?? cart;
  const receiptSubtotal = receiptSale?.subtotal ?? subtotal;
  const receiptDiscount = receiptSale?.discount ?? discount;
  const receiptTotal = receiptSale?.amount ?? total;
  const receiptMethod = receiptSale?.method ?? paymentMethod;
  const receiptCash = receiptSale?.cashReceived ?? cashReceived;
  const receiptChange = receiptSale?.change ?? change;
  const receiptStatus = receiptSale?.status ?? saleStatus;
  const receiptWaiter = receiptSale?.waiterName ?? waiterName;
  const receiptTableNumber = receiptSale?.tableNumber ?? tableNumber;
  const receiptInvoice =
    receiptSale?.invoice ?? `${restaurant.invoicePrefix}-DRAFT`;
  const waiterNames = useMemo(
    () =>
      Array.from(
        new Set(
          sales
            .map((sale) => sale.waiterName.trim())
            .filter((name) => name.length > 0),
        ),
      ),
    [sales],
  );

  if (!supabase) {
    return (
      <AuthLayout
        eyebrow="SETUP REQUIRED"
        title="Connect Supabase"
        description="Add the public project credentials to enable your secure restaurant workspace."
      >
        <div className="auth-help">
          <p>
            Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to the project’s
            .env file, then restart Next.js.
          </p>
        </div>
      </AuthLayout>
    );
  }

  if (authLoading) {
    return (
      <AuthLayout
        eyebrow="SECURE WORKSPACE"
        title="Welcome back"
        description="Restoring your restaurant workspace."
      >
        <div className="auth-loading"><span className="loading-spinner" /> Restoring your session…</div>
      </AuthLayout>
    );
  }

  if (!user) {
    return (
      <AuthLayout
        eyebrow=""
        title="Welcome back"
        description="Sign in to pick up right where your service left off."
      >
          <form className="auth-form" onSubmit={submitAuth}>
            <label className="form-field">
              <span>Email address</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={authEmail}
                onChange={(event) => setAuthEmail(event.target.value)}
              />
            </label>
            <label className="form-field">
              <span>Password</span>
              <input
                type="password"
                autoComplete="current-password"
                minLength={8}
                required
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
              />
            </label>
            {authError && <p className="auth-message error">{authError}</p>}
            <button type="submit" className="button button-primary auth-submit" disabled={authSubmitting}>
              {authSubmitting ? "Please wait…" : "Sign in"}
              {!authSubmitting && <ArrowRight size={15} />}
            </button>
          </form>
      </AuthLayout>
    );
  }

  if (dataLoading) {
    return (
      <AuthLayout
        eyebrow="YOUR WORKSPACE"
        title="Getting things ready"
        description="Loading your menu and service data."
      >
        <div className="auth-loading"><span className="loading-spinner" /> Loading your Supabase workspace…</div>
      </AuthLayout>
    );
  }

  if (!dataReady || dataError) {
    return (
      <AuthLayout
        eyebrow="WORKSPACE CONNECTION"
        title="Could not load your data"
        description="We couldn’t open your restaurant workspace just yet."
      >
          <p className="auth-message error">{dataError || "Your workspace is not ready yet."}</p>
          <p className="auth-help">
            Confirm the SQL migration has been run in Supabase and that Row Level Security is enabled.
          </p>
          <button type="button" className="button button-primary auth-submit" onClick={() => setDataLoadAttempt((attempt) => attempt + 1)}>
            Retry connection
          </button>
          <button type="button" className="auth-mode-toggle" onClick={signOut}>Sign out</button>
      </AuthLayout>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar no-print">
        <button
          type="button"
          className="brand-lockup"
          onClick={() => setActivePage("POS")}
          aria-label="Khan G Foods home"
        >
          <span className="brand-mark">
            <Image
              key={restaurant.logo || "/logo.jpg"}
              src={restaurant.logo || "/logo.jpg"}
              alt={`${restaurant.name} logo`}
              width={37}
              height={37}
              unoptimized
              loading="eager"
              onError={(event) => {
                if (!event.currentTarget.src.endsWith("/logo.jpg")) {
                  event.currentTarget.src = "/logo.jpg";
                }
              }}
            />
          </span>
          <span className="brand-copy">
            <strong>{restaurant.name}</strong>
            <small>RESTAURANT & CAFE</small>
          </span>
        </button>

        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(({ name, icon: Icon }) => (
            <button
              type="button"
              key={name}
              className={`nav-link ${activePage === name ? "active" : ""}`}
              onClick={() => setActivePage(name)}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{name}</span>
              {name === "POS" && <span className="nav-live-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-account">
          <div className="sidebar-user">
            <span className="sidebar-user-avatar">
              {user.email?.slice(0, 2).toUpperCase() ?? "KG"}
            </span>
            <span className="sidebar-user-copy">
              <b>Signed in</b>
              <small>{user.email}</small>
            </span>
          </div>
          <button
            type="button"
            className="sidebar-logout"
            onClick={requestSignOut}
            aria-label="Sign out"
          >
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="main-area">
        {activePage !== "POS" && (
          <header className="topbar no-print">
            <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><b>{activePage}</b></div>
            <div className="topbar-actions">
              <div className="today-label"><Clock3 size={15} /> <span>{clock?.toLocaleDateString("en-PK", { weekday: "short", day: "numeric", month: "short" }) ?? "Today"}</span></div>
              <span className="topbar-divider" />
              <button type="button" className="icon-button notification-button" aria-label="Notifications" onClick={() => setNoticeOpen((open) => !open)}>
                <Bell size={18} />
                <span className="notification-dot" />
              </button>
              <div className="topbar-avatar">{user.email?.slice(0, 2).toUpperCase() ?? "KG"}</div>
              {noticeOpen && (
                <div className="notification-popover">
                  <b>You’re all caught up</b>
                  <span>New order and stock alerts will show here.</span>
                  <button type="button" onClick={() => setNoticeOpen(false)}>Got it</button>
                </div>
              )}
            </div>
          </header>
        )}

        {activePage === "POS" && (
          <>
            <div className="pos-grid no-print">
              <section className="panel product-panel">
                <div className="panel-heading product-panel-heading">
                  <div><div className="section-kicker">MENU</div><h2>Find a favourite</h2></div>
                  <div className="product-panel-tools">
                    <button type="button" className="button button-outline quick-sale-inline" aria-label="Quick custom sale" onClick={() => setModal({ type: "custom" })}><Sparkles size={14} /> Quick sale</button>
                    <button type="button" className="small-icon-button" aria-label="Filter menu" onClick={() => { setCategory("All"); setQuery(""); showToast("Menu filters cleared"); }}><SlidersHorizontal size={17} /></button>
                  </div>
                </div>
                <label className="search-field">
                  <Search size={17} />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search menu..." />
                  {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={14} /></button>}
                  {!query && <kbd>⌘ K</kbd>}
                </label>
                <div className="category-row" role="tablist" aria-label="Product categories">
                  {categoryTabs.map((item) => (
                    <button type="button" role="tab" aria-selected={category === item} key={item} className={`category-tab ${category === item ? "selected" : ""}`} onClick={() => setCategory(item)}>{item}</button>
                  ))}
                </div>
                <div className="products-meta"><span>{filteredProducts.length} items</span></div>
                <div className="product-grid">
                  {filteredProducts.map((product) => (
                    <button type="button" className="menu-card" key={product.id} onClick={() => product.pricing === "weight" ? setModal({ type: "weight", product }) : addProduct(product)} aria-label={`Add ${product.name}, ${money(product.price)}`}>
                      <div className="menu-image-wrap">
                        <ProductPhoto src={product.image} className="menu-image" />
                        {product.pricing === "weight" && <span className="weight-tag">BY WEIGHT</span>}
                        <span className="add-product-icon"><Plus size={16} /></span>
                      </div>
                      <span className="menu-card-copy">
                        <b>{product.name}</b>
                        <span>{product.pricing === "weight" ? `${money(product.price)} / kg` : money(product.price)}</span>
                      </span>
                    </button>
                  ))}
                  {filteredProducts.length === 0 && (
                    <div className="empty-search">
                      <Package size={21} />
                      <b>{products.length === 0 ? "Your menu is empty" : "No menu items found"}</b>
                      <span>
                        {products.length === 0
                          ? "Add your products to Supabase to start taking orders."
                          : "Try another search or category."}
                      </span>
                      {products.length === 0 && (
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => openProductForm()}
                        >
                          Add your first product <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <button type="button" className="text-button browse-button" onClick={() => setActivePage("Products")}>Manage menu <ArrowRight size={15} /></button>
              </section>

              <section className="panel order-panel">
                <div className="panel-heading order-heading">
                  <div><div className="section-kicker">CURRENT ORDER</div><h2>Order</h2></div>
                  <div className="order-tools">
                    <button type="button" className="small-icon-button" aria-label="Preview receipt" onClick={() => setModal({ type: "receipt" })}><ReceiptText size={16} /></button>
                    <button type="button" className="small-icon-button" aria-label="Clear current order" disabled={cart.length === 0} onClick={requestClearOrder}><Trash2 size={16} /></button>
                  </div>
                </div>
                <div className="cart-label-row"><span>ITEM</span><span>QTY</span><span>PRICE</span></div>
                <div className="cart-items">
                  {cart.map((item) => (
                    <article className="cart-item" key={item.key}>
                      <ProductPhoto src={item.image} className="cart-item-image" />
                      <div className="cart-item-main">
                        <b>{item.name}</b>
                        <span>{money(item.price)}{item.pricing === "weight" ? " / kg" : item.pricing === "piece" ? " / item" : " each"}</span>
                        {item.note && <small className="cart-note">{item.note}</small>}
                      </div>
                      <div className="quantity-control">
                        <button type="button" aria-label={`Decrease ${item.name}`} onClick={() => changeQuantity(item.key, item.pricing === "weight" ? -0.25 : -1)}><Minus size={12} /></button>
                        <span>{item.pricing === "weight" ? `${item.quantity.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}kg` : item.quantity}</span>
                        <button type="button" aria-label={`Increase ${item.name}`} onClick={() => changeQuantity(item.key, item.pricing === "weight" ? 0.25 : 1)}><Plus size={12} /></button>
                      </div>
                      <div className="cart-item-total">
                        <b>{money(item.price * item.quantity)}</b>
                        <button type="button" aria-label={`Remove ${item.name}`} onClick={() => requestRemoveCartItem(item)}><X size={13} /></button>
                      </div>
                    </article>
                  ))}
                  {cart.length === 0 && (
                    <div className="empty-cart"><span><ShoppingCart size={23} /></span><b>Your order is waiting</b><small>Add something delicious from the menu.</small></div>
                  )}
                  {cart.length > 0 && <button type="button" className="add-another" onClick={() => document.querySelector<HTMLInputElement>(".search-field input")?.focus()}><Plus size={14} /> Add another item</button>}
                </div>
                <div className="order-entry-details">
                  <div className="waiter-field">
                    <span>Waiter <small>Optional</small></span>
                    <WaiterNameDropdown
                      value={waiterName}
                      options={waiterNames}
                      onChange={setWaiterName}
                      disabled={paymentSaving}
                    />
                  </div>
                  <label><span>Table <small>Optional</small></span><input value={tableNumber} onChange={(event) => setTableNumber(event.target.value)} placeholder="Table number" disabled={paymentSaving} /></label>
                </div>
                <div className="order-payment-status">
                  <span>Bill status</span>
                  <StyledDropdown
                    ariaLabel="Bill status"
                    disabled={paymentSaving}
                    id="sale-status"
                    onChange={(value) => setSaleStatus(value as SaleStatus)}
                    options={[
                      { value: "paid", label: "Paid" },
                      { value: "pending", label: "Pending" },
                    ]}
                    value={saleStatus}
                  />
                </div>
                <div className="order-totals">
                  <div><span>Subtotal <small>{cart.reduce((count, item) => count + item.quantity, 0).toFixed(2).replace(/\.00$/, "")} items</small></span><b>{money(subtotal)}</b></div>
                  <label><span>Discount</span><span className="discount-entry">− <input aria-label="Discount in rupees" type="number" min="0" max={subtotal} value={discountInput} onChange={(event) => setDiscountInput(event.target.value)} /><small>PKR</small></span></label>
                  <div className="grand-total-row"><span>Total due</span><b>{money(total)}</b></div>
                </div>
                <button type="button" className="button button-primary charge-button" onClick={completePayment} disabled={paymentSaving}><span>{paymentSaving ? "Saving bill…" : saleStatus === "pending" ? "Save pending bill" : "Charge customer"}</span><b>{money(total)}</b><ArrowRight size={16} /></button>
              </section>

            </div>
          </>
        )}

        {activePage === "Dashboard" && (
          <div className="content-page no-print">
            <div className="page-heading">
              <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR BUSINESS AT A GLANCE</div><h1>Dashboard</h1><p>A little snapshot of what’s cooking today.</p></div>
              <button type="button" className="button button-outline" onClick={() => showToast("Your sales summary is ready to download")}><Download size={16} /> Export report</button>
            </div>
            <div className="stats-grid">
              <StatCard label="Today’s sales" value={money(todayRevenue)} delta={`${todaySales.length} paid orders`} icon={Wallet} color="green" />
              <StatCard label="Total orders" value={String(sales.length)} delta="Saved orders" icon={ShoppingBag} color="blue" />
              <StatCard label="Total revenue" value={money(totalRevenue)} delta="All-time sales" icon={BarChart3} color="violet" />
              <StatCard label="Active products" value={String(products.length)} delta="Saved menu items" icon={Package} color="orange" />
            </div>
            <div className="dashboard-grid">
              <section className="panel analytics-panel">
                <div className="panel-heading"><div><div className="section-kicker">PERFORMANCE</div><h2>Sales overview</h2></div><button type="button" className="select-pill" onClick={() => showToast("Showing sales from the last 7 days")}>This week <ChevronDown size={14} /></button></div>
                <div className="chart-legend"><span><i /> Last 7 days <b>{money(weeklyRevenue)}</b></span><small>{weeklySales.length} orders</small></div>
                <div className="chart-area">
                  <div className="chart-y-labels"><span>{money(chartMax)}</span><span>{money(chartMax * 0.66)}</span><span>{money(chartMax * 0.33)}</span><span>Rs. 0</span></div>
                  <div className="chart-canvas">
                    <div className="chart-grid-lines"><i /><i /><i /><i /></div>
                    <svg viewBox="0 0 720 210" preserveAspectRatio="none" aria-label="Sales for the last seven days">
                      <defs><linearGradient id="salesFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#e8752d" stopOpacity=".18" /><stop offset="100%" stopColor="#e8752d" stopOpacity="0" /></linearGradient></defs>
                      <path d={chartAreaPath} fill="url(#salesFill)" />
                      <path d={chartLinePath} fill="none" stroke="#e8752d" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                      {weeklyDays.map((day, index) => (
                        <circle key={day.label} cx={index * 120} cy={190 - (day.revenue / chartMax) * 150} r="4" fill="#211b17" stroke="#e8752d" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                      ))}
                    </svg>
                    <div className="chart-x-labels">{weeklyDays.map((day) => <span key={day.label}>{day.label}</span>)}</div>
                  </div>
                </div>
              </section>
              <section className="panel best-sellers-panel">
                <div className="panel-heading"><div><div className="section-kicker">CUSTOMER FAVOURITES</div><h2>Best sellers</h2></div><button type="button" className="small-icon-button" onClick={() => setActivePage("Products")} aria-label="See products"><ArrowRight size={16} /></button></div>
                {bestSellers.map(({ product, sold }, index) => (
                  <div className="best-seller" key={product.id}><span className="rank-number">0{index + 1}</span><ProductPhoto src={product.image} className="best-seller-image" /><span className="best-seller-copy"><b>{product.name}</b><small>{sold} sold this week</small></span><b>{money(product.price)}</b></div>
                ))}
              </section>
            </div>
            <section className="panel recent-transactions">
              <div className="panel-heading"><div><div className="section-kicker">THE LATEST</div><h2>Recent transactions</h2></div><button type="button" className="text-button" onClick={() => setActivePage("Billings")}>View all <ArrowRight size={15} /></button></div>
              <TransactionTable sales={sales.slice(0, 4)} onView={(sale) => setModal({ type: "invoice", sale })} onPrint={previewSaleReceipt} />
            </section>
          </div>
        )}

        {activePage === "Products" && (
          <div className="content-page no-print">
            <div className="page-heading">
              <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR KITCHEN, YOUR MENU</div><h1>Products</h1><p>Keep your menu fresh and up to date.</p></div>
              <button type="button" className="button button-primary" onClick={() => openProductForm()}><Plus size={16} /> Add product</button>
            </div>
            <div className="product-toolbar">
              <label className="search-field"><Search size={17} /><input placeholder="Search products..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
              <div className="toolbar-categories"><Grid2X2 size={15} /><StyledDropdown ariaLabel="Filter products by category" className="category-dropdown" id="product-filter-category" onChange={setCategory} options={categoryTabs.map((item) => ({ value: item, label: item }))} value={category} /></div>
              <span className="product-count">{filteredProducts.length} products</span>
            </div>
            <section className="panel product-management">
              <div className="management-head"><span>PRODUCT</span><span>CATEGORY</span><span>PRICING METHOD</span><span>PRICE</span><span>ACTIONS</span></div>
              {filteredProducts.map((product) => (
                <div className="management-row" key={product.id}>
                  <div className="management-product"><ProductPhoto src={product.image} className="management-image" /><span><b>{product.name}</b><small>{product.description}</small></span></div>
                  <span><i className="category-dot" />{product.category}</span>
                  <span><span className="pricing-badge">{product.pricing === "weight" ? "By weight" : "Per piece"}</span></span>
                  <b>{money(product.price)}{product.pricing === "weight" && <small className="price-unit"> / kg</small>}</b>
                  <span className="management-actions"><button type="button" aria-label={`Edit ${product.name}`} onClick={() => openProductForm(product)}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${product.name}`} onClick={() => requestDeleteProduct(product)}><Trash2 size={15} /></button></span>
                </div>
              ))}
              {filteredProducts.length === 0 && <div className="table-empty">{products.length === 0 ? "No products yet. Add your first real menu item to get started." : "No products match your search."}</div>}
              <div className="table-pagination"><span>Showing <b>{filteredProducts.length}</b> menu items</span><div><button type="button" disabled><ChevronLeft size={15} /></button><button type="button" className="current-page">1</button><button type="button" disabled><ChevronRight size={15} /></button></div></div>
            </section>
            <div className="pricing-tip"><span><Sparkles size={17} /></span><div><b>Flexible pricing, made easy</b><p>Set an item by piece, sell by weight, or use Quick custom sale for one-off prices without changing your menu.</p></div><button type="button" className="button button-outline" onClick={() => setActivePage("POS")}>Open POS <ArrowRight size={15} /></button></div>
          </div>
        )}

        {activePage === "Billings" && (
          <div className="content-page no-print">
            <div className="page-heading billing-page-heading">
              <div><h1>Billings</h1><p>Review every bill, track pending balances, and mark settled orders paid.</p></div>
              <div className="billing-heading-tools">
                <div className="billing-filter-toolbar">
                  <div className="billing-filter-field">
                    <span>Date range</span>
                    <StyledDropdown
                      ariaLabel="Filter billings by date range"
                      id="billing-date-range"
                      onChange={(value) => setBillingDatePreset(value as BillingDatePreset)}
                      options={[
                        { value: "today", label: "Today" },
                        { value: "last-month", label: "Last month" },
                        { value: "last-year", label: "Last year" },
                        { value: "custom", label: "Custom date range" },
                        { value: "all-time", label: "All time" },
                      ]}
                      value={billingDatePreset}
                    />
                  </div>
                  <div className="billing-filter-field">
                    <span>Status</span>
                    <StyledDropdown
                      ariaLabel="Filter billings by status"
                      id="billing-status"
                      onChange={(value) => setBillingStatusFilter(value as "all" | SaleStatus)}
                      options={[
                        { value: "all", label: "All statuses" },
                        { value: "paid", label: "Paid" },
                        { value: "pending", label: "Pending" },
                      ]}
                      value={billingStatusFilter}
                    />
                  </div>
                </div>
                {billingDatePreset === "custom" && (
                  <div className="billing-custom-range">
                    <label><span>From</span><input aria-label="Start date" type="date" value={billingStartDate} onChange={(event) => setBillingStartDate(event.target.value)} /></label>
                    <label><span>To</span><input aria-label="End date" type="date" value={billingEndDate} onChange={(event) => setBillingEndDate(event.target.value)} /></label>
                    {billingStartDate && billingEndDate && billingEndDate < billingStartDate && <small className="billing-range-error">End date must be on or after start date.</small>}
                  </div>
                )}
              </div>
            </div>
            <div className="stats-grid billing-stat-grid">
              <StatCard label="Total revenue" value={money(billingRevenue)} delta={`${paidBillingSales.length} paid bills in selected dates`} icon={Wallet} color="green" />
              <StatCard label="Pending" value={money(pendingRevenue)} delta={`${billingDateSales.filter((sale) => sale.status === "pending").length} outstanding bills`} icon={Clock3} color="orange" />
            </div>
            <section className="panel sales-panel">
              <div className="panel-heading sales-panel-heading"><div><div className="section-kicker">BILLING RECORDS</div><h2>Invoices <span className="subtle-count">{filteredBillingSales.length} shown</span></h2></div><span className="billing-period-label">{billingDatePreset === "last-month" ? "Previous calendar month" : billingDatePreset === "last-year" ? "Previous calendar year" : billingDatePreset === "custom" ? "Custom dates" : billingDatePreset === "all-time" ? "All dates" : "Today"}</span></div>
              <TransactionTable
                sales={filteredBillingSales}
                onView={(sale) => setModal({ type: "invoice", sale })}
                onPrint={previewSaleReceipt}
                onMarkPaid={markSalePaid}
                markingSaleInvoices={markingSaleInvoices}
                showPayment={false}
              />
            </section>
          </div>
        )}

        {activePage === "Settings" && (
          <div className="content-page no-print">
            <div className="page-heading">
              <div><div className="eyebrow"><span className="eyebrow-line" /> MAKE IT YOURS</div><h1>Settings</h1><p>Little details that make the experience yours.</p></div>
              <div className="settings-page-actions">
                {saved && <span className="saved-badge"><Check size={14} /> All changes saved</span>}
                <button type="button" className="button button-outline" onClick={requestSignOut}>Sign out</button>
              </div>
            </div>
            <div className="settings-layout">
              <nav className="settings-nav"><a className="settings-nav-active" href="#restaurant-details"><UtensilsCrossed size={16} /> Restaurant details</a><a href="#receipt-preferences"><ReceiptText size={16} /> Receipt preferences</a><button type="button" onClick={() => showToast("Security settings are coming soon") }><ShieldCheck size={16} /> Security & access</button></nav>
              <div className="settings-sections">
                <section className="panel settings-card" id="restaurant-details">
                  <div className="settings-card-heading"><span className="settings-icon"><UtensilsCrossed size={17} /></span><div><h2>Restaurant details</h2><p>This information appears on your receipts and invoices.</p></div></div>
                  <div className="logo-upload-row">
                    <div className="upload-logo">{restaurant.logo ? <Image className="uploaded-logo" src={restaurant.logo} alt="Restaurant logo" width={48} height={48} unoptimized /> : <UtensilsCrossed size={21} />}</div>
                    <div><b>Restaurant logo</b><small>PNG, JPG, or WebP · Stored in Supabase Storage</small></div>
                    <button type="button" className="button button-outline upload-button" disabled={logoUploading || settingsSaving} onClick={() => logoInputRef.current?.click()}>{logoUploading ? "Uploading…" : "Upload logo"}</button>
                    <input ref={logoInputRef} className="visually-hidden-file-input" type="file" accept="image/png,image/jpeg,image/webp" disabled={logoUploading || settingsSaving} onChange={handleLogoUpload} />
                  </div>
                  <div className="form-grid"><label className="form-field"><span>Restaurant name</span><input value={restaurant.name} onChange={(event) => setRestaurant((current) => ({ ...current, name: event.target.value }))} /></label><label className="form-field"><span>Phone number</span><input value={restaurant.phone} onChange={(event) => setRestaurant((current) => ({ ...current, phone: event.target.value }))} /></label><label className="form-field field-wide"><span>Restaurant address</span><input value={restaurant.address} onChange={(event) => setRestaurant((current) => ({ ...current, address: event.target.value }))} /></label></div>
                  <div className="settings-save-row"><span><ShieldCheck size={15} /> Signed in as {user.email}</span><button type="button" className="button button-primary" disabled={settingsSaving || logoUploading} onClick={saveSettings}><Check size={15} /> {settingsSaving ? "Saving…" : "Save restaurant details"}</button></div>
                </section>
                <section className="panel settings-card" id="receipt-preferences">
                  <div className="settings-card-heading"><span className="settings-icon"><ReceiptText size={17} /></span><div><h2>Receipt preferences</h2><p>Fine-tune your thermal and printed invoices.</p></div></div>
                  <div className="form-grid">
                    <div className="form-field"><span>Currency</span><StyledDropdown ariaLabel="Currency" id="restaurant-currency" onChange={(value) => setRestaurant((current) => ({ ...current, currency: value }))} options={[{ value: "PKR", label: "PKR — Pakistani Rupee" }]} value={restaurant.currency} /></div>
                    <label className="form-field"><span>Invoice prefix</span><input value={restaurant.invoicePrefix} onChange={(event) => setRestaurant((current) => ({ ...current, invoicePrefix: event.target.value }))} /></label>
                    <label className="form-field field-wide"><span>Invoice footer message</span><input value={restaurant.footer} onChange={(event) => setRestaurant((current) => ({ ...current, footer: event.target.value }))} /></label>
                  </div>
                  <div className="settings-save-row"><span><ShieldCheck size={15} /> Saved to your Supabase workspace</span><button type="button" className="button button-primary" disabled={settingsSaving || logoUploading} onClick={saveSettings}><Check size={15} /> {settingsSaving ? "Saving…" : "Save changes"}</button></div>
                </section>
              </div>
            </div>
          </div>
        )}
      </main>

      {modal && (
        <div className={`modal-backdrop ${modal.type === "invoice" || modal.type === "receipt" ? "" : "no-print"}`} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
          {modal.type === "custom" && (
            <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="custom-sale-title">
              <div className="modal-heading"><span className="modal-icon"><Sparkles size={19} /></span><button type="button" className="modal-close" aria-label="Close dialog" onClick={() => setModal(null)}><X size={18} /></button><div className="section-kicker">ONE-OFF MENU ITEM</div><h2 id="custom-sale-title">Quick custom sale</h2><p>Add something special without changing your saved menu prices.</p></div>
              <form className="modal-form" onSubmit={addCustomItem}>
                <div className="form-field"><span>Start from a menu item <small>Optional</small></span><StyledDropdown ariaLabel="Start from a menu item" id="custom-sale-product" onChange={(value) => { setCustomProduct(value); const selected = products.find((product) => product.id === Number(value)); if (selected) { setCustomName(selected.name); setCustomPrice(String(selected.price)); } }} options={[{ value: "", label: "Choose a product or add your own" }, ...products.map((product) => ({ value: String(product.id), label: `${product.name} · ${money(product.price)}${product.pricing === "weight" ? " / kg" : ""}` }))]} searchable value={customProduct} /></div>
                <label className="form-field"><span>Product name</span><input required placeholder="e.g. Chef’s special platter" value={customName} onChange={(event) => setCustomName(event.target.value)} /></label>
                <div className="form-grid modal-price-grid"><label className="form-field"><span>Custom selling price</span><div className="input-prefix"><span>Rs.</span><input required type="number" min="1" step="1" placeholder="0" value={customPrice} onChange={(event) => setCustomPrice(event.target.value)} /></div></label><label className="form-field"><span>Quantity</span><input required type="number" min="0.25" step="0.25" value={customQuantity} onChange={(event) => setCustomQuantity(event.target.value)} /></label></div>
                <label className="form-field"><span>Note for the kitchen <small>Optional</small></span><textarea rows={2} placeholder="Any special instructions..." value={customNotes} onChange={(event) => setCustomNotes(event.target.value)} /></label>
                <div className="modal-actions"><button type="button" className="button button-quiet" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="button button-primary"><Plus size={16} /> Add to order</button></div>
              </form>
            </section>
          )}

          {modal.type === "confirm" && (
            <section
              className="modal-card confirm-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-title"
              aria-describedby="confirm-message"
            >
              <div className="modal-heading">
                <span className="modal-icon confirm-icon">
                  {modal.icon === "logout" ? <LogOut size={19} /> : <Trash2 size={19} />}
                </span>
                <button
                  type="button"
                  className="modal-close"
                  aria-label="Close dialog"
                  onClick={() => setModal(null)}
                >
                  <X size={18} />
                </button>
                <div className="section-kicker">PLEASE CONFIRM</div>
                <h2 id="confirm-title">{modal.title}</h2>
                <p id="confirm-message">{modal.message}</p>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="button button-quiet"
                  onClick={() => setModal(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="button button-danger"
                  onClick={() => {
                    const action = modal.action;
                    setModal(null);
                    void action();
                  }}
                >
                  {modal.confirmLabel}
                </button>
              </div>
            </section>
          )}

          {modal.type === "weight" && (
            <section className="modal-card weight-modal" role="dialog" aria-modal="true" aria-labelledby="weight-title">
              <div className="modal-heading"><span className="modal-icon"><Package size={19} /></span><button type="button" className="modal-close" aria-label="Close dialog" onClick={() => setModal(null)}><X size={18} /></button><div className="section-kicker">SOLD BY WEIGHT</div><h2 id="weight-title">{modal.product.name}</h2><p>{money(modal.product.price)} per kilogram · Choose a portion size.</p></div>
              <div className="weight-options">{[0.25, 0.5, 0.75, 1].map((weight) => <button type="button" key={weight} onClick={() => { addProduct(modal.product, weight); setModal(null); }}><b>{weight === 1 ? "1" : weight.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")} kg</b><span>{money(modal.product.price * weight)}</span></button>)}</div>
              <button type="button" className="button button-quiet weight-cancel" onClick={() => setModal(null)}>Cancel</button>
            </section>
          )}

          {modal.type === "product" && (
            <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="product-form-title">
              <div className="modal-heading"><span className="modal-icon"><Package size={19} /></span><button type="button" className="modal-close" aria-label="Close dialog" onClick={() => setModal(null)}><X size={18} /></button><div className="section-kicker">MENU MANAGEMENT</div><h2 id="product-form-title">{modal.product ? "Edit product" : "Add a product"}</h2><p>Keep your menu details and pricing up to date.</p></div>
              <form className="modal-form" onSubmit={saveProduct}>
                <label className="form-field"><span>Product name</span><input required autoFocus value={productForm.name} onChange={(event) => setProductForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. House special" /></label>
                <div className="form-grid"><label className="form-field"><span>Category</span><input required list="saved-product-categories" value={productForm.category} onChange={(event) => setProductForm((current) => ({ ...current, category: event.target.value }))} placeholder="Enter a category" /><datalist id="saved-product-categories">{categories.map((item) => <option key={item} value={item} />)}</datalist></label><label className="form-field"><span>Price (PKR)</span><input required type="number" min="1" value={productForm.price} onChange={(event) => setProductForm((current) => ({ ...current, price: event.target.value }))} /></label></div>
                <div className="form-field"><span>Pricing method</span><StyledDropdown ariaLabel="Pricing method" id="product-pricing-method" onChange={(value) => setProductForm((current) => ({ ...current, pricing: value as Pricing }))} options={[{ value: "piece", label: "Per piece" }, { value: "weight", label: "By weight (per kg)" }]} value={productForm.pricing} /></div>
                <label className="form-field"><span>Product image URL <small>Optional</small></span><input type="url" value={productForm.image} onChange={(event) => setProductForm((current) => ({ ...current, image: event.target.value }))} placeholder="https://..." /></label>
                <label className="form-field"><span>Upload product image <small>Stored in Supabase Storage · 5 MB max</small></span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={productImageUploading} onChange={handleProductImageUpload} /></label>
                <div className="modal-actions"><button type="button" className="button button-quiet" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="button button-primary" disabled={productSaving || productImageUploading}><Check size={16} /> {productSaving ? "Saving…" : productImageUploading ? "Uploading…" : modal.product ? "Save changes" : "Add product"}</button></div>
              </form>
            </section>
          )}

          {modal.type === "receipt" && (
            <section className="modal-card receipt-modal thermal-print-area" role="dialog" aria-modal="true" aria-labelledby="receipt-preview-title">
              <div className="modal-heading no-print">
                <span className="modal-icon"><ReceiptText size={19} /></span>
                <button type="button" className="modal-close" aria-label="Close dialog" onClick={() => setModal(null)}><X size={18} /></button>
                <div className="section-kicker">THERMAL RECEIPT · 80 MM</div>
                <h2 id="receipt-preview-title">Receipt preview</h2>
                <p>Ready to print on an 80 mm receipt roll.</p>
              </div>
              <div className="receipt-panel">
                <div className="receipt-paper">
                  <div className="receipt-brand">
                    <Image
                      className="receipt-logo"
                      src={restaurant.logo || "/logo.jpg"}
                      alt={`${restaurant.name} logo`}
                      width={64}
                      height={64}
                      unoptimized
                      loading="eager"
                      onError={(event) => {
                        if (!event.currentTarget.src.endsWith("/logo.jpg")) {
                          event.currentTarget.src = "/logo.jpg";
                        }
                      }}
                    />
                    <span className="receipt-title">ORDER RECEIPT</span>
                    <h2>{restaurant.name}</h2>
                    {restaurant.address && <p>{restaurant.address}</p>}
                    {restaurant.phone && <p>{restaurant.phone}</p>}
                  </div>
                  <div className="receipt-meta">
                    <span>INVOICE</span><b>#{receiptInvoice}</b>
                    <small>{receiptSale?.date ?? clock?.toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" }) ?? "Today"}</small>
                  </div>
                  <div className="receipt-service">
                    <span><small>WAITER</small><b>{receiptWaiter || "—"}</b></span>
                    <span><small>TABLE</small><b>{receiptTableNumber || "—"}</b></span>
                  </div>
                  <div className="receipt-customer"><span>Customer</span><b>{receiptSale?.customer ?? "Walk-in customer"}</b></div>
                  <div className={`receipt-status-row ${receiptStatus}`}><span>AMOUNT STATUS</span><b>{receiptStatus.toUpperCase()}</b><strong>{money(receiptTotal)}</strong></div>
                  <div className="receipt-items-heading"><span>ITEM</span><span>QTY</span><span>AMOUNT</span></div>
                  <div className="receipt-items">
                    {receiptItems.map((item) => (
                      <div className="receipt-line" key={item.key}>
                        <span><b>{item.name}</b><small>{money(item.price)}{item.pricing === "weight" ? " / kg" : " each"}</small></span>
                        <span>{item.pricing === "weight" ? item.quantity.toFixed(2).replace(/0+$/, "").replace(/\.$/, "") : item.quantity}</span>
                        <b>{money(item.price * item.quantity)}</b>
                      </div>
                    ))}
                    {receiptItems.length === 0 && <div className="receipt-empty">Your items will appear here</div>}
                  </div>
                  <div className="receipt-sums">
                    <div><span>Subtotal</span><b>{money(receiptSubtotal)}</b></div>
                    <div><span>Discount</span><b>− {money(receiptDiscount)}</b></div>
                    <div className="receipt-grand"><span>Total</span><b>{money(receiptTotal)}</b></div>
                  </div>
                  <div className="receipt-payment">
                    <div><span>Payment method</span><b>{receiptMethod}</b></div>
                    {receiptStatus === "paid" && receiptMethod === "Cash" && <><div><span>Cash received</span><b>{money(receiptCash)}</b></div><div><span>Change</span><b>{money(receiptChange)}</b></div></>}
                  </div>
                  <div className="receipt-thanks"><b>THANK YOU!</b><small>{restaurant.footer}</small></div>
                </div>
                <div className="receipt-footer-note no-print"><ShieldCheck size={14} /> {receiptSale ? "Saved to your Supabase workspace" : "Order preview · not yet charged"}</div>
              </div>
              <div className="modal-actions no-print">
                <button type="button" className="button button-quiet" onClick={() => setModal(null)}>Back to order</button>
                <button type="button" className="button button-primary" onClick={printReceipt}><Printer size={16} /> Print thermal receipt</button>
              </div>
            </section>
          )}

          {modal.type === "invoice" && (
            <section className="modal-card invoice-modal print-area" role="dialog" aria-modal="true" aria-labelledby="invoice-title">
              <div className="modal-heading no-print"><span className="modal-icon"><ReceiptText size={19} /></span><button type="button" className="modal-close" aria-label="Close dialog" onClick={() => setModal(null)}><X size={18} /></button><div className="section-kicker">ORDER DETAILS</div><h2 id="invoice-title">Invoice {modal.sale.invoice}</h2><p>{modal.sale.date} · {modal.sale.customer}</p></div>
              <div className="invoice-preview">
                <div className="invoice-preview-brand"><div className="receipt-brand-mark"><Image src={restaurant.logo || "/logo.jpg"} alt={`${restaurant.name} logo`} width={42} height={42} unoptimized loading="eager" onError={(event) => { if (!event.currentTarget.src.endsWith("/logo.jpg")) event.currentTarget.src = "/logo.jpg"; }} /></div><div><b>{restaurant.name}</b><small>{restaurant.address}</small><small>{restaurant.phone}</small></div><span className={`invoice-status ${modal.sale.status}`}>{modal.sale.status === "paid" ? <Check size={13} /> : <Clock3 size={13} />} {modal.sale.status.toUpperCase()}</span></div>
                <div className="invoice-preview-meta"><span><small>INVOICE</small><b>{modal.sale.invoice}</b></span><span><small>PAYMENT</small><b>{modal.sale.method}</b></span><span><small>DATE & TIME</small><b>{modal.sale.date}</b></span></div>
                <div className="invoice-service-meta"><span><small>WAITER</small><b>{modal.sale.waiterName || "—"}</b></span><span><small>TABLE</small><b>{modal.sale.tableNumber || "—"}</b></span></div>
                <div className="invoice-preview-customer"><small>BILLED TO</small><b>{modal.sale.customer}</b></div>
                <div className="invoice-preview-lines"><div className="invoice-line-head"><span>ITEM</span><span>QTY</span><span>AMOUNT</span></div>{modal.sale.items.length ? modal.sale.items.map((item) => <div className="invoice-line" key={item.key}><span>{item.name}</span><span>{item.pricing === "weight" ? `${item.quantity} kg` : item.quantity}</span><b>{money(item.price * item.quantity)}</b></div>) : <div className="invoice-line"><span>Restaurant order</span><span>—</span><b>{money(modal.sale.amount)}</b></div>}</div>
                <div className="invoice-total"><span>Total</span><b>{money(modal.sale.amount)}</b></div>
                <div className="invoice-footer">{restaurant.footer}</div>
              </div>
              <div className="modal-actions no-print"><button type="button" className="button button-quiet" onClick={() => setModal(null)}>Close</button><button type="button" className="button button-primary" onClick={() => window.print()}><Printer size={16} /> Print invoice</button></div>
            </section>
          )}
        </div>
      )}
      {toast && <div className="toast no-print"><span><Check size={15} /></span>{toast}</div>}
    </div>
  );
}

function StatCard({
  label,
  value,
  delta,
  icon: Icon,
  color,
}: {
  label: string;
  value: string;
  delta: string;
  icon: typeof Wallet;
  color: string;
}) {
  return (
    <section className="panel stat-card">
      <div className={`stat-icon ${color}`}><Icon size={18} /></div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className={`stat-delta ${delta.startsWith("+") ? "" : "neutral"}`}>{delta.startsWith("+") ? <ArrowUpRight size={14} /> : <span className="stat-dot" />}{delta}</div>
    </section>
  );
}

function StyledDropdown({
  ariaLabel,
  className = "",
  disabled = false,
  id,
  onChange,
  options,
  searchable = false,
  value,
}: {
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  id: string;
  onChange: (value: string) => void;
  options: DropdownOption[];
  searchable?: boolean;
  value: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [searchQuery, setSearchQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedOption = options.find((option) => option.value === value);
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const visibleOptions = searchable
    ? options.filter((option) => option.label.toLocaleLowerCase().includes(normalizedSearch))
    : options;
  const listId = `${id}-options`;

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !dropdownRef.current?.contains(event.target)) {
        setOpen(false);
        setActiveIndex(-1);
        setSearchQuery("");
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  useEffect(() => {
    if (open && activeIndex >= 0) {
      document.getElementById(`${id}-option-${activeIndex}`)?.focus();
    }
  }, [activeIndex, id, open]);

  function moveFocus(currentIndex: number, direction: -1 | 1) {
    if (!visibleOptions.length) return;
    const nextIndex = (currentIndex + direction + visibleOptions.length) % visibleOptions.length;
    setActiveIndex(nextIndex);
  }

  function closeDropdown(restoreFocus = false) {
    setOpen(false);
    setActiveIndex(-1);
    setSearchQuery("");
    if (restoreFocus) triggerRef.current?.focus();
  }

  return (
    <div className={`styled-dropdown ${className}`} ref={dropdownRef}>
      <button
        aria-controls={listId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className="styled-dropdown-trigger"
        disabled={disabled}
        id={`${id}-trigger`}
        onClick={() => {
          setOpen((current) => !current);
          setActiveIndex(-1);
          setSearchQuery("");
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const selectedIndex = options.findIndex((option) => option.value === value);
            setOpen(true);
            setActiveIndex(selectedIndex >= 0 ? selectedIndex : event.key === "ArrowDown" ? 0 : options.length - 1);
          }
        }}
        ref={triggerRef}
        type="button"
      >
        <span>{selectedOption?.label ?? "Select an option"}</span>
        <ChevronDown aria-hidden="true" size={14} />
      </button>
      {open && (
        <div className="styled-dropdown-menu">
          {searchable && (
            <label className="styled-dropdown-search">
              <Search aria-hidden="true" size={13} />
              <input
                aria-autocomplete="list"
                aria-controls={listId}
                aria-label={`Search ${ariaLabel.toLocaleLowerCase()}`}
                autoComplete="off"
                autoFocus
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  setActiveIndex(-1);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" && visibleOptions.length) {
                    event.preventDefault();
                    setActiveIndex(0);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    closeDropdown(true);
                  } else if (event.key === "Enter") {
                    event.preventDefault();
                  }
                }}
                placeholder="Search products..."
                type="search"
                value={searchQuery}
              />
            </label>
          )}
          <div aria-label={ariaLabel} className="styled-dropdown-options" id={listId} role="listbox">
            {visibleOptions.map((option, index) => (
              <button
                aria-selected={option.value === value}
                className="styled-dropdown-option"
                id={`${id}-option-${index}`}
                key={option.value}
                onClick={() => {
                  onChange(option.value);
                  closeDropdown(true);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    moveFocus(index, event.key === "ArrowDown" ? 1 : -1);
                  } else if (event.key === "Escape") {
                    event.preventDefault();
                    closeDropdown(true);
                  }
                }}
                role="option"
                type="button"
              >
                <span>{option.label}</span>
                {option.value === value && <Check aria-hidden="true" size={13} />}
              </button>
            ))}
            {visibleOptions.length === 0 && <span className="styled-dropdown-empty">No matching products found.</span>}
          </div>
        </div>
      )}
    </div>
  );
}

function WaiterNameDropdown({
  value,
  options,
  onChange,
  disabled,
}: {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const normalizedValue = value.trim().toLocaleLowerCase();
  const matchingOptions = options.filter((option) =>
    option.toLocaleLowerCase().includes(normalizedValue),
  );
  const hasExactMatch = options.some(
    (option) => option.toLocaleLowerCase() === normalizedValue,
  );

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !dropdownRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [open]);

  function chooseWaiter(name: string) {
    onChange(name);
    setOpen(false);
  }

  return (
    <div className="waiter-dropdown" ref={dropdownRef}>
      <div className="waiter-dropdown-control">
        <input
          aria-autocomplete="list"
          aria-controls="saved-waiter-options"
          aria-expanded={open}
          aria-haspopup="listbox"
          autoComplete="off"
          disabled={disabled}
          onChange={(event) => {
            onChange(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
          placeholder="Select or enter a name"
          role="combobox"
          value={value}
        />
        <button
          aria-label={open ? "Hide waiter names" : "Show saved waiter names"}
          className="waiter-dropdown-toggle"
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
          type="button"
        >
          <ChevronDown size={14} />
        </button>
      </div>
      {open && !disabled && (
        <div
          className="waiter-dropdown-menu"
          id="saved-waiter-options"
          role="listbox"
        >
          {matchingOptions.map((option) => (
            <button
              aria-selected={option === value}
              className="waiter-dropdown-option"
              key={option}
              onClick={() => chooseWaiter(option)}
              role="option"
              type="button"
            >
              <span>{option}</span>
              <small>Saved waiter</small>
            </button>
          ))}
          {value.trim() && !hasExactMatch && (
            <button
              aria-selected="false"
              className="waiter-dropdown-option waiter-dropdown-new"
              onClick={() => chooseWaiter(value.trim())}
              role="option"
              type="button"
            >
              <span>Use “{value.trim()}”</span>
              <small>New waiter name</small>
            </button>
          )}
          {matchingOptions.length === 0 && !value.trim() && (
            <span className="waiter-dropdown-empty">
              New waiter names are saved with the order.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function TransactionTable({
  sales,
  onView,
  onPrint,
  onMarkPaid,
  markingSaleInvoices = [],
  showPayment = true,
}: {
  sales: Sale[];
  onView: (sale: Sale) => void;
  onPrint: (sale: Sale) => void;
  onMarkPaid?: (sale: Sale) => void;
  markingSaleInvoices?: string[];
  showPayment?: boolean;
}) {
  return (
    <div className={`transactions-table${showPayment ? "" : " transactions-table-no-payment"}`}>
      <div className="transaction-head"><span>INVOICE</span><span>DATE & TIME</span><span>CUSTOMER / SERVICE</span><span>AMOUNT</span><span>STATUS</span>{showPayment && <span>PAYMENT</span>}<span>ACTIONS</span></div>
      {sales.map((sale) => (
        <div className="transaction-row" key={sale.invoice}>
          <b className="invoice-number">{sale.invoice}</b>
          <span>{sale.date}</span>
          <span className="transaction-customer">
            <i>{sale.customer.split(" ").map((word) => word[0]).join("").slice(0, 2)}</i>
            <span><b>{sale.customer}</b><small>{sale.waiterName ? `Waiter: ${sale.waiterName}` : "Waiter: —"}{sale.tableNumber ? ` · Table ${sale.tableNumber}` : ""}</small></span>
          </span>
          <b className="transaction-amount">{money(sale.amount)}</b>
          <span className={`sale-status-badge ${sale.status}`}>{sale.status}</span>
          {showPayment && <span className={`method-badge ${sale.method.toLowerCase().replace(" ", "-")}`}><span />{sale.method}</span>}
          <span className="transaction-actions">
            <button type="button" aria-label={`View ${sale.invoice}`} title="View invoice" onClick={() => onView(sale)}><FileText size={15} /></button>
            <button type="button" aria-label={`Print ${sale.invoice}`} title="Print thermal receipt" onClick={() => onPrint(sale)}><Printer size={15} /></button>
            {onMarkPaid && (
              <button
                type="button"
                aria-label={sale.status === "paid" ? `${sale.invoice} is locked as paid` : `Mark ${sale.invoice} paid`}
                title={sale.status === "paid" ? "Paid bills are locked" : "Mark as paid"}
                disabled={sale.status === "paid" || markingSaleInvoices.includes(sale.invoice)}
                onClick={() => onMarkPaid(sale)}
              >
                {sale.status === "paid" ? <LockKeyhole size={14} /> : <Check size={15} />}
              </button>
            )}
          </span>
        </div>
      ))}
      {sales.length === 0 && <div className="table-empty">No bills match these filters.</div>}
    </div>
  );
}