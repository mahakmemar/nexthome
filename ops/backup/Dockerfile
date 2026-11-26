FROM python:3.13-slim-bookworm
WORKDIR /backup
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY --chmod=0444 backup.py ./
ENTRYPOINT ["python", "/backup/backup.py"]
