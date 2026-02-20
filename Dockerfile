# Imagen base ligera de Python
FROM python:3.11-slim

# Instalar dependencias de sistema necesarias para:
# - OpenCV (opencv-python-headless)
# - ReportLab (PDF)
# - Pillow (imágenes)
RUN apt-get update && apt-get install -y \
    libgl1 \
    libglib2.0-0 \
    libjpeg62-turbo \
    zlib1g \
    && rm -rf /var/lib/apt/lists/*

# Directorio de trabajo dentro del contenedor
WORKDIR /app

# Copiar las dependencias del proyecto
COPY requirements.txt .

# Instalar dependencias Python sin cache
RUN pip install --no-cache-dir --default-timeout=200 -r requirements.txt

# Copiar todo el proyecto (ignorará lo definido en .dockerignore)
COPY . .

# Exponer el puerto donde se ejecutará Flask
EXPOSE 5000

# Comando para ejecutar la app usando Gunicorn
# "app:app" significa: archivo app.py y variable app = Flask(...)
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "app:app"]
