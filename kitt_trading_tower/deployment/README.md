# Linux rollout and recovery

No VPS endpoint is included. This repository stays authoritative on the Windows Desktop. The server runs only the necessary services, prebuilt website and optimized assets. The release builder reads a Git commit. It never uploads a directory or touches a host.

## Server preparation

1. Confirm the VPS, SSH key fingerprint through the provider console, non-root administrative account, authorized change window and existing service state. Use Ubuntu 24.04 LTS on the requested two vCPUs and 4 GB RAM. Install distribution security updates, Git, Python 3.12 with venv, OpenSSH and CA certificates. Use [Tailscale's official Linux instructions](https://tailscale.com/kb/1031/install-linux) with the owner's tailnet enrollment where desired. No public KITT web port.
2. Keep SSH private with keys and a verified known_hosts file. Keep an existing recovery session until an independent connection succeeds. Use a dedicated account kitt, no sudo or password login. Use a separate administrator for root-owned releases and systemd. The optional alias in SERVER_CONNECTION.local.json must name a preconfigured SSH destination. Never store a password or private key there.
3. Reserve /opt/kitt/releases for root-owned releases, /opt/kitt/current for the active symlink, /var/lib/kitt for state owned by kitt with mode 0700, and /etc/kitt for private configuration. Configure journald size limits and review retained disk space. Keep the financial journal and billing reservations intact. Keep swap as a recovery measure only. Inspect existing memory limits and swap before any change. Never blindly allocate a swap file on an existing host.
4. The service files use independent cgroups. MemoryMax values are desk 256 MiB, API 320, research 448, feed 448, paper 448, queue 192 and backup 384. These are limits, not measurements. Leave room for the kernel, SSH, page cache, deployment and a recovery shell. Use the high weights for financial services. Disable the API, queue and backup timers first if lag appears. Keep review of disk usage, stale quotes and broker state ahead of visual workload.

## Stage a revision

On Windows run KITT.ps1 test and KITT.ps1 release after committing a reviewed change. Send the resulting deployment_history archive to an authorized staging location using strict SSH. Compare its SHA-256 with the independent local JSON receipt before unpacking into a fresh revision directory. Never extract an unknown archive. The full project ZIP and research data stay on the PC.

In that new directory as an unprivileged staging account run the following. Preserve the final absolute directory after creating its virtual environment.

```sh
python3 -m deployment.verify
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-linux.txt
.venv/bin/python -m pip check
.venv/bin/python -c "import backend.api, trading_engine.engine, research.worker"
```

Check the proposed files against all existing service definitions. Preserve current revision and unit copies. Install the approved units with mode 0644. Point current to the verified release by atomic same-filesystem symlink rename. Reload systemd and verify units against the actual installed paths. Enable kitt-desk.service first. Check that the state database exists, heartbeat advances, Risk is correct and disk is healthy before enabling kitt-research.service and kitt-api.service. Enable kitt-queue.timer for 15-minute offline snapshots. Run the queue service once after each authorized revision and before the next change. The queue captures snapshots, so transient uncommitted edits between captures cannot be reconstructed. Always commit at source. Never edit production directly without preserving each revision.

## Private view and synchronization

With the Desktop simulation stopped and 8765 free, create a loopback-only SSH tunnel using the verified host alias. Keep the session open. From the server release directory as kitt, generate a one-use private login link. Treat its fragment as a secret for the five-minute lifetime. The application session expires in 12 hours. The private website stays bound to loopback. Do not send links through chat or persist them in logs.

```sh
ssh -N -o StrictHostKeyChecking=yes -L 127.0.0.1:8765:127.0.0.1:8765 kitt@YOUR_ALIAS
# In a separate authenticated server terminal
cd /opt/kitt/current
KITT_STATE=/var/lib/kitt .venv/bin/python -m backend.launch --link
```

Copy SERVER_CONNECTION.json to SERVER_CONNECTION.local.json, set the verified alias and enable it only for the authorized deployment. Run CONNECT_TRADER.ps1. The SSH subprocess requests health and walks previous manifests over one private connection. Only missing content is transferred. Server output is untrusted data. Review sync_manifests, then inspect server_mirror/objects/<digest> by the corresponding path in server_mirror/manifests/<revision>. Objects stay inert. Local changes and deletions are never silently applied. Retry interrupted transfers. Keep credentials outside the allowlist. The scanner can catch known formats only. Unreviewed exports and licensed market data must stay out of the outbox.

## Billing, paper and backup gates

* Keep optional feed and paper units disabled until a dedicated paper account, data entitlement, pricing and trading behavior have been verified. Store separate mode-0600 service environment files in /etc/kitt. The feed and paper processes need the two KITT_APCA_PAPER variables and identical KITT_PAPER_SYMBOL. Paper additionally requires KITT_ALLOW_PAPER=YES. Enabling paper permits automated simulated orders on the broker. Keep it disabled during validation. Never use live credentials.
* Advisory calls require the research-specific flags described in README.md. One process and one budget database per allowance. Do not run paid services on both machines. The app ledger is an estimate, so check provider billing independently. Stop calls on any ambiguity.
* Configure backup.env with KITT_BACKUP_KEYFILE pointing at a separate private, random 32-byte file readable only by kitt. Store a separate protected recovery copy. Test the one-shot kitt-backup.service and a restore to an isolated directory before enabling its daily timer. Export ciphertext off the host only through approved storage. Local retention requires monitoring and manual, reviewed rotation. The server backup stores the revision, state and queue. Retain the matching Git revision on Windows.
* To roll back, stop new proposals, review outstanding orders, snapshot and verify the current state and source mirror. Stop optional services first. Switch to the last compatible release and its units. If schema compatibility is uncertain, restore to a separate sandbox for inspection. Never rewind a live order journal, stop latch or budget database. Reconcile with the broker and provider before enabling their workers.

## Acceptance

Repeat restart, disconnect, capacity and p95 tests on the actual VPS. Record RSS, cgroup events, external acknowledgements and quote freshness separately. The Windows and local Linux test results do not authorize deployment. Check the browser over the real SSH tunnel. The local systemd parser test substitutes an installed interpreter path and cannot establish successful service startup.
