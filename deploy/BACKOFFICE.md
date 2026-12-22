# Unified web dashboard

Trading and backoffice pages are available on the existing web hostname from
one dashboard and one sign-in. The shared sidebar links to the existing page
paths, including `/dashboard`, `/customers`, and `/withdrawals`. Both use the
same admin API at `/backoffice/v1`.

Run `npm run dev` for local development or `npm run build` for a production
bundle. The Deploy workflow publishes and activates one `web` service.

## Production cutover

Production Compose listens on `WEB_PORT` (default 8081) and also on loopback
`BACKOFFICE_PORT` (default 8083). The second listener serves the same application
and keeps existing backoffice hostnames and bookmarks working with the API
repository's current TLS ingress. Keep the compatibility port distinct from
`WEB_PORT` and matched to the API ingress setting. For a standalone host nginx
installation, the optional [legacy vhost](backoffice.public.nginx.conf) targets
the default compatibility port.

Activation removes the former `backoffice` service when it belongs to the same
Compose project. If a standalone backoffice Compose project is still running,
stop its service before activation so the compatibility port is available.

After activation, verify `/healthz` on both listeners. On the main web hostname,
sign in and open both `/dashboard` and `/customers`, refresh a deep link, and
check the Market page's live feed. Use the main hostname for one browser session.
