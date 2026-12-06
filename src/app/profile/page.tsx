"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import {
  ApiError,
  clearAccessToken,
  errorMessage,
  fetchCurrentUser,
  fetchOrders,
  getGuestId,
  hasAccessToken,
  loginAccount,
  mergeGuestCart,
  saveAccessToken,
  updateCurrentUser,
  type AuthUser,
  type Order,
  type RegistrationGender,
  type ShippingAddress,
} from "../../lib/shop-api";
import { INDIAN_STATES_AND_TERRITORIES } from "../../lib/india-states";

type ProfileForm = {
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
};

const MAX_PROFILE_IMAGE_BYTES = 1_048_576;

const emptyProfile: ProfileForm = {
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
};

function profileFormFromUser(user: AuthUser): ProfileForm {
  return {
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    phone: user.phone ?? "",
    gender: user.gender ?? "",
    addressLine1: user.address?.addressLine1 ?? "",
    addressLine2: user.address?.addressLine2 ?? "",
    city: user.address?.city ?? "",
    state: user.address?.state ?? "",
    postalCode: user.address?.postalCode ?? "",
    profileImage: user.profileImage,
  };
}

function profileInitials(user: AuthUser) {
  return `${user.firstName?.trim().charAt(0) ?? ""}${user.lastName?.trim().charAt(0) ?? ""}`.toUpperCase() || "TF";
}

function formatPrice(price: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(price);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(value));
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<AuthUser | null>(null);
  const [profileForm, setProfileForm] = useState<ProfileForm>(emptyProfile);
  const [orders, setOrders] = useState<Order[]>([]);
  const [profileLoading, setProfileLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profilePending, setProfilePending] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);

  const loadOrders = useCallback(async (accountId: string) => {
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      setOrders(await fetchOrders(accountId, true));
    } catch (requestError) {
      setOrdersError(errorMessage(requestError));
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError(null);
    if (!hasAccessToken()) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }
    try {
      const currentUser = await fetchCurrentUser();
      setProfile(currentUser);
      setProfileForm(profileFormFromUser(currentUser));
      await loadOrders(currentUser.id);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 401) {
        clearAccessToken();
        setProfileError("Your sign-in has expired. Please sign in again.");
      } else {
        setProfileError(errorMessage(requestError));
      }
    } finally {
      setProfileLoading(false);
    }
  }, [loadOrders]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadProfile(), 0);
    return () => window.clearTimeout(timer);
  }, [loadProfile]);

  function updateField<K extends keyof ProfileForm>(field: K, value: ProfileForm[K]) {
    setProfileForm((current) => ({ ...current, [field]: value }));
  }

  function selectProfileImage(file: File | undefined, input: HTMLInputElement) {
    if (!file) {
      return;
    }
    if (file.type !== "image/jpeg" && file.type !== "image/png") {
      setProfileError("Choose a JPEG or PNG image.");
      input.value = "";
      return;
    }
    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setProfileError("Profile images must be 1 MB or smaller.");
      input.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const imageData = reader.result;
      if (typeof imageData === "string") {
        updateField("profileImage", imageData);
        setProfileError(null);
      } else {
        setProfileError("The selected profile image could not be read.");
      }
    };
    reader.onerror = () => setProfileError("The selected profile image could not be read.");
    reader.readAsDataURL(file);
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginPending(true);
    setLoginError(null);
    setLoginNotice(null);
    setProfileError(null);
    setProfileNotice(null);
    try {
      const response = await loginAccount(email, password);
      saveAccessToken(response.accessToken);
      setProfile(response.user);
      setProfileForm(profileFormFromUser(response.user));
      setPassword("");
      try {
        await mergeGuestCart(response.user.id, getGuestId());
      } catch (mergeError) {
        setLoginNotice(`Signed in, but your guest bag could not be merged: ${errorMessage(mergeError)}`);
      }
      await loadOrders(response.user.id);
    } catch (requestError) {
      setLoginError(errorMessage(requestError));
    } finally {
      setLoginPending(false);
    }
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) {
      return;
    }
    setProfilePending(true);
    setProfileError(null);
    setProfileNotice(null);
    setLoginNotice(null);
    const address: ShippingAddress = {
      addressLine1: profileForm.addressLine1,
      addressLine2: profileForm.addressLine2 || null,
      city: profileForm.city,
      state: profileForm.state,
      postalCode: profileForm.postalCode,
      country: "India",
    };
    try {
      const updated = await updateCurrentUser({
        firstName: profileForm.firstName,
        lastName: profileForm.lastName,
        phone: profileForm.phone,
        gender: profileForm.gender || null,
        address,
        profileImage: profileForm.profileImage,
      });
      setProfile(updated);
      setProfileForm(profileFormFromUser(updated));
      setProfileNotice("Your profile has been updated.");
    } catch (requestError) {
      setProfileError(errorMessage(requestError));
    } finally {
      setProfilePending(false);
    }
  }

  function signOut() {
    clearAccessToken();
    setProfile(null);
    setProfileForm(emptyProfile);
    setOrders([]);
    setOrdersError(null);
    setProfileError(null);
    setProfileNotice(null);
    setLoginNotice(null);
  }

  return (
    <main className="account-page">
      <div className="announcement">
        Thoughtful pieces, made for the everyday
        <span aria-hidden="true"> · </span>
        Complimentary shipping over $100
      </div>
      <header className="site-header profile-header">
        <Link className="wordmark" href="/" aria-label="Thread and Form home">
          thread<span>&</span>form
        </Link>
        <nav className="profile-navigation" aria-label="Account navigation">
          {profile && <a href="#order-history">Order history</a>}
        </nav>
        {profile && (
          <button className="orders-button btn btn-sm btn-outline-secondary" onClick={signOut} type="button">
            Sign out
          </button>
        )}
      </header>

      <section className="profile-intro">
        <p className="eyebrow">YOUR THREAD &amp; FORM ACCOUNT</p>
        <div className="profile-intro-heading">
          {profile && (
            <span
              aria-label={`${profile.firstName} ${profile.lastName} profile photo`}
              className="profile-page-avatar"
              role="img"
              style={profile.profileImage ? { backgroundImage: `url("${profile.profileImage}")` } : undefined}
            >
              {!profile.profileImage && profileInitials(profile)}
            </span>
          )}
          <h1>{profile ? `Welcome back, ${profile.firstName}.` : "Your account"}</h1>
        </div>
        <p>Keep your details up to date and find your orders in one place.</p>
      </section>

      {profileLoading ? (
        <p className="profile-loading" role="status">Loading your account…</p>
      ) : profile ? (
        <div className="profile-content">
          <section className="profile-card" aria-labelledby="profile-details-title">
            <div className="profile-section-heading">
              <div>
                <p className="eyebrow">ACCOUNT DETAILS</p>
                <h2 id="profile-details-title">Your profile</h2>
              </div>
              <span className="profile-email">{profile.email}</span>
            </div>
            <p className="profile-readonly-note">Email is used to sign in and can’t be changed here.</p>
            {profileError && <p className="profile-alert error" role="alert">{profileError}</p>}
            {profileNotice && <p className="profile-alert success" role="status">{profileNotice}</p>}
            {loginNotice && <p className="profile-alert warning" role="status">{loginNotice}</p>}
            <form className="profile-form" onSubmit={(event) => void submitProfile(event)}>
              <div className="row g-3">
                <div className="col-12">
                  <label className="form-label" htmlFor="profile-image">Profile photo</label>
                  <div className="profile-image-upload">
                    <span
                      aria-label={profileForm.profileImage ? "Profile photo preview" : "Default profile avatar"}
                      className="profile-page-avatar profile-edit-avatar"
                      role="img"
                      style={profileForm.profileImage
                        ? { backgroundImage: `url("${profileForm.profileImage}")` }
                        : undefined}
                    >
                      {!profileForm.profileImage && profileInitials(profile)}
                    </span>
                    <input
                      accept="image/jpeg,image/png"
                      className="form-control"
                      id="profile-image"
                      onChange={(event) => selectProfileImage(event.currentTarget.files?.[0], event.currentTarget)}
                      type="file"
                    />
                  </div>
                  <p className="field-note">JPEG or PNG, up to 1 MB. Changes are saved with your profile.</p>
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="profile-first-name">First name</label>
                  <input
                    autoComplete="given-name"
                    className="form-control"
                    id="profile-first-name"
                    maxLength={80}
                    onChange={(event) => updateField("firstName", event.target.value)}
                    required
                    value={profileForm.firstName}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="profile-last-name">Last name</label>
                  <input
                    autoComplete="family-name"
                    className="form-control"
                    id="profile-last-name"
                    maxLength={80}
                    onChange={(event) => updateField("lastName", event.target.value)}
                    required
                    value={profileForm.lastName}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="profile-phone">Phone</label>
                  <input
                    autoComplete="tel"
                    className="form-control"
                    id="profile-phone"
                    inputMode="tel"
                    maxLength={20}
                    onChange={(event) => updateField("phone", event.target.value)}
                    required
                    value={profileForm.phone}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="profile-gender">Gender</label>
                  <select
                    className="form-select"
                    id="profile-gender"
                    onChange={(event) => {
                      const value = event.target.value;
                      if (value === "" || value === "Female" || value === "Male" || value === "Prefer not to say") {
                        updateField("gender", value);
                      }
                    }}
                    value={profileForm.gender}
                  >
                    <option value="">Prefer not to specify</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
                <div className="col-12">
                  <label className="form-label" htmlFor="profile-address-line-1">Address line 1</label>
                  <input
                    autoComplete="address-line1"
                    className="form-control"
                    id="profile-address-line-1"
                    maxLength={160}
                    onChange={(event) => updateField("addressLine1", event.target.value)}
                    required
                    value={profileForm.addressLine1}
                  />
                </div>
                <div className="col-12">
                  <label className="form-label" htmlFor="profile-address-line-2">Address line 2 (optional)</label>
                  <input
                    autoComplete="address-line2"
                    className="form-control"
                    id="profile-address-line-2"
                    maxLength={160}
                    onChange={(event) => updateField("addressLine2", event.target.value)}
                    value={profileForm.addressLine2}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="profile-city">City</label>
                  <input
                    autoComplete="address-level2"
                    className="form-control"
                    id="profile-city"
                    maxLength={100}
                    onChange={(event) => updateField("city", event.target.value)}
                    required
                    value={profileForm.city}
                  />
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="profile-state">State / union territory</label>
                  <select
                    autoComplete="address-level1"
                    className="form-select"
                    id="profile-state"
                    onChange={(event) => updateField("state", event.target.value)}
                    required
                    value={profileForm.state}
                  >
                    <option value="">Select a state or union territory</option>
                    {INDIAN_STATES_AND_TERRITORIES.map((state) => (
                      <option key={state} value={state}>{state}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label" htmlFor="profile-postal-code">Postal code</label>
                  <input
                    autoComplete="postal-code"
                    className="form-control"
                    id="profile-postal-code"
                    maxLength={6}
                    pattern="[1-9][0-9]{5}"
                    onChange={(event) => updateField("postalCode", event.target.value)}
                    required
                    value={profileForm.postalCode}
                  />
                </div>
                <div className="col-12 profile-form-actions">
                  <button className="btn btn-success" disabled={profilePending} type="submit">
                    {profilePending ? "Saving…" : "Save profile"}
                  </button>
                </div>
              </div>
            </form>
          </section>

          <section className="profile-card profile-orders" id="order-history" aria-labelledby="order-history-title">
            <div className="profile-section-heading">
              <div>
                <p className="eyebrow">PAST PURCHASES</p>
                <h2 id="order-history-title">Order history</h2>
              </div>
              <button
                className="btn btn-outline-secondary btn-sm"
                disabled={ordersLoading}
                onClick={() => void loadOrders(profile.id)}
                type="button"
              >
                {ordersLoading ? "Refreshing…" : "Refresh"}
              </button>
            </div>
            {ordersError && <p className="profile-alert error" role="alert">{ordersError}</p>}
            {ordersLoading ? (
              <p className="profile-empty" role="status">Loading your orders…</p>
            ) : ordersError ? (
              <div className="profile-empty">
                <p>We couldn’t load your order history.</p>
                <button className="btn btn-outline-secondary btn-sm" onClick={() => void loadOrders(profile.id)} type="button">
                  Try again
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="profile-empty">
                <p>You haven’t placed an order yet.</p>
                <Link className="btn btn-outline-secondary btn-sm" href="/">Explore the collection</Link>
              </div>
            ) : (
              <div className="profile-order-list">
                {orders.map((order) => (
                  <article className="profile-order" key={order.id}>
                    <div className="profile-order-heading">
                      <div>
                        <strong>{formatPrice(order.total, order.currency)}</strong>
                        <time dateTime={order.createdAt}>{formatDate(order.createdAt)}</time>
                      </div>
                      <span className={`profile-order-status ${order.status.toLowerCase()}`}>
                        {order.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    {order.paymentStatus && (
                      <p className="profile-payment-status">
                        Payment: {order.paymentStatus.replaceAll("_", " ")}
                      </p>
                    )}
                    <ul>
                      {order.items.map((item, index) => (
                        <li key={`${order.id}-${item.productId}-${item.size}-${index}`}>
                          {item.quantity} × {item.name} · {item.size}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="profile-login profile-card" aria-labelledby="profile-login-title">
          <p className="eyebrow">MEMBER SIGN IN</p>
          <h2 id="profile-login-title">Sign in to your account</h2>
          {profileError && <p className="profile-alert error" role="alert">{profileError}</p>}
          {loginError && <p className="profile-alert error" role="alert">{loginError}</p>}
          {loginNotice && <p className="profile-alert warning" role="status">{loginNotice}</p>}
          <form className="profile-login-form" onSubmit={(event) => void submitLogin(event)}>
            <div>
              <label className="form-label" htmlFor="profile-login-email">Email</label>
              <input
                autoComplete="email"
                className="form-control"
                id="profile-login-email"
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </div>
            <div>
              <label className="form-label" htmlFor="profile-login-password">Password</label>
              <input
                autoComplete="current-password"
                className="form-control"
                id="profile-login-password"
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </div>
            <button className="btn btn-success" disabled={loginPending} type="submit">
              {loginPending ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <p className="profile-login-note">
            New here? <Link href="/">Create an account from the storefront.</Link>
          </p>
        </section>
      )}

      <footer className="profile-footer">
        <Link href="/">← Back to the storefront</Link>
      </footer>
    </main>
  );
}
