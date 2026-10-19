FROM python:3.11-slim-bookworm
RUN pip install --no-cache-dir pymodbus==3.6.9
WORKDIR /app
COPY scass_modbus_server.py process.py ./
USER 1000:1000
CMD ["python", "-u", "process.py"]
