FROM node:24-bookworm-slim AS build

WORKDIR /repo
RUN npm install -g pnpm@12.18.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY ssh-app/package.json ./ssh-app/package.json
RUN pnpm install --frozen-lockfile --filter @portfolio/ssh-app

COPY ssh-app ./ssh-app
COPY src/data ./src/data
COPY src/lib/ssh-pair ./src/lib/ssh-pair
RUN pnpm --filter @portfolio/ssh-app build

FROM node:24-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV FORCE_COLOR=3

WORKDIR /repo
RUN npm install -g pnpm@12.18.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY ssh-app/package.json ./ssh-app/package.json
RUN pnpm install --frozen-lockfile --filter @portfolio/ssh-app --prod

COPY --from=build /repo/ssh-app/dist ./ssh-app/dist

RUN useradd --uid 10001 --create-home sshapp \
  && chown -R sshapp:sshapp /repo
USER sshapp

EXPOSE 2222
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:8080/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "ssh-app/dist/index.js"]
