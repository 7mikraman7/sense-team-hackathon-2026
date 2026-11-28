from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .database import Base, engine
from .errors import register_handlers
from .routers import admin, favorites, public, ai
from .seed import seed_if_empty


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    seed_if_empty()
    yield


app = FastAPI(title="Beyond the Agenda API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_handlers(app)


@app.get("/api/health")
def health():
    return {"data": {"status": "ok"}}


app.include_router(public.router)
app.include_router(favorites.router)
app.include_router(admin.login_router)
app.include_router(admin.router)
app.include_router(ai.router)
