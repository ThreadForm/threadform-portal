export type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  currency: string;
  imageUrl: string;
  description: string;
  sizes: string[];
  stockQuantity: number;
};

export type CartItem = {
  id: string;
  productId: string;
  name: string;
  price: number;
  currency: string;
  imageUrl: string;
  size: string;
  quantity: number;
};

export type Cart = {
  guestId: string;
  items: CartItem[];
  updatedAt: string;
};

export type OrderItem = Omit<CartItem, "id">;

export type MockPaymentOutcome = "APPROVE" | "DECLINE";
export type MockPaymentCardBrand = "VISA" | "MASTERCARD" | "AMEX" | "DISCOVER" | "OTHER";

export type MockPaymentSubmission = {
  mockOutcome: MockPaymentOutcome;
  cardBrand: MockPaymentCardBrand;
  lastFour: string;
  expiryMonth: number;
  expiryYear: number;
};

export type Order = {
  id: string;
  guestId: string;
  items: OrderItem[];
  total: number;
  currency: string;
  status: string;
  paymentTransactionId: string | null;
  paymentStatus: string | null;
  notificationStatus: string;
  cartStatus: string;
  createdAt: string;
};

export type Notification = {
  orderId: string;
  guestId: string;
  message: string;
  read: boolean;
  createdAt: string;
};

export type AuthUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  gender: RegistrationGender | null;
  address: ShippingAddress | null;
  profileImage: string | null;
};

export type UpdateProfileRequest = {
  firstName: string;
  lastName: string;
  phone: string;
  gender: RegistrationGender | null;
  address: ShippingAddress;
  profileImage: string | null;
};

export type ShippingAddress = {
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};

export type RegistrationGender = "Female" | "Male" | "Prefer not to say";

export type RegisterAccountRequest = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
  gender?: RegistrationGender;
  address: ShippingAddress;
  profileImage: string | null;
  termsAccepted: boolean;
};

export type AuthResponse = {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: AuthUser;
};

const guestIdKey = "threadform.guest-id";
const accessTokenKey = "threadform.access-token";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

function isProduct(value: unknown): value is Product {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "category" in value &&
    typeof value.category === "string" &&
    "price" in value &&
    typeof value.price === "number" &&
    Number.isFinite(value.price) &&
    "currency" in value &&
    typeof value.currency === "string" &&
    "imageUrl" in value &&
    typeof value.imageUrl === "string" &&
    "description" in value &&
    typeof value.description === "string" &&
    "sizes" in value &&
    Array.isArray(value.sizes) &&
    value.sizes.every((size: unknown) => typeof size === "string") &&
    "stockQuantity" in value &&
    typeof value.stockQuantity === "number" &&
    Number.isInteger(value.stockQuantity) &&
    value.stockQuantity >= 0
  );
}

export function getGuestId() {
  const savedId = window.localStorage.getItem(guestIdKey);
  if (savedId) {
    return savedId;
  }
  const guestId = window.crypto.randomUUID();
  window.localStorage.setItem(guestIdKey, guestId);
  return guestId;
}

async function request<T>(path: string, init?: RequestInit, includeAccessToken = true): Promise<T> {
  const headers = new Headers(init?.headers);
  const accessToken = includeAccessToken ? window.sessionStorage.getItem(accessTokenKey) : null;
  if (accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(path, { ...init, headers });
  const body = await response.text();
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    if (body) {
      try {
        const payload: unknown = JSON.parse(body);
        if (typeof payload === "object" && payload !== null && "detail" in payload &&
            typeof payload.detail === "string") {
          message = payload.detail;
        } else if (typeof payload === "object" && payload !== null && "message" in payload &&
            typeof payload.message === "string") {
          message = payload.message;
        } else {
          message = body;
        }
      } catch {
        message = body;
      }
    }
    throw new ApiError(message, response.status);
  }
  if (response.status === 204 || body.length === 0) {
    return undefined as T;
  }
  return JSON.parse(body) as T;
}

export async function fetchProducts(signal?: AbortSignal): Promise<Product[]> {
  const payload = await request<unknown>("/api/catalog/products", { signal });
  if (!Array.isArray(payload)) {
    throw new Error("The catalog returned an unexpected response.");
  }
  return payload.map((value: unknown) => {
    if (!isProduct(value)) {
      throw new Error("The catalog returned an invalid product.");
    }
    return value;
  });
}

function cartPath(ownerId: string, account: boolean) {
  const basePath = account ? "/api/account/cart" : "/api/cart";
  return `${basePath}/${encodeURIComponent(ownerId)}`;
}

export function fetchCart(ownerId: string, account = false) {
  return request<Cart>(cartPath(ownerId, account));
}

export function mergeGuestCart(accountId: string, guestId: string) {
  return request<Cart>(`${cartPath(accountId, true)}/merge`, {
    method: "POST",
    body: JSON.stringify({ guestId }),
  });
}

export function addCartItem(ownerId: string, productId: string, size: string, account = false) {
  return request<Cart>(`${cartPath(ownerId, account)}/items`, {
    method: "POST",
    body: JSON.stringify({ productId, size }),
  });
}

export function updateCartItem(ownerId: string, itemId: string, quantity: number, account = false) {
  return request<Cart>(
    `${cartPath(ownerId, account)}/items/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    },
  );
}

export function removeCartItem(ownerId: string, itemId: string, account = false) {
  return request<Cart>(
    `${cartPath(ownerId, account)}/items/${encodeURIComponent(itemId)}`,
    { method: "DELETE" },
  );
}

export function checkout(ownerId: string, checkoutId: string, account = false) {
  const basePath = account ? "/api/account/orders" : "/api/orders";
  return request<Order>(`${basePath}/${encodeURIComponent(ownerId)}`, {
    method: "POST",
    body: JSON.stringify({ checkoutId }),
  });
}

export function submitMockPayment(
  ownerId: string,
  orderId: string,
  payment: MockPaymentSubmission,
  account = false,
) {
  const basePath = account ? "/api/account/orders" : "/api/orders";
  return request<Order>(
    `${basePath}/${encodeURIComponent(ownerId)}/${encodeURIComponent(orderId)}/payment`,
    { method: "POST", body: JSON.stringify(payment) },
  );
}

export function fetchOrders(ownerId: string, account = false) {
  const basePath = account ? "/api/account/orders" : "/api/orders";
  return request<Order[]>(`${basePath}/${encodeURIComponent(ownerId)}`);
}

export function fetchNotifications(ownerId: string, account = false) {
  const basePath = account ? "/api/account/notifications" : "/api/notifications";
  return request<Notification[]>(`${basePath}/${encodeURIComponent(ownerId)}`);
}

export function markNotificationRead(ownerId: string, orderId: string, account = false) {
  const basePath = account ? "/api/account/notifications" : "/api/notifications";
  return request<Notification>(
    `${basePath}/${encodeURIComponent(ownerId)}/${encodeURIComponent(orderId)}/read`,
    { method: "PUT" },
  );
}

export function registerAccount(registration: RegisterAccountRequest) {
  return request<AuthResponse>(
    "/api/auth/register",
    { method: "POST", body: JSON.stringify(registration) },
    false,
  );
}

export function loginAccount(email: string, password: string) {
  return request<AuthResponse>(
    "/api/auth/login",
    { method: "POST", body: JSON.stringify({ email, password }) },
    false,
  );
}

export function fetchCurrentUser() {
  return request<AuthUser>("/api/auth/me");
}

export function updateCurrentUser(profile: UpdateProfileRequest) {
  return request<AuthUser>("/api/auth/me", {
    method: "PUT",
    body: JSON.stringify(profile),
  });
}

export function saveAccessToken(accessToken: string) {
  window.sessionStorage.setItem(accessTokenKey, accessToken);
}

export function hasAccessToken() {
  return window.sessionStorage.getItem(accessTokenKey) !== null;
}

export function clearAccessToken() {
  window.sessionStorage.removeItem(accessTokenKey);
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
