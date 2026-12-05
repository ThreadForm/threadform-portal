# Storefront

Standalone Next.js repository for the Thread & Form clothing storefront.

## Local development

Prerequisite: Node.js 20.9+.

```powershell
npm.cmd ci
npm.cmd run dev
```

The storefront requests products and guest shopping APIs through the API
Gateway at `http://localhost:8081` by default. It supports a persistent guest
bag, checkout, order history, and in-app order updates. A guest UUID is stored
in browser local storage; authentication is not part of this flow.

Checkout uses a mock payment service only. No card details are collected and
no real charges are made. To use a different gateway, copy `.env.example` to
`.env.local` and set `API_GATEWAY_URL`. `CATALOG_API_URL` is still accepted as a
compatibility fallback. When checked out on its own, set that variable to the
URL of a running gateway.

## Checks

```powershell
npm.cmd run lint
npm.cmd run build
```

For the full local workspace startup sequence, see the workspace README one
directory above this repository.
