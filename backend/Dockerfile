FROM python:3.12-slim

WORKDIR /app

# Install python dependencies (psycopg[binary], psycopg2-binary, bcrypt ship prebuilt wheels)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Expose backend port
EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

