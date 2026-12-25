# Playwright's image carries Chromium with all system libraries; its version must match package.json.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
# Never as root: Chromium's own sandbox, which holds strangers' pages in, does not start for root.
RUN mkdir -p /data && chown pwuser:pwuser /data
USER pwuser
ENV NODE_ENV=production RP_DATA=/data HOST=0.0.0.0 PORT=8080
VOLUME /data
EXPOSE 8080
HEALTHCHECK CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "cli.mjs", "serve"]
