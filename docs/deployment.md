# Always-on deployment

The live link must serve HTTPS and WSS continuously. The simulator must keep committing deliveries even with zero visitors. Select an always-running virtual machine with persistent disk and Docker Compose v2.24.4 or later. Disable idle shutdown and scale-to-zero. Do not use a ping service to hide sleeping compute.

## Hosting checked on 22 December 2026 IST

The [DigitalOcean Basic pricing table](https://www.digitalocean.com/pricing/droplets) lists the regular 2 GiB, 1 vCPU, 50 GiB SSD size at USD 12 per month. This is the lowest-cost size considered for this stack with prebuilt images. The 4 GiB, 2 vCPU, 80 GiB size costs USD 24 per month and gives the database and two API processes more headroom. Shared CPU time is variable. A small VM may run out of memory while building Next.js. Build the images off-host if necessary. Neither plan was purchased or benchmarked. DNS, taxes, backups and traffic overages are separate. [Billing persists until destruction](https://docs.digitalocean.com/products/droplets/details/pricing/), including while a CPU Droplet is powered off.

A provisioned VM can keep the process running independently of requests. Service uptime still depends on the host and its configuration. [Oracle Always Free](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) permits idle resource reclamation. No zero-cost configuration with dependable uninterrupted availability was verified.

## Launch on an authorized host

Point a DNS hostname at the server. Restrict inbound access to the intended management channel plus TCP 80 and 443. Use a private, dedicated host. Run the following from the repository root, replacing the example domain.

```sh
export DOMAIN=cricket.example.org
export WEB_ORIGINS="https://$DOMAIN"
docker compose -f docker-compose.yml -f infrastructure/production.yml config --quiet
docker compose -f docker-compose.yml -f infrastructure/production.yml up -d --build --wait
curl -fsS "https://$DOMAIN/api/health"
```

Caddy terminates TLS and proxies API and WebSocket requests across the two hubs. Its data volume preserves certificate state. The web bundle uses the same origin. The production override removes published database, cache, API and frontend ports. Verify the rendered configuration before exposing a host. Never publish database ports directly.

Both MongoDB and Redis use persistent volumes. This self-contained demo assumes a trusted, single-tenant container network. Database authentication is not enabled in the local bundle. For a shared environment, configure authenticated private services, TLS, explicit backup and restore, and replace both API connection variables via managed runtime secrets. Keep the same replica set, database, Redis namespace, provider configuration and seed on both processes.

## Acceptance checks

1. Use the deployed URL with the HTTP contract checks and the 50-client load script in testing.md. Synchronize clocks and test from the intended region.
2. Close all viewers. Run the idle script for longer than the host's idle threshold and compare all persisted timestamps after the silent period. Verify the deployed response and WebSocket upgrade after inactivity.
3. Restart one API, then verify uninterrupted delivery through the other. Verify reconnection and ordering after a browser network interruption.
4. Close the test client, restart the stack without deleting volumes and verify previously committed records. Observe host memory, disk usage and certificate renewal.

Local tests do not certify a public link. The production target remains unverified until these checks run on the actual host.
