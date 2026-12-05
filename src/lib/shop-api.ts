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

export type Order = {
  id: string;
  guestId: string;
  items: OrderItem[];
  total: number;
  currency: string;
  status: string;
  paymentTransactionId: string | null;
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

const guestIdKey = "threadform.guest-id";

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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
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
    throw new Error(message);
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

export function fetchCart(guestId: string) {
  return request<Cart>(`/api/cart/${encodeURIComponent(guestId)}`);
}

export function addCartItem(guestId: string, productId: string, size: string) {
  return request<Cart>(`/api/cart/${encodeURIComponent(guestId)}/items`, {
    method: "POST",
    body: JSON.stringify({ productId, size }),
  });
}

export function updateCartItem(guestId: string, itemId: string, quantity: number) {
  return request<Cart>(
    `/api/cart/${encodeURIComponent(guestId)}/items/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    },
  );
}

export function removeCartItem(guestId: string, itemId: string) {
  return request<Cart>(
    `/api/cart/${encodeURIComponent(guestId)}/items/${encodeURIComponent(itemId)}`,
    { method: "DELETE" },
  );
}

export function checkout(guestId: string, checkoutId: string) {
  return request<Order>("/api/orders", {
    method: "POST",
    body: JSON.stringify({ guestId, checkoutId }),
  });
}

export function fetchOrders(guestId: string) {
  return request<Order[]>(`/api/orders/${encodeURIComponent(guestId)}`);
}

export function fetchNotifications(guestId: string) {
  return request<Notification[]>(`/api/notifications/${encodeURIComponent(guestId)}`);
}

export function markNotificationRead(guestId: string, orderId: string) {
  return request<Notification>(
    `/api/notifications/${encodeURIComponent(guestId)}/${encodeURIComponent(orderId)}/read`,
    { method: "PUT" },
  );
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
