FROM frangoteam/fuxa@sha256:d748811cdd7aa715ee6ed9149987f1e84260e47a4e78b7bf42e2472024c462eb
USER root
RUN mkdir -p /usr/src/app/FUXA/server/_appdata /usr/src/app/FUXA/server/_db /usr/src/app/FUXA/server/_logs /usr/src/app/FUXA/server/_pkg && chown -R 1000:1000 /usr/src/app/FUXA/server/_appdata /usr/src/app/FUXA/server/_db /usr/src/app/FUXA/server/_logs /usr/src/app/FUXA/server/_pkg
RUN npm install --prefix /usr/src/app/FUXA/server/_appdata/_pkg/runtime --ignore-scripts --omit=dev modbus-serial@8.0.19 && chown -R 1000:1000 /usr/src/app/FUXA/server/_appdata
ENV userDir=/usr/src/app/FUXA/server/_appdata
COPY project.json bootstrap.cjs health.cjs ./
USER 1000:1000
CMD ["node", "bootstrap.cjs"]
