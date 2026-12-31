# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
npm run dev        # Start dev server at http://localhost:8080
npm run build      # Production build
npm run preview    # Preview production build locally
npm run lint       # Run ESLint
```

There are no automated tests in this project.

## Architecture

**React 18 + Vite + TypeScript SPA** deployed on Netlify, with Supabase as the backend (PostgreSQL + Auth).

### Data flow

All Supabase query functions live in `src/data/faqs.ts` and are called directly from pages/components in `useEffect`. Rows pass through `normalizeFAQ`, which fills in columns that are nullable in the database. There is no API layer — the frontend talks to Supabase directly using the client at `src/integrations/supabase/client.ts`. Types for the database schema are auto-generated in `src/integrations/supabase/types.ts`.

### Auth

`src/hooks/useAuth.tsx` provides an `AuthProvider` and `useAuth` hook wrapping Supabase Auth. Admin users must be manually created in the Supabase dashboard (Authentication → Users). There is no self-registration flow for admins — `signUp` is intentionally not exposed. The `useAuth` hook must be used inside `AuthProvider` (already set up in `App.tsx`).

Admin routes (`/admin`, `/admin/faq/new`, `/admin/faq/edit/:slug`) are wrapped by a `ProtectedRoute` component in `App.tsx` that redirects unauthenticated users to `/admin/login` before any page content or data fetching occurs.

### Routing

Routes are defined in `src/App.tsx`:
- `/` — Homepage (featured FAQs + categories)
- `/search` — Full-text search results
- `/faq/:slug` — Individual FAQ detail page
- `/admin/login` — Admin login
- `/admin` — Admin dashboard (manage FAQs)
- `/admin/faq/new` and `/admin/faq/edit/:slug` — FAQ editor

The FAQ detail and admin pages are lazy-loaded so the homepage and search don't download the Markdown renderer or admin UI. `posthog-js` is also loaded on demand, in `src/lib/analytics.ts`.

The `Footer` is hidden on all `/admin/*` routes.

### UI components

`src/components/ui/` contains shadcn/ui primitives — do not edit these manually; regenerate via the shadcn CLI if updates are needed. Only the primitives in use are kept; add others with `npx shadcn@latest add <name>`. Custom app components are directly in `src/components/`.

### Netlify functions

- `netlify/functions/ping.ts` (`/api/ping`) runs a small Supabase query so the project isn't paused for inactivity. It has no schedule of its own; the `ping-jomtesla` GitHub workflow in `azwandi/web-pinger` calls the site.
- `netlify/functions/sitemap.ts` (`/sitemap.xml`) builds the sitemap from published FAQs.

### Deployment

Netlify deploys every push to `main` and installs with bun. After changing dependencies, update `bun.lockb` (`bun install --lockfile-only`) as well as `package-lock.json`.

## Environment variables

Copy `.env.example` to `.env`:

```
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-key-here
VITE_POSTHOG_KEY=your-posthog-project-api-key   # optional, production builds only
VITE_POSTHOG_HOST=https://us.i.posthog.com
```

The Supabase values are found in the Supabase project under **Settings → API**.

## Database

The `faqs` table has row-level security: public users can read `is_published = true` rows; only admin users can write. Key columns: `slug` (unique URL key), `tags` (TEXT[]), `affected_models` (TEXT[]), `category` (one of 8 fixed values in `faqCategories` exported from `src/data/faqs.ts`), `competitor_info` (JSONB), `featured` (boolean).

Write access is restricted to rows in the `admin_users` table (checked via the `is_admin()` RLS function). After creating a new Supabase auth user, you must also insert their UUID into `admin_users`:

```sql
INSERT INTO public.admin_users (user_id) VALUES ('<auth-user-uuid>');
```

## Logging

Use `logError` from `src/lib/logger.ts` instead of `console.error` throughout the codebase. It silently no-ops in production builds to avoid leaking internal Supabase error details (table names, constraint names, policy names) to the browser console.
