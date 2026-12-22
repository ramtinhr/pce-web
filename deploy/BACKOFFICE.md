# Unified web dashboard

Trading and backoffice pages share one dashboard and one sign-in at
`https://backoffice.parscryptoexchange.com`. The shared sidebar links to the existing page
paths, including `/dashboard`, `/customers`, and `/withdrawals`. Both use the
same admin API at `/backoffice/v1`.

Run `npm run dev` for local development or `npm run build` for a production
bundle. The Deploy workflow publishes and activates one `web` service.

## Production cutover

Production Compose listens on `WEB_PORT` (default 8081) and on loopback
`BACKOFFICE_PORT` (default 8083). The pce-api TLS ingress routes the backoffice
hostname to the second listener, which serves the same application. Keep
`BACKOFFICE_PORT` distinct from `WEB_PORT` and matched between the pce-api and
pce-web deployment settings. For standalone host nginx, the optional
[backoffice vhost](backoffice.public.nginx.conf) targets port 8083.

Activation removes the former `backoffice` service when it belongs to the same
Compose project. If a standalone backoffice Compose project is still running,
stop its service before activation so port 8083 is available.

After activation, verify `/healthz` on both listeners. On the backoffice hostname,
sign in and open both `/dashboard` and `/customers`, refresh a deep link, and
check the Market page's live feed.
