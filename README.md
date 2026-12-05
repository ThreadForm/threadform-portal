# Storefront

Standalone Next.js repository for the Thread & Form clothing storefront.

## Local development

Prerequisite: Node.js 20.9+.

```powershell
npm.cmd ci
npm.cmd run dev
```

The storefront requests products and shopping APIs through the API Gateway at
`http://localhost:8081` by default. Products can be browsed while signed out,
but adding an item requires email/password registration or sign-in. The
selected item is added after authentication; the product button and bag count
confirm the update. Any existing guest bag is merged into the account bag. The
short-lived JWT is kept in session storage.
Signed-in cart, checkout, order-history, and notification requests use
account-specific API routes; guest routes remain available when signed out.

Checkout uses a mock payment service only. No card details are collected and
no real charges are made. To use a different gateway, copy `.env.example` to
`.env.local` and set `API_GATEWAY_URL`. `CATALOG_API_URL` is still accepted as a
compatibility fallback. When checked out on its own, set that variable to the
URL of a running gateway. The Gateway and Auth service must share the same
`JWT_SECRET`.

## Checks

```powershell
npm.cmd run lint
npm.cmd run build
```

For the full local workspace startup sequence, see the workspace README one
directory above this repository.
