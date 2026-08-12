# Customer Tickets Frontend

Small Node.js frontend for the Spring Boot customer/ticket API.

## Run

```bash
cd frontend
npm start
```

Open `http://localhost:5173`.

When running through Docker Compose, the frontend is published on
`http://localhost:5174` by default to avoid common local dev-server conflicts.
Override that with:

```bash
FRONTEND_HOST_PORT=5173 docker compose up
```

By default the Node server proxies `/api` requests to `http://localhost:8080`.
Override that with:

```bash
BACKEND_URL=http://localhost:8081 npm start
```

Default development credentials from the backend security config:

- Username: `alice`
- Password: `password`
