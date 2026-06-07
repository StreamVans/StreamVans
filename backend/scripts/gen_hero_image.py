"""One-off: generate a wide hero banner of a car + van together."""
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

PROMPT = (
    "A professional wide-angle commercial photograph showing a clean modern white panel van "
    "and a white car parked side by side on a tidy paved forecourt in bright daylight, both "
    "vehicles fully visible in a wide cinematic landscape composition, three-quarter front views, "
    "sharp focus, high resolution, photorealistic, plain unbranded white bodywork, soft natural "
    "lighting, professional automotive photography, no text, no logos, no watermark, no people."
)


async def main():
    chat = LlmChat(api_key=API_KEY, session_id="hero-car-van", system_message="You are an image generator.")
    chat.with_model("gemini", "gemini-3.1-flash-image-preview").with_params(modalities=["image", "text"])
    _text, images = await chat.send_message_multimodal_response(UserMessage(text=PROMPT))
    if not images:
        print("NO IMAGE")
        return
    img = Image.open(BytesIO(base64.b64decode(images[0]["data"]))).convert("RGB")
    dest = OUT / "hero-car-van.jpg"
    img.save(dest, "JPEG", quality=88)
    print(f"saved {dest} {img.size}")


if __name__ == "__main__":
    asyncio.run(main())
