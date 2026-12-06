from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from ladderlab_api.auth.router import router as auth_router
from ladderlab_api.config import get_settings
from ladderlab_api.workspaces.router import router as workspaces_router

SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


class HealthResponse(BaseModel):
    status: str


def create_app() -> FastAPI:
    app = FastAPI(title="LadderLab API", version="0.1.0")

    @app.middleware("http")
    async def reject_cross_site_writes(  # pyright: ignore[reportUnusedFunction]
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        """CSRF defense next to SameSite=Lax: browsers set Origin, and pages can't fake it."""
        if (
            request.method not in SAFE_METHODS
            and request.headers.get("origin") != get_settings().web_origin
        ):
            return JSONResponse(
                {"detail": "Cross-site request rejected."}, status.HTTP_403_FORBIDDEN
            )
        return await call_next(request)

    @app.get("/health", operation_id="getHealth", tags=["system"])
    async def health() -> HealthResponse:  # pyright: ignore[reportUnusedFunction]
        return HealthResponse(status="ok")

    app.include_router(auth_router)
    app.include_router(workspaces_router)

    return app


app = create_app()
