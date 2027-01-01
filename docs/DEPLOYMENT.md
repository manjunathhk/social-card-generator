# Production VPS deployment

CI calls [Deploy to VPS](../.github/workflows/deploy.yml) when the npm job creates a GitHub Release on `main` and Docker Hub publishing succeeds with credentials configured. Ordinary pushes without a new release skip deployment. The job uses the version tag without `v`. A manually created GitHub Release needs a manual deployment.

## Prepare the host

- Install Docker Engine, Docker Compose v2.30+ (raw env files), Bash, GNU coreutils, tar, gzip and flock. Use a dedicated SSH account with a writable home and Docker access. Access to a rootful Docker socket is effectively root access.
- Confirm `docker network inspect local-network` succeeds and Traefik is attached. Enable its Docker provider, `websecure` entrypoint on 443 and `letsencrypt` certificate resolver. Allow the ports needed by the configured ACME challenge. Ensure the account can pull the published image, logging into Docker Hub on the VPS if private.
- Allow SSH from the Actions runner. Install the deployment public key in the account's authorized keys. Verify the server host key fingerprint against the provider console before using the corresponding known_hosts line.
- The container publishes no host ports. Traefik routes only `/`, `/api/branding` and `/api/health` over HTTPS. Keep other routers from forwarding this hostname to the service. Containers on the shared network can still reach `http://social-card-studio:8787/api/metrics` directly.

## Configure GitHub

Restrict the `production` environment to the `main` branch. Leave required reviewers off for automatic deployments. CI explicitly forwards the four `VPS_*` repository secrets listed below to the reusable workflow. The manual workflow reads them directly. Same-named secrets in the `production` environment take precedence. Keep Docker publishing credentials at repository scope as described in [CONTRIBUTING](../CONTRIBUTING.md).

| Production setting             | Value                                                                                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Secrets `VPS_HOST`, `VPS_USER` | SSH hostname or IP and deployment account                                                                                                               |
| Secret `VPS_SSH_KEY`           | Dedicated private key usable without a passphrase                                                                                                       |
| Secret `VPS_KNOWN_HOSTS`       | Verified host key line matching the host and port, using `[host]:port` for nonstandard ports                                                            |
| Variables `DOMAIN`, `VPS_PORT` | Bare hostname `social-card.apps.manjunathhk.in` and SSH port (defaults to 22)                                                                           |
| Optional variables             | `CARD_AUTHOR`, `CARD_AVATAR_URL`, `CARD_WEBSITE`, `CARD_SERIES`, `CARD_FOOTER_MARK`, `CARD_ISSUE_LABEL`, `CARD_LINKEDIN`, `CARD_TWITTER`, `CARD_CREDIT` |

Branding values are single-line, public through `/api/branding` and sent in a separate file. The SSH key stays on the runner during deployment. Keep `DOCKERHUB_IMAGE` at repository scope so publishing and deployment agree.

## First deployment and DNS

1. In Actions → Deploy to VPS → Run workflow, select `main` and enter an existing published version without `v`. Confirm its Docker tag exists and the image includes a health check. Use this same procedure to retry a failed release, restore an older version or refresh branding.
2. Check the container health on the VPS with `docker compose -p apps --env-file deploy.env ps` from `~/social-card-generator/current`. The health check runs inside the container independently of DNS and TLS.
3. The hostname currently belongs to GitHub Pages. Record the old DNS values and coordinate a cutover. Replace the Pages DNS record with records pointing to the VPS, including IPv6 only if reachable. Remove the custom domain from Pages after switching. Check Traefik certificate issuance. The workflow does not change DNS or Pages settings.
4. Verify `curl -fsS https://social-card.apps.manjunathhk.in/api/health` succeeds and `/api/metrics` returns 404 or 403. If routing fails, inspect Traefik logs and restore the Pages domain and DNS if needed.

## Migrate an existing deployment to `apps` and `social-card-studio`

Skip this on a fresh host. If the service is still named `sandbox` under either `social-card-production` or `apps`, migrate it before the next deployment. The container name stays `social-card-studio`, so the old container must release it first. Update the current release too so rollback uses the new service name.

During a brief maintenance window with no deployments running, confirm that the container belongs to this installation and that no other service in `apps` uses `social-card-studio`. Run on the VPS:

```sh
cd ~/social-card-generator/current &&
  sed 's/^  sandbox:$/  social-card-studio:/' compose.yml > compose.next.yml &&
  docker compose -p apps --env-file deploy.env -f compose.next.yml config --services | grep -Fx social-card-studio &&
  docker stop social-card-studio &&
  docker rm social-card-studio &&
  mv compose.next.yml compose.yml &&
  docker compose -p apps --env-file deploy.env up -d --wait social-card-studio
```

Verify health as above. Update any internal clients using the old `sandbox` hostname. Avoid `--remove-orphans` because other applications may share the `apps` project.

## Recovery

Deployments serialize on the host. Each transfer creates a private release directory under `~/social-card-generator`. Compose pulls before replacing the service. A short interruption is possible. If startup or health verification fails, the script recreates the previous service using the `current` configuration and reports failure. With no prior deployment it removes the failed service. Only successful deployments advance `current`. Keep the previous image available locally. Review old release directories periodically and preserve the target of `current`.

If SSH disconnects during replacement or rollback fails, inspect the Actions log and run on the VPS with a known healthy `current` directory:

```sh
cd ~/social-card-generator/current
docker compose -p apps --env-file deploy.env up -d --wait --force-recreate
```

Run `bash deploy/test.sh` from the repository root with Compose and jq to exercise the deployment scripts locally using simulated SSH and Docker operations and real Compose configuration parsing.
