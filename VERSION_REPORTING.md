# FrameDock release information

Update `framedock-release.json` with the version, release date, and user-facing changes when preparing a FrameDock release. Package the manifest with the API and dashboard from the same release. The service settings page reads the manifest from the installed release.

From a clean checkout, install Python dependencies with `python -m pip install -r requirements.txt` and run the offline regression scripts in `.github/workflows/verify.yml`. In `dy-shadcn-dashboard`, run `npm ci`, `npm run lint`, `npm run build`, `npm run build:admin`, and `npm run build:admin-setup`.

Deploy a new release through the same process used for the instance. For the FrameDock systemd deployment, stage the API and dashboard in a new release directory, switch `current`, and restart the API service. The settings page has no remote update channel.

`FRAMEDOCK_PEOPLE_DB` on the API service must point to the same SQLite file used by the admin service. It defaults to the dashboard's local data directory for source checkouts. Set it explicitly for custom layouts so the API can check key revocations.

Install FFmpeg on systemd deployments and confirm the API service user can run `ffmpeg -version`. The Docker image includes FFmpeg.
