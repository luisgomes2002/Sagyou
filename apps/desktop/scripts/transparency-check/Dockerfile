FROM node:22-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends \
    xvfb xauth x11-utils openbox picom xdotool wmctrl imagemagick \
    libnss3 libgtk-3-0 libasound2 libgbm1 libxss1 libatk-bridge2.0-0 libdrm2 libxtst6 \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/check
RUN npm install --no-audit --no-fund electron@39.8.10
COPY main.cjs index.html run.sh ./
RUN sed -i 's/\r$//' run.sh
CMD ["bash", "run.sh"]
