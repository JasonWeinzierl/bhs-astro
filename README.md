# bhs-astro

Belton Historical Society website built on Astro

## Getting Started

```sh
corepack enable
yarn install
```

Use Node.js 22 because that's what Azure Static Web Apps supports.

## Development

When starting the dev server, use background mode:

```sh
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

Blog search works only on a built site: run `yarn build`, then `yarn preview`.

The contact form shows an error locally, because its API (`packages/bhs-api`) runs only on Azure Static Web Apps.

## Infrastructure

The infrastructure for this app is managed in: <https://github.com/JasonWeinzierl/belton-historical-society-infrastructure>
