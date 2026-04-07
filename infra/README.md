# Infra

Docker Compose configuration and nginx config for local deployment.

## Files
- `docker-compose.yml` — spins up backend (port 8000) and frontend (port 3000)
- `nginx.conf` — serves the React build and proxies `/api` to the backend

## Run
```bash
docker-compose up --build
```
