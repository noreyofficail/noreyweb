# Norey website

The public website of the Norey Wedding Podcast: home page with the 3D studio, packages, how it works, who sits down, planners, questions and the booking form.

It has no database. Text, packages, photos and the booking calendar come from the [Norey API](https://github.com/noreyofficail/backend); the booking form posts through this site's own `/api/bookings`, which passes it to the API.

Stack: Next.js 16 (App Router), React 19, three.js for the studio.

## Local development

Start the API first (see its README), then:

```bash
cp .env.example .env.local        # API_URL, and the same WEB_PROXY_SECRET as the API
npm ci
npm run dev -- -p 3300            # http://127.0.0.1:3300
```

Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.

## How data stays fresh

Pages cache the API's data in memory until `POST /api/revalidate` (with `Authorization: Bearer REVALIDATE_SECRET`) asks them to refresh, or for at most 30 days. The admin will call it after edits. While the website keeps running, an API outage doesn't affect pages that are already cached. After a restart or deploy the cache is empty, so the API must be up.

## Deploying

See the API repo's `deploy/aletcloud-apps.md`. All settings are read at run time. The Dockerfile builds a standalone server; buildpack hosts run `npm run build` and `npm start`.

## 3D studio

The studio's models and textures are in `public/stage/` and are fetched with `?v=STAGE_VERSION` (`src/components/site/stage/assets.ts`). Bump that version whenever the files change. `scripts/stage-stills.mjs` regenerates the still pictures shown instead of the 3D scene on devices that can't draw it, or that turn out too slow.
