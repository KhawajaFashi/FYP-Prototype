FROM python:3.11-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1
RUN pip install --no-cache-dir pymodbus==3.6.9
WORKDIR /app
COPY scass_modbus_server.py process.py plant.py tank_model.py tank-config.json ./
USER 1000:1000
CMD ["python", "-u", "process.py"]
