# The Streamlit app of the demo in a container.
#   docker build -t nba-livescore .
#   docker run --rm -p 8501:8501 nba-livescore        -> open http://localhost:8501
# The image holds only what the app needs: the built page (docs/index.html, which already carries the day's data,
# the model numbers and the fonts) and the Streamlit shell. Rebuild the page first if the sources changed:
#   python -I app/demo/build_page.py
FROM python:3.13-slim
# links the published image to the repository on GitHub
LABEL org.opencontainers.image.source="https://github.com/prx1903/livescore-nba-win-probability" \
      org.opencontainers.image.description="NBA live win probability: Streamlit app of the demo"

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app

COPY requirements-app.txt .
RUN pip install -r requirements-app.txt

COPY docs/index.html docs/index.html
COPY app/streamlit/app.py app/streamlit/app.py

# run as a normal user, not root
RUN useradd --create-home --uid 1000 app
USER app

EXPOSE 8501
# Streamlit answers "ok" on this address once the app is up (no curl in the slim image, so Python is used)
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://localhost:8501/_stcore/health',timeout=4).status==200 else 1)"

# the files in the image never change, so Streamlit does not need to watch them (on Windows/WSL it would poll)
ENTRYPOINT ["streamlit", "run", "app/streamlit/app.py", "--server.port=8501", "--server.address=0.0.0.0", \
            "--server.headless=true", "--browser.gatherUsageStats=false", \
            "--server.fileWatcherType=none"]
