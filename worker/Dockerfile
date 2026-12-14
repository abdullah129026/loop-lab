FROM python:3.12-slim
WORKDIR /app
COPY worker/requirements.txt worker/requirements.txt
RUN pip install --no-cache-dir -r worker/requirements.txt
COPY worker/ worker/
# Render sets PORT. One worker: the lease queue assumes a single
# process claiming jobs, extra replicas would only contend.
CMD ["sh", "-c", "uvicorn worker.app:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
