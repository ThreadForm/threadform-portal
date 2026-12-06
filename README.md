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
The `/profile` page lets signed-in customers view account order history and
update their contact and shipping details. Sign-in email is displayed as
read-only. Customers can upload an optional JPEG or PNG profile photo up to
1 MB; it is saved with the account and displayed in the storefront and profile.
Registration requires acceptance of the demo Terms and Conditions.

The storefront uses Bootstrap 5 and React-Bootstrap for responsive layouts,
the featured carousel, product quick-view, and sign-in/register modals.

Checkout creates a pending order before the mock payment step. The UI accepts
fictional card details; the full card number, cardholder name, and CVV stay in
the browser and are never sent to or stored by the backend. Only the simulated
result and masked card metadata are submitted. No real charges are made.

To use a different gateway, copy `.env.example` to `.env.local` and set
`API_GATEWAY_URL`. `CATALOG_API_URL` is still accepted as a compatibility
fallback. When checked out on its own, set that variable to the URL of a
running gateway. The Gateway and Auth service must share the same `JWT_SECRET`.

## Checks

```powershell
npm.cmd run lint
npm.cmd run build
```

For the full local workspace startup sequence, see the workspace README one
directory above this repository.
