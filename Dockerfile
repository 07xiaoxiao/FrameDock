FROM python:3.11-slim-bookworm

# 基础环境与 Chromium 安装
ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    FRAMEDOCK_HOME=/app \
    FRAMEDOCK_HOST=0.0.0.0 \
    FRAMEDOCK_PORT=18610 \
    FRAMEDOCK_CHROMIUM=/usr/bin/chromium \
    FRAMEDOCK_CDP_PORT=19210

ARG BUILD_SHA=
ENV FRAMEDOCK_BUILD_SHA=$BUILD_SHA
LABEL org.opencontainers.image.revision=$BUILD_SHA

WORKDIR /app

# 安装 Chromium、中文字体与核心依赖
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    ffmpeg \
    fonts-wqy-zenhei \
    fonts-freefont-ttf \
    procps \
    tini \
    curl \
    git \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# 安装 Python 依赖
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 复制代码与必要目录
COPY admin.html app.py cdp.py client_keys.py config.py direct_chat.py direct_media.py engine.py store.py proxy.py generation_timing.py resource_scope.py thumbnails.py framedock-release.json ./
COPY deploy/ ./deploy/
COPY browser-extension/ ./browser-extension/
COPY LICENSE THIRD_PARTY_NOTICES.md ./
COPY LICENSES/ ./LICENSES/
COPY dashboard/LICENSE ./dashboard/LICENSE

# 创建持久化数据目录
RUN mkdir -p /app/data/media /app/data/downloads /root/muse2api-profiles

VOLUME ["/app/data"]

EXPOSE 18610

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["python", "-m", "uvicorn", "app:app", "--host", "0.0.0.0", "--port", "18610"]
