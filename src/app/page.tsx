"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button, Carousel, Modal } from "react-bootstrap";

import {
  ApiError,
  addCartItem,
  checkout,
  clearAccessToken,
  errorMessage,
  fetchCart,
  fetchCurrentUser,
  fetchNotifications,
  fetchOrders,
  fetchProducts,
  getGuestId,
  hasAccessToken,
  loginAccount,
  markNotificationRead,
  mergeGuestCart,
  removeCartItem,
  registerAccount,
  saveAccessToken,
  submitMockPayment,
  updateCartItem,
  type AuthUser,
  type Cart,
  type CartItem,
  type MockPaymentCardBrand,
  type MockPaymentOutcome,
  type Notification,
  type Order,
  type Product,
  type RegistrationGender,
} from "../lib/shop-api";
import { INDIAN_STATES_AND_TERRITORIES } from "../lib/india-states";

type Panel = "cart" | "orders" | "payment";

type RegistrationForm = {
  firstName: string;
  lastName: string;
  phone: string;
  gender: RegistrationGender | "";
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  profileImage: string | null;
  termsAccepted: boolean;
};

const MAX_PROFILE_IMAGE_BYTES = 1_048_576;

const profileInitials = (user: AuthUser) =>
  `${user.firstName?.trim().charAt(0) ?? ""}${user.lastName?.trim().charAt(0) ?? ""}`.toUpperCase() || "TF";

const formatPrice = (price: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(price);

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(value));

const mockCardBrand = (number: string): MockPaymentCardBrand => {
  if (number.startsWith("4")) {
    return "VISA";
  }
  if (/^5[1-5]/.test(number)) {
    return "MASTERCARD";
  }
  if (/^3[47]/.test(number)) {
    return "AMEX";
  }
  if (/^6/.test(number)) {
    return "DISCOVER";
  }
  return "OTHER";
};

export default function Home() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const [guestId, setGuestId] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [cartPanel, setCartPanel] = useState<Panel>("cart");
  const [panelOpen, setPanelOpen] = useState(false);
  const [productBusy, setProductBusy] = useState<string | null>(null);
  const [pendingAdd, setPendingAdd] = useState<{ product: Product; size: string } | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [itemBusy, setItemBusy] = useState<string | null>(null);
  const [checkoutPending, setCheckoutPending] = useState(false);
  const [mockPaymentOutcome, setMockPaymentOutcome] = useState<MockPaymentOutcome>("APPROVE");
  const [paymentOrder, setPaymentOrder] = useState<Order | null>(null);
  const [paymentPending, setPaymentPending] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [cardholderName, setCardholderName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [registration, setRegistration] = useState<RegistrationForm>({
    firstName: "",
    lastName: "",
    phone: "",
    gender: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    profileImage: null,
    termsAccepted: false,
  });
  const [authPending, setAuthPending] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    fetchProducts(controller.signal)
      .then((loadedProducts) => {
        if (active) {
          setProducts(loadedProducts);
        }
      })
      .catch((requestError: unknown) => {
        if (active && !(requestError instanceof DOMException && requestError.name === "AbortError")) {
          setCatalogError(errorMessage(requestError));
        }
      })
      .finally(() => {
        if (active) {
          setCatalogLoading(false);
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function initializeShoppingSession() {
      const guest = getGuestId();
      try {
        if (hasAccessToken()) {
          let currentUser: AuthUser;
          try {
            currentUser = await fetchCurrentUser();
          } catch (requestError) {
            if (!active) {
              return;
            }
            if (requestError instanceof ApiError && requestError.status === 401) {
              clearAccessToken();
              setAccountNotice("Your sign-in expired. You are using your guest bag.");
              setGuestId(guest);
              setCart(await fetchCart(guest));
            } else {
              setCartError(errorMessage(requestError));
            }
            return;
          }
          if (!active) {
            return;
          }
          setUser(currentUser);
          setGuestId(currentUser.id);
          setCart(await fetchCart(currentUser.id, true));
          return;
        }

        setGuestId(guest);
        setCart(await fetchCart(guest));
      } catch (requestError) {
        if (active) {
          setCartError(errorMessage(requestError));
        }
      } finally {
        if (active) {
          setCartLoading(false);
        }
      }
    }

    void initializeShoppingSession();
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(
    () => ["All", ...new Set(products.map((product) => product.category))],
    [products],
  );
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === "All" || product.category === selectedCategory;
      const matchesSearch =
        query.length === 0 ||
        `${product.name} ${product.category} ${product.description}`
          .toLowerCase()
          .includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [products, search, selectedCategory]);

  const bagCount = cart?.items.reduce((count, item) => count + item.quantity, 0) ?? 0;
  const subtotal =
    cart?.items.reduce((total, item) => total + item.price * item.quantity, 0) ?? 0;
  const currency = cart?.items[0]?.currency ?? "USD";

  async function addAuthenticatedItem(ownerId: string, product: Product, size: string) {
    setProductBusy(product.id);
    setCartError(null);
    try {
      setCart(await addCartItem(ownerId, product.id, size, true));
    } catch (requestError) {
      setCartError(errorMessage(requestError));
    } finally {
      setProductBusy(null);
    }
  }

  async function addToBag(product: Product) {
    const size = selectedSizes[product.id] ?? product.sizes[0];
    if (!size) {
      setCartError("This product has no available sizes.");
      return;
    }

    if (!user) {
      setPendingAdd({ product, size });
      setAuthMode("login");
      setAuthError(null);
      setAuthOpen(true);
      return;
    }
    if (!guestId) {
      setCartError("Your account bag is not ready yet. Refresh the page and try again.");
      return;
    }

    await addAuthenticatedItem(guestId, product, size);
  }

  async function changeQuantity(item: CartItem, quantity: number) {
    if (!guestId) {
      return;
    }
    setItemBusy(item.id);
    setCartError(null);
    try {
      setCart(await updateCartItem(guestId, item.id, quantity, user !== null));
    } catch (requestError) {
      setCartError(errorMessage(requestError));
    } finally {
      setItemBusy(null);
    }
  }

  async function removeItem(item: CartItem) {
    if (!guestId) {
      return;
    }
    setItemBusy(item.id);
    setCartError(null);
    try {
      setCart(await removeCartItem(guestId, item.id, user !== null));
    } catch (requestError) {
      setCartError(errorMessage(requestError));
    } finally {
      setItemBusy(null);
    }
  }

  async function loadOrders() {
    if (!guestId) {
      return;
    }
    setOrdersLoading(true);
    setOrdersError(null);
    const [orderResult, notificationResult] = await Promise.allSettled([
      fetchOrders(guestId, user !== null),
      fetchNotifications(guestId, user !== null),
    ]);
    if (orderResult.status === "fulfilled") {
      setOrders(orderResult.value);
    } else {
      setOrdersError(errorMessage(orderResult.reason));
    }
    if (notificationResult.status === "fulfilled") {
      setNotifications(notificationResult.value);
    } else {
      setOrdersError((current) =>
        current ?? `Notifications could not be loaded: ${errorMessage(notificationResult.reason)}`,
      );
    }
    setOrdersLoading(false);
  }

  async function openOrders() {
    setCartPanel("orders");
    setPanelOpen(true);
    await loadOrders();
  }

  async function placeOrder() {
    if (!guestId || !cart || cart.items.length === 0) {
      return;
    }
    setCheckoutPending(true);
    setCheckoutError(null);
    let order: Order;
    try {
      order = await checkout(guestId, window.crypto.randomUUID(), user !== null);
    } catch (requestError) {
      setCheckoutError(errorMessage(requestError));
      setCheckoutPending(false);
      return;
    }

    setCompletedOrder(null);
    setPaymentOrder(order);
    setPaymentError(null);
    setCartPanel("payment");
    setPanelOpen(true);
    setCheckoutPending(false);
    await loadOrders();
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!guestId || !paymentOrder) {
      return;
    }

    const digits = cardNumber.replace(/\D/g, "");
    const [year, month] = cardExpiry.split("-").map(Number);
    setPaymentPending(true);
    setPaymentError(null);
    try {
      const updatedOrder = await submitMockPayment(
        guestId,
        paymentOrder.id,
        {
          mockOutcome: mockPaymentOutcome,
          cardBrand: mockCardBrand(digits),
          lastFour: digits.slice(-4),
          expiryMonth: month,
          expiryYear: year,
        },
        user !== null,
      );
      setPaymentOrder(updatedOrder);
      setCardNumber("");
      setCardCvv("");
      if (updatedOrder.status === "CONFIRMED") {
        setCompletedOrder(updatedOrder);
        setPaymentOrder(null);
        setCartPanel("orders");
        try {
          setCart(await fetchCart(guestId, user !== null));
        } catch (requestError) {
          setCartError(errorMessage(requestError));
        }
      } else if (updatedOrder.paymentStatus === "MOCK_DECLINED") {
        setPaymentError("The mock payment was declined. No charge was made. You can try another demo payment.");
      }
      await loadOrders();
    } catch (requestError) {
      setPaymentError(errorMessage(requestError));
      setCardNumber("");
      setCardCvv("");
    } finally {
      setPaymentPending(false);
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthPending(true);
    setAuthError(null);
    setAccountNotice(null);
    try {
      const response = authMode === "register"
        ? await registerAccount({
          email: authEmail,
          password: authPassword,
          firstName: registration.firstName,
          lastName: registration.lastName,
          phone: registration.phone,
          gender: registration.gender || undefined,
          address: {
            addressLine1: registration.addressLine1,
            addressLine2: registration.addressLine2 || null,
            city: registration.city,
            state: registration.state,
            postalCode: registration.postalCode,
            country: "India",
          },
          profileImage: registration.profileImage,
          termsAccepted: registration.termsAccepted,
        })
        : await loginAccount(authEmail, authPassword);
      saveAccessToken(response.accessToken);
      setUser(response.user);
      setGuestId(response.user.id);
      setAuthOpen(false);
      setAuthPassword("");
      try {
        setCart(await mergeGuestCart(response.user.id, getGuestId()));
      } catch (mergeError) {
        setAccountNotice(
          `Signed in, but your guest bag could not be merged: ${errorMessage(mergeError)} You can sign out to return to it.`,
        );
        try {
          setCart(await fetchCart(response.user.id, true));
        } catch (cartRequestError) {
          setCartError(errorMessage(cartRequestError));
        }
      }
      if (pendingAdd) {
        await addAuthenticatedItem(response.user.id, pendingAdd.product, pendingAdd.size);
        setPendingAdd(null);
      }
    } catch (requestError) {
      setAuthError(errorMessage(requestError));
    } finally {
      setAuthPending(false);
    }
  }

  function selectRegistrationImage(file: File | undefined, input: HTMLInputElement) {
    if (!file) {
      return;
    }
    if (file.type !== "image/jpeg" && file.type !== "image/png") {
      setAuthError("Choose a JPEG or PNG image.");
      input.value = "";
      return;
    }
    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setAuthError("Profile images must be 1 MB or smaller.");
      input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const imageData = reader.result;
      if (typeof imageData === "string") {
        setRegistration((current) => ({ ...current, profileImage: imageData }));
        setAuthError(null);
      } else {
        setAuthError("The selected profile image could not be read.");
      }
    };
    reader.onerror = () => setAuthError("The selected profile image could not be read.");
    reader.readAsDataURL(file);
  }

  async function signOut() {
    clearAccessToken();
    setUser(null);
    setAccountNotice(null);
    setPendingAdd(null);
    setGuestId(getGuestId());
    setOrders([]);
    setNotifications([]);
    setCompletedOrder(null);
    try {
      setCart(await fetchCart(getGuestId()));
    } catch (requestError) {
      setCartError(errorMessage(requestError));
    }
  }

  async function markRead(notification: Notification) {
    if (!guestId || notification.read) {
      return;
    }
    setOrdersError(null);
    try {
      const updated = await markNotificationRead(guestId, notification.orderId, user !== null);
      setNotifications((current) =>
        current.map((item) => item.orderId === updated.orderId ? updated : item),
      );
    } catch (requestError) {
      setOrdersError(errorMessage(requestError));
    }
  }

  return (
    <main>
      <div className="announcement">
        Thoughtful pieces, made for the everyday
        <span aria-hidden="true"> · </span>
        Complimentary shipping over $100
      </div>

      <header className="site-header">
        <a className="wordmark" href="#" aria-label="Thread and Form home">
          thread<span>&</span>form
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a href="#shop">Shop all</a>
          <a href="#shop">New arrivals</a>
          <a href="#about">Our approach</a>
        </nav>
        <div className="header-actions">
          {user ? (
            <>
              <span
                aria-label={`${user.firstName} ${user.lastName} profile photo`}
                className="account-avatar"
                role="img"
                style={user.profileImage ? { backgroundImage: `url("${user.profileImage}")` } : undefined}
              >
                {!user.profileImage && profileInitials(user)}
              </span>
              <span className="account-email">{user.email}</span>
              <Link className="orders-button btn btn-sm btn-outline-secondary" href="/profile">
                Profile
              </Link>
              <button className="orders-button btn btn-sm btn-outline-secondary" onClick={() => void signOut()} type="button">
                Sign out
              </button>
            </>
          ) : (
            <button
              className="orders-button btn btn-sm btn-outline-secondary"
              onClick={() => {
                setAuthMode("login");
                setAuthError(null);
                setPendingAdd(null);
                setAuthOpen(true);
              }}
              type="button"
            >
              Sign in
            </button>
          )}
          <button className="orders-button btn btn-sm btn-outline-secondary" onClick={() => void openOrders()} type="button">
            Orders
          </button>
          <button
            className="bag-button"
            onClick={() => {
              setCartPanel("cart");
              setPanelOpen(true);
            }}
            type="button"
            aria-label={`Shopping bag, ${bagCount} items`}
          >
            Bag             <span className="badge rounded-pill text-bg-light">{cartLoading ? "…" : bagCount}</span>
          </button>
        </div>
      </header>
      {accountNotice && <p className="account-notice" role="status">{accountNotice}</p>}

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <span className="eyebrow">The everyday edit · 01</span>
          <h1 id="hero-title">A little more<br />room to be you.</h1>
          <p>Easy shapes. Considered details. Clothes that feel like your own from the very first wear.</p>
          <a className="button button-dark btn btn-dark" href="#shop">Explore the collection <span aria-hidden="true">↗</span></a>
          <span className="hero-note">Designed to live in, not just look at.</span>
        </div>
        <Carousel
          className="hero-carousel"
          controls
          indicators
          interval={5500}
          pause="hover"
          aria-label="Featured collection"
        >
          <Carousel.Item>
            <div
              className="hero-image hero-image-one"
              role="img"
              aria-label="Model wearing a relaxed neutral outfit"
            >
              <span className="image-caption">A softer kind of getting dressed</span>
            </div>
          </Carousel.Item>
          <Carousel.Item>
            <div
              className="hero-image hero-image-two"
              role="img"
              aria-label="Everyday clothing in warm natural tones"
            >
              <span className="image-caption">Made for the in-between moments</span>
            </div>
          </Carousel.Item>
          <Carousel.Item>
            <div
              className="hero-image hero-image-three"
              role="img"
              aria-label="A relaxed, considered everyday look"
            >
              <span className="image-caption">Easy pieces, lasting feeling</span>
            </div>
          </Carousel.Item>
        </Carousel>
        <div className="hero-index" aria-hidden="true">T&F — 2026</div>
      </section>

      <section className="shop-section" id="shop" aria-labelledby="shop-title">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Made for the in-between</span>
            <h2 id="shop-title">The pieces you reach for.</h2>
          </div>
          <label className="search-field">
            <span className="sr-only">Search clothing</span>
            <span aria-hidden="true">⌕</span>
            <input
              className="form-control form-control-sm"
              type="search"
              placeholder="Find your new favorite"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>

        <div className="shop-toolbar">
          <div className="category-list" aria-label="Filter by category">
            {categories.map((category) => (
              <button
                className={selectedCategory === category
                  ? "category btn btn-sm active"
                  : "category btn btn-sm"}
                key={category}
                onClick={() => setSelectedCategory(category)}
                type="button"
              >
                {category}
              </button>
            ))}
          </div>
          {!catalogLoading && !catalogError && (
            <span className="result-count">
              {visibleProducts.length} {visibleProducts.length === 1 ? "piece" : "pieces"}
            </span>
          )}
        </div>

        {catalogLoading && (
          <div className="catalog-message" role="status">Finding your pieces…</div>
        )}
        {catalogError && (
          <div className="catalog-message catalog-error" role="alert">
            <p>We couldn&apos;t reach the collection.</p>
            <span>{catalogError} Make sure MongoDB and the catalog API are running.</span>
          </div>
        )}
        {!catalogLoading && !catalogError && visibleProducts.length === 0 && (
          <div className="catalog-message">No pieces match that search just yet.</div>
        )}
        {!catalogLoading && !catalogError && visibleProducts.length > 0 && (
          <div className="product-grid row g-4">
            {visibleProducts.map((product, index) => {
              const selectedSize = selectedSizes[product.id] ?? product.sizes[0] ?? "";
              const isInBag = cart?.items.some(
                (item) => item.productId === product.id && item.size === selectedSize,
              ) ?? false;
              return (
                <article className="product-card card col-6 col-md-4" key={product.id}>
                  <div
                    className={`product-image product-image-${index % 4}`}
                    style={{
                      backgroundImage: `linear-gradient(180deg, transparent 55%, rgba(22, 27, 24, .26)), url("${product.imageUrl}")`,
                    }}
                  >
                    {index === 0 && <span className="product-tag">Everyday favorite</span>}
                    <span className="image-number">{String(index + 1).padStart(2, "0")}</span>
                    <button
                      className="quick-view-button btn btn-light btn-sm"
                      onClick={() => setQuickViewProduct(product)}
                      type="button"
                      aria-label={`Quick view ${product.name}`}
                    >
                      Quick view
                    </button>
                  </div>
                  <div className="product-info">
                    <div className="product-meta">
                      <span className="badge rounded-pill text-bg-light">{product.category}</span>
                      <span>{formatPrice(product.price, product.currency)}</span>
                    </div>
                    <h3>{product.name}</h3>
                    <p>{product.description}</p>
                    <div className="product-bottom">
                      <label className="size-picker">
                        <span className="sr-only">Choose size for {product.name}</span>
                        <select
                          className="form-select form-select-sm"
                          aria-label={`Size for ${product.name}`}
                          onChange={(event) =>
                            setSelectedSizes((current) => ({
                              ...current,
                              [product.id]: event.target.value,
                            }))
                          }
                          value={selectedSize}
                        >
                          {product.sizes.map((size) => (
                            <option key={size} value={size}>{size}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        className={isInBag ? "add-button btn btn-sm added" : "add-button btn btn-sm"}
                        disabled={product.stockQuantity < 1 || !selectedSize || productBusy === product.id}
                        onClick={() => void addToBag(product)}
                        type="button"
                      >
                        {product.stockQuantity < 1
                          ? "Sold out"
                          : productBusy === product.id
                            ? "Adding…"
                            : isInBag
                              ? "Added ✓"
                              : user
                                ? "Add to bag +"
                                : "Sign in to add +"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="values-section" id="about">
        <span className="eyebrow">A better kind of everyday</span>
        <p>Less, but more considered.<br />Pieces with purpose, made to be lived in.</p>
        <a href="#shop">Get to know us <span aria-hidden="true">↗</span></a>
      </section>

      <footer className="site-footer">
        <a className="wordmark" href="#">thread<span>&</span>form</a>
        <span>Good clothes. Good days. © 2026 Thread &amp; Form.</span>
        <a href="#shop">Back to the top ↑</a>
      </footer>

      {panelOpen && (
        <div className="panel-backdrop">
          <aside className="shopping-panel" aria-label="Shopping bag and orders" role="dialog" aria-modal="true">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">THREAD &amp; FORM</span>
                <h2>
                  {cartPanel === "cart" ? "Your bag" : cartPanel === "payment" ? "Payment details" : "Your orders"}
                </h2>
              </div>
              <button
                className="panel-close"
                onClick={() => {
                  setPanelOpen(false);
                  setCardNumber("");
                  setCardCvv("");
                }}
                type="button"
                aria-label="Close panel"
              >
                ×
              </button>
            </div>

            <div className="panel-tabs" role="tablist" aria-label="Bag and order history">
              <button
                aria-selected={cartPanel === "cart"}
                className={cartPanel === "cart" ? "panel-tab active" : "panel-tab"}
                onClick={() => setCartPanel("cart")}
                role="tab"
                type="button"
              >
                Bag ({bagCount})
              </button>
              <button
                aria-selected={cartPanel === "orders"}
                className={cartPanel === "orders" ? "panel-tab active" : "panel-tab"}
                onClick={() => {
                  setCartPanel("orders");
                  void loadOrders();
                }}
                role="tab"
                type="button"
              >
                Orders
              </button>
              {paymentOrder && (
                <button
                  aria-selected={cartPanel === "payment"}
                  className={cartPanel === "payment" ? "panel-tab active" : "panel-tab"}
                  onClick={() => setCartPanel("payment")}
                  role="tab"
                  type="button"
                >
                  Payment
                </button>
              )}
            </div>

            {cartPanel === "cart" ? (
              <div className="panel-content">
                {cartError && <p className="panel-error" role="alert">{cartError}</p>}
                {checkoutError && <p className="panel-error" role="alert">{checkoutError}</p>}
                {cartLoading ? (
                  <p className="panel-empty" role="status">Loading your bag…</p>
                ) : cart?.items.length ? (
                  <>
                    <div className="cart-lines">
                      {cart.items.map((item) => (
                        <article className="cart-line" key={item.id}>
                          <div
                            className="cart-line-image"
                            role="img"
                            aria-label={item.name}
                            style={{ backgroundImage: `url("${item.imageUrl}")` }}
                          />
                          <div className="cart-line-info">
                            <div className="cart-line-title">
                              <div>
                                <h3>{item.name}</h3>
                                <span>Size {item.size}</span>
                              </div>
                              <strong>{formatPrice(item.price * item.quantity, item.currency)}</strong>
                            </div>
                            <div className="cart-line-actions">
                              <div className="quantity-control" aria-label={`Quantity for ${item.name}`}>
                                <button
                                  aria-label={`Decrease ${item.name} quantity`}
                                  disabled={itemBusy === item.id || item.quantity <= 1}
                                  onClick={() => void changeQuantity(item, item.quantity - 1)}
                                  type="button"
                                >
                                  −
                                </button>
                                <span>{item.quantity}</span>
                                <button
                                  aria-label={`Increase ${item.name} quantity`}
                                  disabled={itemBusy === item.id || item.quantity >= 20}
                                  onClick={() => void changeQuantity(item, item.quantity + 1)}
                                  type="button"
                                >
                                  +
                                </button>
                              </div>
                              <button
                                className="remove-button"
                                disabled={itemBusy === item.id}
                                onClick={() => void removeItem(item)}
                                type="button"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                    <div className="cart-summary">
                      <div><span>Subtotal</span><strong>{formatPrice(subtotal, currency)}</strong></div>
                      <p>Inventory is checked again when you place your order.</p>
                      <p className="mock-payment-note">Your order is created first. Add fictional card details on the next step; no charges are made.</p>
                      <button
                        className="checkout-button btn btn-dark"
                        disabled={checkoutPending || bagCount === 0}
                        onClick={() => void placeOrder()}
                        type="button"
                      >
                        {checkoutPending ? "Placing order…" : "Place order · " + formatPrice(subtotal, currency)}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="panel-empty">
                    <p>Your bag is empty.</p>
                  </div>
                )}
              </div>
            ) : cartPanel === "payment" && paymentOrder ? (
              <div className="panel-content">
                <div className="payment-order-summary">
                  <span className="eyebrow">ORDER PAYMENT</span>
                  <p>Order {paymentOrder.id}</p>
                  <strong>{formatPrice(paymentOrder.total, paymentOrder.currency)}</strong>
                </div>
                <p className="mock-payment-note">
                  Demo only. Use fictional test data. The full card number and CVV stay in this browser and are discarded
                  after submission. The service receives only the mock result and masked card metadata.
                </p>
                {paymentError && <p className="panel-error" role="alert">{paymentError}</p>}
                <form className="mock-card-form" onSubmit={(event) => void submitPayment(event)}>
                  <label htmlFor="mock-cardholder">Name on card</label>
                  <input
                    id="mock-cardholder"
                    autoComplete="off"
                    maxLength={80}
                    required
                    value={cardholderName}
                    onChange={(event) => setCardholderName(event.target.value)}
                  />
                  <label htmlFor="mock-card-number">Fake card number</label>
                  <input
                    id="mock-card-number"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={19}
                    pattern="[0-9]{13,19}"
                    placeholder="4242424242424242"
                    required
                    value={cardNumber}
                    onChange={(event) => setCardNumber(event.target.value.replace(/\D/g, "").slice(0, 19))}
                  />
                  <div className="mock-card-fields">
                    <div>
                      <label htmlFor="mock-card-expiry">Expiry</label>
                      <input
                        id="mock-card-expiry"
                        type="month"
                        min={new Date().toISOString().slice(0, 7)}
                        required
                        value={cardExpiry}
                        onChange={(event) => setCardExpiry(event.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="mock-card-cvv">CVV (demo only)</label>
                      <input
                        id="mock-card-cvv"
                        type="password"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={4}
                        pattern="[0-9]{3,4}"
                        required
                        value={cardCvv}
                        onChange={(event) => setCardCvv(event.target.value.replace(/\D/g, "").slice(0, 4))}
                      />
                    </div>
                  </div>
                  <fieldset className="mock-payment-options">
                    <legend>Simulated result</legend>
                    <label>
                      <input
                        type="radio"
                        name="mock-payment-outcome"
                        checked={mockPaymentOutcome === "APPROVE"}
                        onChange={() => setMockPaymentOutcome("APPROVE")}
                      />
                      Approved
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="mock-payment-outcome"
                        checked={mockPaymentOutcome === "DECLINE"}
                        onChange={() => setMockPaymentOutcome("DECLINE")}
                      />
                      Declined
                    </label>
                  </fieldset>
                  <button className="checkout-button btn btn-dark" disabled={paymentPending} type="submit">
                    {paymentPending ? "Processing mock payment…" : "Submit mock payment"}
                  </button>
                  <button
                    className="text-button"
                    onClick={() => setCartPanel("cart")}
                    type="button"
                  >
                    Back to bag
                  </button>
                </form>
              </div>
            ) : (
              <div className="panel-content">
                {completedOrder && (
                  <div className="order-success" role="status">
                    <span className="eyebrow">ORDER CONFIRMED</span>
                    <p>Thanks — your order is on its way to the next step.</p>
                    <span>Reference {completedOrder.id}</span>
                    {completedOrder.notificationStatus === "FAILED" && (
                      <small>Your order is confirmed, but its in-app update could not be loaded.</small>
                    )}
                    {completedOrder.cartStatus === "FAILED" && (
                      <small>Your order is confirmed, but the bag could not be cleared. Remove its items before placing another order.</small>
                    )}
                  </div>
                )}
                {ordersError && <p className="panel-error" role="alert">{ordersError}</p>}
                <section className="notification-list" aria-labelledby="notification-heading">
                  <h3 id="notification-heading">Updates</h3>
                  {notifications.length === 0 ? (
                    <p className="muted-copy">Order updates will appear here.</p>
                  ) : (
                    notifications.map((notification) => (
                      <article
                        className={notification.read ? "notification-item read" : "notification-item"}
                        key={notification.orderId}
                      >
                        <div>
                          <p>{notification.message}</p>
                          <time dateTime={notification.createdAt}>{formatDate(notification.createdAt)}</time>
                        </div>
                        {!notification.read && (
                          <button
                            className="text-button"
                            onClick={() => void markRead(notification)}
                            type="button"
                          >
                            Mark read
                          </button>
                        )}
                      </article>
                    ))
                  )}
                </section>
                <section className="order-list" aria-labelledby="order-history-heading">
                  <h3 id="order-history-heading">Order history</h3>
                  {ordersLoading ? (
                    <p className="muted-copy" role="status">Loading orders…</p>
                  ) : orders.length === 0 ? (
                    <p className="muted-copy">Your orders will appear here.</p>
                  ) : (
                    orders.map((order) => (
                      <article className="order-item" key={order.id}>
                        <div className="order-item-heading">
                          <div>
                            <strong>{formatPrice(order.total, order.currency)}</strong>
                            <time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time>
                          </div>
                          <span className={`order-status ${order.status.toLowerCase()}`}>
                            {order.status.replaceAll("_", " ")}
                          </span>
                        </div>
                        {order.paymentStatus && (
                          <p className={`payment-status ${order.paymentStatus.toLowerCase()}`}>
                            Payment: {order.paymentStatus.replaceAll("_", " ")}
                          </p>
                        )}
                        {order.status === "PENDING_PAYMENT" && (
                          <button
                            className="text-button"
                            onClick={() => {
                              setPaymentOrder(order);
                              setPaymentError(null);
                              setCartPanel("payment");
                              setPanelOpen(true);
                            }}
                            type="button"
                          >
                            Continue payment
                          </button>
                        )}
                        <ul>
                          {order.items.map((item, index) => (
                            <li key={`${order.id}-${item.productId}-${item.size}-${index}`}>
                              {item.quantity} × {item.name} · {item.size}
                            </li>
                          ))}
                        </ul>
                        {order.notificationStatus === "FAILED" && (
                          <p className="notification-warning">The order update could not be saved.</p>
                        )}
                      </article>
                    ))
                  )}
                </section>
              </div>
            )}
          </aside>
        </div>
      )}

      {quickViewProduct && (
        <Modal
          show
          onHide={() => setQuickViewProduct(null)}
          centered
          size="lg"
          aria-labelledby="quick-view-title"
          dialogClassName="quick-view-modal"
        >
          <Modal.Header closeButton>
            <div>
              <span className="eyebrow">A CLOSER LOOK</span>
              <Modal.Title id="quick-view-title">{quickViewProduct.name}</Modal.Title>
            </div>
          </Modal.Header>
          <Modal.Body>
            <div className="row g-4 align-items-center">
              <div className="col-md-6">
                <div
                  className="quick-view-image"
                  role="img"
                  aria-label={quickViewProduct.name}
                  style={{
                    backgroundImage: `url("${quickViewProduct.imageUrl}")`,
                  }}
                />
              </div>
              <div className="col-md-6">
                <span className="badge rounded-pill text-bg-light">{quickViewProduct.category}</span>
                <p className="quick-view-price">{formatPrice(quickViewProduct.price, quickViewProduct.currency)}</p>
                <p className="quick-view-description">{quickViewProduct.description}</p>
                <label className="form-label" htmlFor="quick-view-size">Choose a size</label>
                <select
                  className="form-select"
                  id="quick-view-size"
                  value={selectedSizes[quickViewProduct.id] ?? quickViewProduct.sizes[0] ?? ""}
                  onChange={(event) => setSelectedSizes((current) => ({
                    ...current,
                    [quickViewProduct.id]: event.target.value,
                  }))}
                >
                  {quickViewProduct.sizes.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
                <p className="quick-view-stock">
                  {quickViewProduct.stockQuantity > 0
                    ? `${quickViewProduct.stockQuantity} available`
                    : "Currently out of stock"}
                </p>
                <Button
                  className="w-100 quick-view-add"
                  variant="dark"
                  disabled={quickViewProduct.stockQuantity < 1}
                  onClick={() => {
                    const product = quickViewProduct;
                    setQuickViewProduct(null);
                    if (product) {
                      void addToBag(product);
                    }
                  }}
                >
                  {user ? "Add to bag" : "Sign in to add"}
                </Button>
              </div>
            </div>
          </Modal.Body>
        </Modal>
      )}

      <Modal
        show={authOpen}
        onHide={() => {
          setAuthOpen(false);
          setPendingAdd(null);
        }}
        centered
        scrollable
        size={authMode === "register" ? "lg" : undefined}
        aria-labelledby="auth-heading"
        dialogClassName="auth-modal"
      >
        <Modal.Header closeButton>
          <div>
            <span className="eyebrow">THREAD &amp; FORM</span>
            <Modal.Title as="h2" id="auth-heading" className="auth-modal-title">
              {authMode === "login" ? "Welcome back" : "Create your account"}
            </Modal.Title>
          </div>
        </Modal.Header>
        <Modal.Body>
            <form className="auth-form" onSubmit={(event) => void submitAuth(event)}>
              {authMode === "register" && (
                <div className="registration-fields">
                  <div className="registration-field">
                    <label htmlFor="auth-first-name">First name</label>
                    <input
                      id="auth-first-name"
                      className="form-control"
                      autoComplete="given-name"
                      maxLength={80}
                      required
                      value={registration.firstName}
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        firstName: event.target.value,
                      }))}
                    />
                  </div>
                  <div className="registration-field">
                    <label htmlFor="auth-last-name">Last name</label>
                    <input
                      id="auth-last-name"
                      className="form-control"
                      autoComplete="family-name"
                      maxLength={80}
                      required
                      value={registration.lastName}
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        lastName: event.target.value,
                      }))}
                    />
                  </div>
                  <div className="registration-field">
                    <label htmlFor="auth-phone">Phone</label>
                    <input
                      id="auth-phone"
                      className="form-control"
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      maxLength={20}
                      required
                      value={registration.phone}
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        phone: event.target.value,
                      }))}
                    />
                  </div>
                  <fieldset className="gender-options registration-field-wide">
                    <legend>Gender (optional)</legend>
                    <div className="gender-choices">
                      {(["Female", "Male", "Prefer not to say"] as const).map((gender) => (
                        <label key={gender}>
                          <input
                            type="radio"
                            name="auth-gender"
                            value={gender}
                            checked={registration.gender === gender}
                            onChange={() => setRegistration((current) => ({ ...current, gender }))}
                          />
                          {gender}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="registration-field registration-field-wide">
                    <label htmlFor="auth-profile-image">Profile photo (optional)</label>
                    <div className="registration-photo-row">
                      <span
                        aria-label="Profile photo preview"
                        className="profile-image-preview"
                        role={registration.profileImage ? "img" : undefined}
                        style={registration.profileImage
                          ? { backgroundImage: `url("${registration.profileImage}")` }
                          : undefined}
                      >
                        {!registration.profileImage && "TF"}
                      </span>
                      <input
                        accept="image/jpeg,image/png"
                        className="form-control"
                        id="auth-profile-image"
                        onChange={(event) => selectRegistrationImage(event.currentTarget.files?.[0], event.currentTarget)}
                        type="file"
                      />
                    </div>
                    <span className="field-note">JPEG or PNG, up to 1 MB. You can add or change this later.</span>
                  </div>
                  <div className="registration-field registration-field-wide">
                    <label htmlFor="auth-address-line-1">Address line 1</label>
                    <input
                      id="auth-address-line-1"
                      className="form-control"
                      autoComplete="address-line1"
                      maxLength={160}
                      required
                      value={registration.addressLine1}
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        addressLine1: event.target.value,
                      }))}
                    />
                  </div>
                  <div className="registration-field registration-field-wide">
                    <label htmlFor="auth-address-line-2">Address line 2 (optional)</label>
                    <input
                      id="auth-address-line-2"
                      className="form-control"
                      autoComplete="address-line2"
                      maxLength={160}
                      value={registration.addressLine2}
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        addressLine2: event.target.value,
                      }))}
                    />
                  </div>
                  <div className="registration-field">
                    <label htmlFor="auth-city">City</label>
                    <input
                      id="auth-city"
                      className="form-control"
                      autoComplete="address-level2"
                      maxLength={100}
                      required
                      value={registration.city}
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        city: event.target.value,
                      }))}
                    />
                  </div>
                  <div className="registration-field">
                    <label htmlFor="auth-state">State / union territory</label>
                    <select
                      id="auth-state"
                      className="form-select"
                      autoComplete="address-level1"
                      required
                      value={registration.state}
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        state: event.target.value,
                      }))}
                    >
                      <option value="" disabled>Select state / UT</option>
                      {INDIAN_STATES_AND_TERRITORIES.map((state) => (
                        <option key={state} value={state}>{state}</option>
                      ))}
                    </select>
                  </div>
                  <div className="registration-field">
                    <label htmlFor="auth-postal-code">Postal code</label>
                    <input
                      id="auth-postal-code"
                      className="form-control"
                      autoComplete="postal-code"
                      inputMode="numeric"
                      pattern="[1-9][0-9]{5}"
                      maxLength={6}
                      required
                      value={registration.postalCode}
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        postalCode: event.target.value,
                      }))}
                    />
                  </div>
                  <div className="registration-field">
                    <label htmlFor="auth-country">Country</label>
                    <input id="auth-country" className="form-control" value="India" readOnly />
                  </div>
                </div>
              )}
              {authMode === "register" && (
                <div className="terms-consent">
                  <div className="terms-consent-check">
                    <input
                      checked={registration.termsAccepted}
                      id="auth-terms-accepted"
                      onChange={(event) => setRegistration((current) => ({
                        ...current,
                        termsAccepted: event.target.checked,
                      }))}
                      required
                      type="checkbox"
                    />
                    <label htmlFor="auth-terms-accepted">I agree to the Terms and Conditions.</label>
                  </div>
                  <button className="text-button" onClick={() => setTermsOpen(true)} type="button">
                    Read the terms
                  </button>
                </div>
              )}
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                className="form-control"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                value={authEmail}
                onChange={(event) => setAuthEmail(event.target.value)}
              />
              <label htmlFor="auth-password">Password</label>
              <input
                id="auth-password"
                className="form-control"
                type="password"
                autoComplete={authMode === "login" ? "current-password" : "new-password"}
                minLength={8}
                maxLength={72}
                required
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
              />
              {authError && <p className="panel-error" role="alert">{authError}</p>}
              <button className="checkout-button btn btn-dark" disabled={authPending} type="submit">
                {authPending
                  ? "Please wait…"
                  : authMode === "login"
                    ? "Sign in"
                    : "Create account"}
              </button>
              <p className="auth-switch">
                {authMode === "login" ? "New here?" : "Already have an account?"}
                {" "}
                <button
                  className="text-button"
                  onClick={() => {
                    setAuthMode(authMode === "login" ? "register" : "login");
                    setAuthError(null);
                  }}
                  type="button"
                >
                  {authMode === "login" ? "Create an account" : "Sign in"}
                </button>
              </p>
              <p className="auth-guest-note">
                {pendingAdd
                  ? `Sign in or create an account to add ${pendingAdd.product.name} in size ${pendingAdd.size} to your bag.`
                  : "Sign in or create an account before adding products to your bag."}
              </p>
          </form>
        </Modal.Body>
      </Modal>
      <Modal
        centered
        onHide={() => setTermsOpen(false)}
        scrollable
        show={termsOpen}
        aria-labelledby="terms-heading"
        dialogClassName="terms-modal"
      >
        <Modal.Header closeButton>
          <div>
            <span className="eyebrow">THREAD &amp; FORM</span>
            <Modal.Title as="h2" id="terms-heading" className="auth-modal-title">
              Terms and Conditions
            </Modal.Title>
          </div>
        </Modal.Header>
        <Modal.Body>
          <p className="terms-disclaimer">These terms describe this learning and demo storefront; they are not a substitute for legal advice.</p>
          <ol className="terms-list">
            <li><strong>Account details.</strong> Provide accurate contact and delivery information and keep your sign-in credentials private.</li>
            <li><strong>Demo purchases.</strong> Orders and payments in this storefront are for testing only. No real payment is taken.</li>
            <li><strong>Profile photo.</strong> Profile photos are optional JPEG or PNG images up to 1 MB and are stored with your account so they can be displayed on your profile.</li>
            <li><strong>Responsible use.</strong> Use the storefront lawfully and do not upload content you do not have permission to use.</li>
          </ol>
          <button className="checkout-button btn btn-dark" onClick={() => setTermsOpen(false)} type="button">
            Close
          </button>
        </Modal.Body>
      </Modal>
    </main>
  );
}
