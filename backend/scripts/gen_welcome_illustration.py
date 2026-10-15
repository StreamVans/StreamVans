"""One-off: generate the welcome-screen van illustration (Gemini Nano Banana via Emergent key)."""
import asyncio
import base64
import os

from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))
from emergentintegrations.llm.chat import LlmChat, UserMessage  # noqa: E402

PROMPT = ("Clean, modern flat-style product illustration for a UK removals and delivery app welcome screen. "
          "A white panel van with the word 'StreamVans' in blue on its side, rear doors open, cardboard moving boxes, a blue hand truck (sack barrow), "
          "a small potted plant and a light grey armchair beside it. Soft pale blue abstract background with faint house and city skyline silhouettes. "
          "Pastel palette: royal blue #0277D6, navy #12213A, white, light grey, warm cardboard. No people, no text other than 'StreamVans', no watermark, "
          "wide landscape composition 16:9, lots of clean white space, suitable as a small hero image.")


async def main():
    chat = LlmChat(api_key=os.getenv("EMERGENT_LLM_KEY"), session_id="sv-welcome-illustration", system_message="You are an illustrator.")
    chat.with_model("gemini", "gemini-3.1-flash-image-preview").with_params(modalities=["image", "text"])
    text, images = await chat.send_message_multimodal_response(UserMessage(text=PROMPT))
    print("text:", (text or "")[:80])
    if images:
        data = base64.b64decode(images[0]["data"])
        out = "/app/frontend/assets/images/welcome-van.png"
        with open(out, "wb") as f:
            f.write(data)
        print("saved", out, len(data), images[0]["mime_type"])


if __name__ == "__main__":
    asyncio.run(main())
