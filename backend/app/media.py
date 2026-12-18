import hashlib
from io import BytesIO
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path as Parameter, Request
from fastapi.responses import FileResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from .management import Owner

router = APIRouter(prefix="/api/v1", tags=["catalog media"])
MAX_BYTES = 8 * 1024 * 1024
FORMATS = ("JPEG", "PNG", "WEBP", "AVIF")


def store_image(content: bytes, directory: Path):
    try:
        with Image.open(BytesIO(content), formats=FORMATS) as source:
            if source.width * source.height > 32_000_000 or getattr(source, "is_animated", False):
                raise HTTPException(status_code=422, detail="Use a still image of up to 32 megapixels.")
            image = ImageOps.exif_transpose(source)
            image.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
            output = BytesIO()
            image.convert("RGBA" if image.has_transparency_data else "RGB").save(output, "WEBP", quality=84)
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError) as error:
        raise HTTPException(status_code=422, detail="Use a valid JPEG, PNG, WebP or AVIF image.") from error

    optimized = output.getvalue()
    key = hashlib.sha256(optimized).hexdigest()
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / f"{key}.webp"
    if not target.exists():
        from tempfile import NamedTemporaryFile

        with NamedTemporaryFile(dir=directory, delete=False) as temporary:
            temporary.write(optimized)
        temporary_path = Path(temporary.name)
        try:
            temporary_path.replace(target)
        except PermissionError:
            if not target.exists():
                raise
        finally:
            temporary_path.unlink(missing_ok=True)
    return {"src": f"/api/v1/media/{key}.webp", "alt": ""}


@router.post("/owner/images", status_code=201)
async def upload_image(request: Request, owner: Owner):
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_BYTES:
            raise HTTPException(status_code=413, detail="Each image must be 8 MB or smaller.")
        content.extend(chunk)
    return await run_in_threadpool(store_image, bytes(content), request.app.state.settings.media_dir)


@router.get("/media/{key}.webp")
async def read_image(key: Annotated[str, Parameter(pattern=r"^[0-9a-f]{64}$")], request: Request):
    path = request.app.state.settings.media_dir / f"{key}.webp"
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Image not found.")
    return FileResponse(path, media_type="image/webp", headers={
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
    })
