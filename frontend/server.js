import express from "express";
import session from "express-session";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { Issuer, TokenSet, generators } from "openid-client";

const {
  BACKEND_URL = "http://localhost:8080",
  COOKIE_SECURE = "false",
  NODE_ENV = "development",
  OIDC_BROWSER_ISSUER_URL,
  OIDC_CLIENT_ID = "spring-jpa-web",
  OIDC_CLIENT_SECRET = "spring-jpa-web-secret",
  OIDC_ISSUER_URL = "http://localhost:8082/realms/spring-jpa",
  PORT = "5173",
  PUBLIC_BASE_URL = "http://localhost:5173",
  SESSION_SECRET
} = process.env;

const sessionSecret = SESSION_SECRET || "dev-session-secret-change-me";
if (NODE_ENV === "production" && !SESSION_SECRET) {
  throw new Error("SESSION_SECRET must be set when NODE_ENV=production");
}

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  session({
    name: "spring-jpa.sid",
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: COOKIE_SECURE === "true",
      maxAge: 30 * 60 * 1000
    }
  })
);

const browserIssuerUrl = OIDC_BROWSER_ISSUER_URL || OIDC_ISSUER_URL;
const discoveredIssuer = await Issuer.discover(OIDC_ISSUER_URL);
const issuer = new Issuer({
  ...discoveredIssuer.metadata,
  issuer: browserIssuerUrl,
  authorization_endpoint: `${browserIssuerUrl}/protocol/openid-connect/auth`,
  end_session_endpoint: `${browserIssuerUrl}/protocol/openid-connect/logout`,
  token_endpoint: `${OIDC_ISSUER_URL}/protocol/openid-connect/token`,
  jwks_uri: `${OIDC_ISSUER_URL}/protocol/openid-connect/certs`,
  userinfo_endpoint: `${OIDC_ISSUER_URL}/protocol/openid-connect/userinfo`
});
const client = new issuer.Client({
  client_id: OIDC_CLIENT_ID,
  client_secret: OIDC_CLIENT_SECRET,
  redirect_uris: [`${PUBLIC_BASE_URL}/callback`],
  response_types: ["code"]
});

function sessionPrincipal(req) {
  const claims = req.session?.tokenSet?.claims;
  return claims?.preferred_username || claims?.sub || null;
}

function isAuthenticated(req) {
  return Boolean(req.session?.tokenSet?.access_token);
}

function tokenSet(req) {
  return req.session?.tokenSet ? new TokenSet(req.session.tokenSet) : null;
}

function storeTokenSet(req, receivedTokenSet) {
  let claims = req.session?.tokenSet?.claims || null;
  try {
    claims = receivedTokenSet.claims();
  } catch {
    // Refresh responses often omit an ID token; keep the original login claims.
  }

  req.session.tokenSet = {
    access_token: receivedTokenSet.access_token,
    id_token: receivedTokenSet.id_token || req.session?.tokenSet?.id_token,
    refresh_token: receivedTokenSet.refresh_token || req.session?.tokenSet?.refresh_token,
    expires_at: receivedTokenSet.expires_at,
    claims
  };
}

async function accessToken(req) {
  const currentTokenSet = tokenSet(req);
  if (!currentTokenSet?.access_token) {
    return null;
  }
  if (!currentTokenSet.expired()) {
    return currentTokenSet.access_token;
  }
  if (!currentTokenSet.refresh_token) {
    return null;
  }

  const refreshedTokenSet = await client.refresh(currentTokenSet.refresh_token);
  storeTokenSet(req, refreshedTokenSet);
  return refreshedTokenSet.access_token;
}

function logInteraction(event, fields = {}) {
  console.info(JSON.stringify({
    timestamp: new Date().toISOString(),
    service: "frontend",
    event,
    ...fields
  }));
}

app.use((req, res, next) => {
  req.id = randomUUID();
  const startedAt = process.hrtime.bigint();

  logInteraction("request_started", {
    requestId: req.id,
    method: req.method,
    path: req.path,
    authenticated: isAuthenticated(req),
    principal: sessionPrincipal(req)
  });

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logInteraction("request_completed", {
      requestId: req.id,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(durationMs),
      authenticated: isAuthenticated(req),
      principal: sessionPrincipal(req)
    });
  });

  next();
});

app.use(express.static("public"));

async function requireLogin(req, res, next) {
  try {
    if (!await accessToken(req)) {
      res.status(401).json({ error: "login_required" });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}

app.get("/session", (req, res) => {
  const currentTokenSet = tokenSet(req);
  const authenticated = Boolean(currentTokenSet?.access_token && !currentTokenSet.expired());

  res.json({
    authenticated,
    principal: authenticated ? sessionPrincipal(req) : null,
    claims: authenticated ? req.session.tokenSet.claims : null
  });
});

app.get("/login", (req, res) => {
  const codeVerifier = generators.codeVerifier();
  const codeChallenge = generators.codeChallenge(codeVerifier);
  const state = generators.state();
  const nonce = generators.nonce();

  req.session.codeVerifier = codeVerifier;
  req.session.state = state;
  req.session.nonce = nonce;

  const authUrl = client.authorizationUrl({
    scope: "openid profile email",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256"
  });

  logInteraction("login_started", {
    requestId: req.id,
    redirectUri: `${PUBLIC_BASE_URL}/callback`,
    scope: "openid profile email"
  });

  res.redirect(authUrl);
});

app.get("/callback", async (req, res, next) => {
  try {
    const params = client.callbackParams(req);
    const receivedTokenSet = await client.callback(`${PUBLIC_BASE_URL}/callback`, params, {
      code_verifier: req.session.codeVerifier,
      state: req.session.state,
      nonce: req.session.nonce
    });

    req.session.codeVerifier = undefined;
    req.session.state = undefined;
    req.session.nonce = undefined;
    storeTokenSet(req, receivedTokenSet);

    logInteraction("login_completed", {
      requestId: req.id,
      authenticated: true,
      principal: sessionPrincipal(req),
      expiresAt: receivedTokenSet.expires_at
    });

    res.redirect("/");
  } catch (error) {
    logInteraction("login_failed", {
      requestId: req.id,
      message: error.message
    });
    next(error);
  }
});

app.post("/logout", (req, res) => {
  const idTokenHint = req.session?.tokenSet?.id_token;
  const principal = sessionPrincipal(req);
  req.session.destroy(() => {
    const logoutUrl = new URL(`${browserIssuerUrl}/protocol/openid-connect/logout`);
    logoutUrl.searchParams.set("post_logout_redirect_uri", `${PUBLIC_BASE_URL}/`);
    if (idTokenHint) {
      logoutUrl.searchParams.set("id_token_hint", idTokenHint);
    }

    logInteraction("logout_completed", {
      requestId: req.id,
      principal
    });

    res.json({ logoutUrl: logoutUrl.toString() });
  });
});

app.use("/api", express.raw({ type: "*/*", limit: "2mb" }));
app.all("/api/*", requireLogin, async (req, res, next) => {
  try {
    const target = new URL(req.originalUrl, BACKEND_URL);
    const headers = {
      ...req.headers,
      authorization: `Bearer ${await accessToken(req)}`,
      host: target.host
    };
    delete headers.connection;
    delete headers.cookie;
    delete headers["content-length"];

    logInteraction("api_proxy_started", {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      principal: sessionPrincipal(req)
    });

    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : req.body
    });

    const responseBody = Buffer.from(await upstream.arrayBuffer());
    const contentType = upstream.headers.get("content-type") || "application/octet-stream";

    logInteraction("api_proxy_completed", {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      upstreamStatus: upstream.status,
      contentType,
      principal: sessionPrincipal(req)
    });

    res.status(upstream.status).type(contentType).send(responseBody);
  } catch (error) {
    logInteraction("api_proxy_failed", {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      message: error.message,
      principal: sessionPrincipal(req)
    });
    next(error);
  }
});

app.use((error, req, res, next) => {
  logInteraction("server_error", {
    requestId: req.id,
    method: req.method,
    path: req.path,
    message: error.message
  });
  res.status(500).json({ error: "server_error", message: error.message });
});

app.listen(Number(PORT), "0.0.0.0", () => {
  console.log(`Frontend running at http://0.0.0.0:${PORT}`);
  console.log(`Proxying API requests to ${BACKEND_URL}`);
});
