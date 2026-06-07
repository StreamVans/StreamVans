"""One-off: generate clear photorealistic fleet vehicle images via Gemini Nano Banana.
Saves JPGs into /app/frontend/public/fleet/. Run: python scripts/gen_fleet_images.py
"""
import asyncio
import os
import base64
from pathlib import Path
from io import BytesIO
from dotenv import load_dotenv
from PIL import Image
from emergentintegrations.llm.chat import LlmChat, UserMessage

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

OUT = Path("/app/frontend/public/fleet")
OUT.mkdir(parents=True, exist_ok=True)
API_KEY = os.getenv("EMERGENT_LLM_KEY")

TARGETS = {
    "transit-van": (
        "A professional commercial photograph of a clean modern white Ford Transit style medium "
        "panel van, three-quarter front view, parked on a tidy city street in daylight, sharp focus, "
        "high resolution, realistic, plain unbranded white bodywork, no text, no logos, no watermark."
    ),
    "luton-van": (
        "A professional commercial photograph of a clean modern white Luton box van with a metal "
        "tail lift platform at the rear, three-quarter rear view showing the large box body and the "
        "tail lift, parked in a depot yard in daylight, sharp focus, high resolution, realistic, plain "
        "unbranded white bodywork, no text, no logos, no watermark."
    ),
    "vehicle-transporter": (
        "A professional commercial photograph of a single-car recovery transporter truck with a flat "
        "tilt-and-slide bed carrying one car, three-quarter side view, parked outdoors in daylight, "
        "sharp focus, high resolution, realistic, plain unbranded white cab, no text, no logos, no watermark."
    ),
    "flatbed-recovery": (
        "A professional commercial photograph of a flatbed breakdown recovery truck with an empty tilt "
        "bed, three-quarter front side view, parked on a road in daylight, sharp focus, high resolution, "
        "realistic, plain unbranded white cab and bed, no text, no logos, no watermark."
    ),
}


async def gen_one(name, prompt):
    chat = LlmChat(api_key=API_KEY, session_id=f"fleet-{name}", system_message="You are an image generator.")
    chat.with_model("gemini", "gemini-3.1-flash-image-preview").with_params(modalities=["image", "text"])
    _text, images = await chat.send_message_multimodal_response(UserMessage(text=prompt))
    if not images:
        print(f"[{name}] NO IMAGE RETURNED")
        return False
    raw = base64.b64decode(images[0]["data"])
    img = Image.open(BytesIO(raw)).convert("RGB")
    dest = OUT / f"{name}.jpg"
    img.save(dest, "JPEG", quality=88)
    print(f"[{name}] saved {dest} {img.size}")
    return True


async def main():
    for name, prompt in TARGETS.items():
        try:
            await gen_one(name, prompt)
        except Exception as e:  # noqa: BLE001
            print(f"[{name}] ERROR: {e}")


if __name__ == "__main__":
    asyncio.run(main())
