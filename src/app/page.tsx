"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";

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
  updateCartItem,
  type AuthUser,
  type Cart,
  type CartItem,
  type Notification,
  type Order,
  type Product,
} from "../lib/shop-api";

type Panel = "cart" | "orders";

const formatPrice = (price: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(price);

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(value));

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
  const [itemBusy, setItemBusy] = useState<string | null>(null);
  const [checkoutPending, setCheckoutPending] = useState(false);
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
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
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

    setCompletedOrder(order);
    setCartPanel("orders");
    setPanelOpen(true);
    try {
      setCart(await fetchCart(guestId, user !== null));
    } catch (requestError) {
      setCartError(errorMessage(requestError));
    }
    await loadOrders();
    setCheckoutPending(false);
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthPending(true);
    setAuthError(null);
    setAccountNotice(null);
    try {
      const response = authMode === "register"
        ? await registerAccount(authEmail, authPassword)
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
              <span className="account-email">{user.email}</span>
              <button className="orders-button" onClick={() => void signOut()} type="button">
                Sign out
              </button>
            </>
          ) : (
            <button
              className="orders-button"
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
          <button className="orders-button" onClick={() => void openOrders()} type="button">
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
            Bag <span>{cartLoading ? "…" : bagCount}</span>
          </button>
        </div>
      </header>
      {accountNotice && <p className="account-notice" role="status">{accountNotice}</p>}

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <span className="eyebrow">The everyday edit · 01</span>
          <h1 id="hero-title">A little more<br />room to be you.</h1>
          <p>Easy shapes. Considered details. Clothes that feel like your own from the very first wear.</p>
          <a className="button button-dark" href="#shop">Explore the collection <span aria-hidden="true">↗</span></a>
          <span className="hero-note">Designed to live in, not just look at.</span>
        </div>
        <div className="hero-image" role="img" aria-label="Model wearing a relaxed neutral outfit">
          <span className="image-caption">A softer kind of getting dressed</span>
        </div>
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
                className={selectedCategory === category ? "category active" : "category"}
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
          <div className="product-grid">
            {visibleProducts.map((product, index) => {
              const selectedSize = selectedSizes[product.id] ?? product.sizes[0] ?? "";
              const isInBag = cart?.items.some(
                (item) => item.productId === product.id && item.size === selectedSize,
              ) ?? false;
              return (
                <article className="product-card" key={product.id}>
                  <div
                    className={`product-image product-image-${index % 4}`}
                    role="img"
                    aria-label={product.name}
                    style={{
                      backgroundImage: `linear-gradient(180deg, transparent 55%, rgba(22, 27, 24, .26)), url("${product.imageUrl}")`,
                    }}
                  >
                    {index === 0 && <span className="product-tag">Everyday favorite</span>}
                    <span className="image-number">0{index + 1}</span>
                  </div>
                  <div className="product-info">
                    <div className="product-meta">
                      <span>{product.category}</span>
                      <span>{formatPrice(product.price, product.currency)}</span>
                    </div>
                    <h3>{product.name}</h3>
                    <p>{product.description}</p>
                    <div className="product-bottom">
                      <label className="size-picker">
                        <span className="sr-only">Choose size for {product.name}</span>
                        <select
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
                        className={isInBag ? "add-button added" : "add-button"}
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
                <h2>{cartPanel === "cart" ? "Your bag" : "Your orders"}</h2>
              </div>
              <button
                className="panel-close"
                onClick={() => setPanelOpen(false)}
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
                      <p className="mock-payment-note">Demo checkout uses mock payment only. No charges are made.</p>
                      <button
                        className="checkout-button"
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
                    <p>Your bag is taking a breather.</p>
                    <button className="text-button" onClick={() => setPanelOpen(false)} type="button">
                      Continue shopping
                    </button>
                  </div>
                )}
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

      {authOpen && (
        <div className="auth-backdrop">
          <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-heading">
            <div className="auth-heading">
              <div>
                <span className="eyebrow">THREAD &amp; FORM</span>
                <h2 id="auth-heading">{authMode === "login" ? "Welcome back" : "Create your account"}</h2>
              </div>
              <button
                className="panel-close"
                onClick={() => {
                  setAuthOpen(false);
                  setPendingAdd(null);
                }}
                type="button"
                aria-label="Close sign-in"
              >
                ×
              </button>
            </div>
            <form className="auth-form" onSubmit={(event) => void submitAuth(event)}>
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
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
                type="password"
                autoComplete={authMode === "login" ? "current-password" : "new-password"}
                minLength={8}
                maxLength={72}
                required
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
              />
              {authError && <p className="panel-error" role="alert">{authError}</p>}
              <button className="checkout-button" disabled={authPending} type="submit">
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
          </section>
        </div>
      )}
    </main>
  );
}
