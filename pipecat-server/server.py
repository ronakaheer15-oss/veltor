import asyncio
import os
import time
from typing import Optional

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.frames.frames import EndFrame, LLMMessagesFrame, TextFrame, TranscriptionFrame
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.runner import PipelineRunner
from pipecat.pipeline.task import PipelineTask
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.services.cartesia import CartesiaTTSService
from pipecat.services.deepgram import DeepgramSTTService
from pipecat.transports.services.daily import DailyParams, DailyTransport

app = FastAPI(title="AI Executive Boardroom - Pipecat Voice Sidecar")


class StartCallRequest(BaseModel):
    boardroom_url: Optional[str] = None
    executive_id: str = "ceo"
    executive_name: str = "Aria Vance"
    executive_role: str = "CEO"
    company_name: str = "My Company"
    founder_name: str = "Founder"
    briefing_text: str = ""
    daily_api_key: Optional[str] = None
    stt_api_key: Optional[str] = None
    tts_api_key: Optional[str] = None


class BoardroomVoiceProcessor(FrameProcessor):
    """Bridges Pipecat STT transcriptions to the Boardroom /api/board/command endpoint."""

    def __init__(self, boardroom_url: str, executive_id: str):
        super().__init__()
        self.boardroom_url = boardroom_url.rstrip("/")
        self.executive_id = executive_id

    async def process_frame(self, frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, TranscriptionFrame) and frame.text.strip():
            user_text = frame.text.strip()
            reply_text = await self._ask_boardroom(user_text)
            await self.push_frame(TextFrame(reply_text), FrameDirection.DOWNSTREAM)
        else:
            await self.push_frame(frame, direction)

    async def _ask_boardroom(self, text: str) -> str:
        if not self.boardroom_url:
            return f"Heard: {text}. Connect BOARDROOM_URL to route live executive commands."
        try:
            async with httpx.AsyncClient(timeout=25.0) as client:
                res = await client.post(
                    f"{self.boardroom_url}/api/board/command",
                    json={
                        "message": text,
                        "targetExecutiveId": self.executive_id,
                        "channel": "boardroom",
                    },
                )
                if res.status_code != 200:
                    return "Sorry, I could not reach the boardroom right now."
                data = res.json()
                msgs = data.get("messages", [])
                exec_msgs = [m for m in msgs if m.get("senderType") == "executive"]
                if not exec_msgs:
                    return "Understood. I have logged that in the boardroom."
                return " ".join(
                    f"{m.get('executiveRole', 'Exec')} says: {m.get('content', '')}"
                    for m in exec_msgs
                )[:900]
        except Exception:
            return "Connection hiccup reaching the boardroom. Please repeat that."


async def create_daily_room(daily_key: str) -> tuple[str, str]:
    exp = int(time.time()) + 1800
    async with httpx.AsyncClient(timeout=15.0) as client:
        room_res = await client.post(
            "https://api.daily.co/v1/rooms",
            headers={"Authorization": f"Bearer {daily_key}"},
            json={"properties": {"exp": exp, "enable_chat": False}},
        )
        if room_res.status_code >= 400:
            raise HTTPException(status_code=400, detail=f"Daily room error: {room_res.text}")
        room_url = room_res.json()["url"]
        room_name = room_res.json()["name"]

        tok_res = await client.post(
            "https://api.daily.co/v1/meeting-tokens",
            headers={"Authorization": f"Bearer {daily_key}"},
            json={"properties": {"room_name": room_name, "is_owner": True, "exp": exp}},
        )
        if tok_res.status_code >= 400:
            raise HTTPException(status_code=400, detail=f"Daily token error: {tok_res.text}")
        token = tok_res.json()["token"]
        return room_url, token


async def run_pipecat_bot(
    room_url: str,
    token: str,
    req: StartCallRequest,
    stt_key: str,
    tts_key: str,
):
    transport = DailyTransport(
        room_url,
        token,
        f"{req.executive_role} · {req.executive_name}",
        DailyParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            vad_enabled=True,
            vad_analyzer=SileroVADAnalyzer(),
        ),
    )

    stt = DeepgramSTTService(api_key=stt_key)
    tts = CartesiaTTSService(
        api_key=tts_key,
        voice_id="79a125e8-cd45-4c13-8a67-188112f4dd22",
    )
    brain = BoardroomVoiceProcessor(
        boardroom_url=req.boardroom_url or os.getenv("BOARDROOM_URL", ""),
        executive_id=req.executive_id,
    )

    pipeline = Pipeline([transport.input(), stt, brain, tts, transport.output()])
    task = PipelineTask(pipeline)

    @transport.event_handler("on_first_participant_joined")
    async def on_joined(transport, participant):
        greeting = (
            f"Hi {req.founder_name}, this is {req.executive_name}, your {req.executive_role} "
            f"at {req.company_name}. {req.briefing_text}"
        ).strip()
        await task.queue_frames([TextFrame(greeting)])

    @transport.event_handler("on_participant_left")
    async def on_left(transport, participant, reason):
        await task.queue_frames([EndFrame()])

    runner = PipelineRunner()
    await runner.run(task)


@app.get("/health")
async def health():
    return {"ok": True, "service": "pipecat-voice-sidecar", "edge_tts": True}


@app.post("/edge-tts")
async def synthesize_edge_tts(payload: dict):
    """Zero-key Microsoft Edge TTS synthesis endpoint."""
    import edge_tts
    import io

    text = str(payload.get("text", "")).strip()
    voice = str(payload.get("voice", "en-US-AriaNeural")).strip()
    if not text:
        raise HTTPException(status_code=400, detail="text is required")

    communicate = edge_tts.Communicate(text[:1500], voice)
    buf = io.BytesIO()
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            buf.write(chunk["data"])
    from fastapi.responses import Response

    return Response(content=buf.getvalue(), media_type="audio/mpeg")


@app.post("/start-call")
async def start_call(req: StartCallRequest):
    daily_key = (req.daily_api_key or os.getenv("DAILY_API_KEY", "")).strip()
    stt_key = (req.stt_api_key or os.getenv("STT_API_KEY", "")).strip()
    tts_key = (req.tts_api_key or os.getenv("TTS_API_KEY", "")).strip()

    if not daily_key:
        raise HTTPException(status_code=400, detail="DAILY_API_KEY is required.")
    if not stt_key or not tts_key:
        raise HTTPException(status_code=400, detail="STT_API_KEY and TTS_API_KEY are required.")

    room_url, token = await create_daily_room(daily_key)
    asyncio.create_task(run_pipecat_bot(room_url, token, req, stt_key, tts_key))
    return {"ok": True, "roomUrl": room_url}
