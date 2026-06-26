from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import analyze, health

settings = get_settings()

app = FastAPI(
    title="KubeLens Lite API",
    description="AI-powered Kubernetes manifest analysis for the KubeLens Lite extension",
    version="0.1.0",
)

# Side panel runs on chrome-extension://<id>; dev tools may use localhost.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"(chrome-extension://.*|http://localhost(:\d+)?|http://127\.0\.0\.1(:\d+)?)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(analyze.router)


@app.get("/")
async def root() -> dict[str, str]:
    return {"service": "kubelens-lite", "docs": "/docs"}
