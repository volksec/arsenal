# ── Stage 1: Build React frontend ────────────────────────────────────────────
FROM node:20-alpine AS frontend-builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ── Stage 2: Final image with Python backend + all recon tools ────────────────
FROM python:3.11-slim

LABEL org.opencontainers.image.title="PentestArsenal"
LABEL org.opencontainers.image.description="Full-stack pentest automation platform"

# ── System deps ───────────────────────────────────────────────────────────────
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl wget git nmap nikto dnsutils whois netcat-openbsd \
    openssl ca-certificates unzip tar gzip \
    chromium chromium-driver \
    && rm -rf /var/lib/apt/lists/*

# ── Go tools ──────────────────────────────────────────────────────────────────
ENV GOPATH=/go
ENV PATH=$GOPATH/bin:/usr/local/go/bin:$PATH
RUN curl -fsSL https://go.dev/dl/go1.22.4.linux-amd64.tar.gz \
    | tar -xz -C /usr/local

RUN go install -v github.com/projectdiscovery/subfinder/v2/cmd/subfinder@latest 2>/dev/null || true && \
    go install -v github.com/projectdiscovery/httpx/cmd/httpx@latest 2>/dev/null || true && \
    go install -v github.com/projectdiscovery/dnsx/cmd/dnsx@latest 2>/dev/null || true && \
    go install -v github.com/projectdiscovery/nuclei/v3/cmd/nuclei@latest 2>/dev/null || true && \
    go install -v github.com/projectdiscovery/katana/cmd/katana@latest 2>/dev/null || true && \
    go install -v github.com/projectdiscovery/naabu/v2/cmd/naabu@latest 2>/dev/null || true && \
    go install -v github.com/tomnomnom/assetfinder@latest 2>/dev/null || true && \
    go install -v github.com/ffuf/ffuf/v2@latest 2>/dev/null || true && \
    go install -v github.com/sensepost/gowitness@latest 2>/dev/null || true && \
    go install -v github.com/owasp-amass/amass/v4/...@master 2>/dev/null || true

# Update nuclei templates
RUN nuclei -update-templates 2>/dev/null || true

# ── Python backend ────────────────────────────────────────────────────────────
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ .

# ── Copy built frontend ───────────────────────────────────────────────────────
COPY --from=frontend-builder /app/dist /app/dist

# ── Runtime config ────────────────────────────────────────────────────────────
WORKDIR /app/backend
RUN mkdir -p /app/recon_data /app/backend/certs

ENV DATA_DIR=/app/recon_data
ENV FRONTEND_DIR=/app/dist
ENV HOST=0.0.0.0
ENV PORT=5000

EXPOSE 5000

VOLUME ["/app/recon_data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
    CMD curl -f http://localhost:5000/api/system/stats || exit 1

CMD ["python", "main.py"]
