#!/usr/bin/env python3
"""
generate_game_voices.py
-----------------------
Batch-generates a complete, legal, open-source GTA: San Andreas-style voice bank
for Protagonist, 6 Pedestrian Archetypes, Police Megaphone, and Police Scanner.

Primary backend : piper-tts (100% offline neural ONNX TTS)
Fallback 1      : edge-tts (requires internet)
Fallback 2      : pyttsx3  (offline OS SAPI/eSpeak/NSSpeech)
Post-processing : pydub    (bandpass 350-3200 Hz + crackle static for Police Scanner)

Usage:
    python generate_game_voices.py --out Assets/Audio/Voices --backend auto
"""

from __future__ import annotations

import argparse
import asyncio
import math
import os
import random
import subprocess
import sys
import wave
from pathlib import Path
from typing import Dict, List, Tuple

# Optional audio post-processing
try:
    from pydub import AudioSegment
    from pydub.generators import WhiteNoise

    HAS_PYDUB = True
except ImportError:
    HAS_PYDUB = False

# Optional backends
try:
    from piper import PiperVoice  # type: ignore

    HAS_PIPER = True
except ImportError:
    HAS_PIPER = False

try:
    import edge_tts  # type: ignore

    HAS_EDGE = True
except ImportError:
    HAS_EDGE = False

try:
    import pyttsx3  # type: ignore

    HAS_PYTTSX3 = True
except ImportError:
    HAS_PYTTSX3 = False


# ---------------------------------------------------------------------------
# Voice Manifest (Protagonist, 6 Pedestrian Archetypes, Police, Scanner)
# ---------------------------------------------------------------------------
VOICE_LINES: Dict[str, Dict[str, List[Tuple[str, str]]]] = {
    "Protagonist": {
        "carjack": [
            ("cj_jack_01", "Sorry, friend—I really need this ride."),
            ("cj_jack_02", "Out the car, quick! Keep it moving!"),
            ("cj_jack_03", "Emergency borrow, don't take it personal."),
        ],
        "taunt": [
            ("cj_taunt_01", "You picked the wrong block tonight!"),
            ("cj_taunt_02", "Black Crown's run is over in Accra."),
            ("cj_taunt_03", "Stay down if you know what's good for you!"),
        ],
        "reply_positive": [
            ("cj_yes_01", "Appreciate you, boss. Good looking out."),
            ("cj_yes_02", "Yeah, I hear you loud and clear."),
            ("cj_yes_03", "Respect. Stay safe out here."),
        ],
        "reply_negative": [
            ("cj_no_01", "Man, forget all that noise."),
            ("cj_no_02", "Not my problem. Move along."),
            ("cj_no_03", "Nah, save that talk for somebody else."),
        ],
        "hurt": [
            ("cj_hurt_01", "Ah! Watch it!"),
            ("cj_hurt_02", "Ugh, that grazed me!"),
            ("cj_hurt_03", "Dammit, I'm taking fire!"),
        ],
    },
    "Ped_Vendor": {
        "greet": [("v_greet_01", "Chale, fresh goods right here!"), ("v_greet_02", "Easy boss, how's the day?")],
        "bump": [("v_bump_01", "Hey! Watch the stall!"), ("v_bump_02", "Careful, man! You nearly spilled everything.")],
        "flee": [("v_flee_01", "Run! Gunshots by the market!"), ("v_flee_02", "Somebody call the patrol!")],
        "carjack": [("v_jack_01", "Hey! That's my delivery van!"), ("v_jack_02", "Stop him! Thief!")],
        "chatter": [("v_chat_01", "Black Crown shut the power off again."), ("v_chat_02", "Prices going crazy since dumsor hit.")],
    },
    "Ped_Commuter": {
        "greet": [("c_greet_01", "Afternoon! Hot one today."), ("c_greet_02", "Going my way?")],
        "bump": [("c_bump_01", "Excuse you! Look where you're going."), ("c_bump_02", "Whoa, slow down!")],
        "flee": [("c_flee_01", "Get down! Shots fired!"), ("c_flee_02", "Move, move, move!")],
        "carjack": [("c_jack_01", "Get out of my taxi!"), ("c_jack_02", "No, please—I just paid that off!")],
        "chatter": [("c_chat_01", "Ring Road traffic is backed up again."), ("c_chat_02", "Did you hear sirens near Independence Ave?")],
    },
    "Ped_Fisher": {
        "greet": [("f_greet_01", "Big tide off Jamestown today."), ("f_greet_02", "Safe travels along the coast.")],
        "bump": [("f_bump_01", "Hey, mind the nets!"), ("f_bump_02", "Steady on your feet, friend.")],
        "flee": [("f_flee_01", "Back to the harbor! Run!"), ("f_flee_02", "Take cover by the seawall!")],
        "carjack": [("f_jack_01", "Not my truck, man!"), ("f_jack_02", "Hey! Police! Stop that car!")],
        "chatter": [("f_chat_01", "Light plane fueled up near the shore road."), ("f_chat_02", "Good catch before the storm rolls in.")],
    },
    "Ped_Executive": {
        "greet": [("e_greet_01", "Good day. Busy schedule."), ("e_greet_02", "Watch the traffic at North Ridge.")],
        "bump": [("e_bump_01", "Hey! This suit isn't cheap!"), ("e_bump_02", "Honestly, have some manners!")],
        "flee": [("e_flee_01", "Security! Get me out of here!"), ("e_flee_02", "Oh no, run!")],
        "carjack": [("e_jack_01", "That's a company SUV! Stop!"), ("e_jack_02", "You won't get far in that!")],
        "chatter": [("e_chat_01", "The board is panicking about the blackout."), ("e_chat_02", "Need to clear this district before nightfall.")],
    },
    "Ped_Lookout": {
        "greet": [("l_greet_01", "You got nerve walking here."), ("l_greet_02", "Keep it quiet, brother.")],
        "bump": [("l_bump_01", "Back up before we have a problem."), ("l_bump_02", "Check yourself, man.")],
        "flee": [("l_flee_01", "It's hot! Bounce!"), ("l_flee_02", "Five-oh rolling in! Move!")],
        "carjack": [("l_jack_01", "Wrong whip to jack, fool!"), ("l_jack_02", "You dead when my crew sees this!")],
        "chatter": [("l_chat_01", "Extra gear tucked around the inner corners."), ("l_chat_02", "Keep your eyes peeled for black SUVs.")],
    },
    "Ped_Student": {
        "greet": [("s_greet_01", "Yo, cool jacket!"), ("s_greet_02", "Headed down to the beach?")],
        "bump": [("s_bump_01", "Whoa—my bad, man!"), ("s_bump_02", "Yo, easy!")],
        "flee": [("s_flee_01", "Yo, run! They're shooting!"), ("s_flee_02", "Get inside, hurry!")],
        "carjack": [("s_jack_01", "Hey! That's my bike!"), ("s_jack_02", "Bro, seriously?!")],
        "chatter": [("s_chat_01", "Did you catch Highlife Groove last night?"), ("s_chat_02", "That power outage ruined my whole stream.")],
    },
    "Police_Megaphone": {
        "warning": [
            ("cop_warn_01", "Police! Pull over the vehicle immediately!"),
            ("cop_warn_02", "Drop your weapon and get on the ground!"),
            ("cop_warn_03", "Step out of the vehicle with your hands visible!"),
            ("cop_warn_04", "Final warning! Cease resistance now!"),
        ],
    },
    "Police_Scanner": {
        "intro": [
            ("sc_intro_01", "Attention all units."),
            ("sc_intro_02", "Dispatch to patrol, code three."),
            ("sc_intro_03", "All available cars respond."),
        ],
        "crime": [
            ("sc_crime_01", "We have a 10-31, shots fired."),
            ("sc_crime_02", "Reported grand theft auto in progress."),
            ("sc_crime_03", "Multiple explosions reported."),
            ("sc_crime_04", "Suspect evading arrest at high speed."),
        ],
        "vehicle": [
            ("sc_veh_01", "Suspect in a stolen yellow taxi."),
            ("sc_veh_02", "Suspect in a dark sedan."),
            ("sc_veh_03", "Suspect driving a black SUV."),
            ("sc_veh_04", "Suspect on foot, armed and dangerous."),
            ("sc_veh_05", "Suspect airborne in a light aircraft."),
        ],
        "district": [
            ("sc_dist_01", "Near Makola Market."),
            ("sc_dist_02", "Along Independence Avenue."),
            ("sc_dist_03", "Proceeding toward North Ridge."),
            ("sc_dist_04", "Heading south to Jamestown Beach."),
            ("sc_dist_05", "Intercept on the outer ring road."),
        ],
    },
}

# Suggested Piper ONNX voice names (user can download any subset)
PIPER_VOICE_MAP: Dict[str, str] = {
    "Protagonist": "en_US-ryan-medium",
    "Ped_Vendor": "en_GB-alba-medium",
    "Ped_Commuter": "en_US-amy-medium",
    "Ped_Fisher": "en_GB-northern_english_male-medium",
    "Ped_Executive": "en_GB-cori-medium",
    "Ped_Lookout": "en_US-joe-medium",
    "Ped_Student": "en_US-lessac-medium",
    "Police_Megaphone": "en_US-john-medium",
    "Police_Scanner": "en_US-kathleen-low",
}

EDGE_VOICE_MAP: Dict[str, str] = {
    "Protagonist": "en-US-GuyNeural",
    "Ped_Vendor": "en-GH-EsiNeural",
    "Ped_Commuter": "en-US-AriaNeural",
    "Ped_Fisher": "en-GH-KwameNeural",
    "Ped_Executive": "en-GB-LibbyNeural",
    "Ped_Lookout": "en-US-ChristopherNeural",
    "Ped_Student": "en-US-JennyNeural",
    "Police_Megaphone": "en-US-EricNeural",
    "Police_Scanner": "en-US-SteffanNeural",
}


# ---------------------------------------------------------------------------
# Radio / Megaphone Post-Processing (bandpass + static crackle + squelch)
# ---------------------------------------------------------------------------
def apply_police_radio_fx(wav_path: Path, is_megaphone: bool = False) -> None:
    if not HAS_PYDUB:
        return
    try:
        seg = AudioSegment.from_wav(str(wav_path))
        if is_megaphone:
            fx = seg.high_pass_filter(520).low_pass_filter(2900) + 3
            fx.export(str(wav_path), format="wav")
            return

        # Classic GTA SA scanner bandpass (380 Hz - 3100 Hz)
        voice = seg.high_pass_filter(380).low_pass_filter(3100) + 2
        # Soft background static hiss + brief squelch pop at end
        noise = WhiteNoise().to_audio_segment(duration=len(voice) + 180) - 29
        squelch = WhiteNoise().to_audio_segment(duration=90).high_pass_filter(1800) - 16

        # Pad slight leading static & trailing squelch click
        padded = AudioSegment.silent(duration=80) + voice + AudioSegment.silent(duration=100)
        mixed = padded.overlay(noise).append(squelch, crossfade=12)
        mixed.export(str(wav_path), format="wav")
    except Exception as exc:
        print(f"  [warn] FX skipped for {wav_path.name}: {exc}")


def write_silence_beep_wav(path: Path, freq: float = 440.0, duration: float = 0.25) -> None:
    """Absolute last-resort placeholder beep if no TTS engine is installed."""
    sr = 22050
    n_samples = int(sr * duration)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        frames = bytearray()
        for i in range(n_samples):
            env = math.sin(math.pi * i / n_samples)
            val = int(env * 8000 * math.sin(2.0 * math.pi * freq * i / sr))
            frames.extend(val.to_bytes(2, byteorder="little", signed=True))
        wf.writeframes(frames)


# ---------------------------------------------------------------------------
# Synthesis Backends
# ---------------------------------------------------------------------------
def synth_piper(voice_name: str, text: str, out_wav: Path, models_dir: Path, cache: dict) -> bool:
    if not HAS_PIPER:
        return False
    model_path = models_dir / f"{voice_name}.onnx"
    if not model_path.exists():
        # Try fallback model in models_dir
        any_onnx = next(models_dir.glob("*.onnx"), None)
        if not any_onnx:
            return False
        model_path = any_onnx
    key = str(model_path)
    if key not in cache:
        cache[key] = PiperVoice.load(key)
    with wave.open(str(out_wav), "wb") as wf:
        cache[key].synthesize_wav(text, wf)
    return True


async def synth_edge(voice_name: str, text: str, out_wav: Path) -> bool:
    if not HAS_EDGE:
        return False
    tmp_mp3 = out_wav.with_suffix(".mp3")
    comm = edge_tts.Communicate(text, voice_name)
    await comm.save(str(tmp_mp3))
    if HAS_PYDUB:
        AudioSegment.from_mp3(str(tmp_mp3)).set_channels(1).set_frame_rate(22050).export(
            str(out_wav), format="wav"
        )
        tmp_mp3.unlink(missing_ok=True)
    else:
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(tmp_mp3), "-ar", "22050", "-ac", "1", str(out_wav)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        tmp_mp3.unlink(missing_ok=True)
    return out_wav.exists()


def synth_pyttsx3(text: str, out_wav: Path, voice_idx: int, engine) -> bool:
    if not HAS_PYTTSX3 or engine is None:
        return False
    voices = engine.getProperty("voices") or []
    if voices:
        engine.setProperty("voice", voices[voice_idx % len(voices)].id)
    engine.setProperty("rate", 165 + (voice_idx % 4) * 12)
    engine.save_to_file(text, str(out_wav))
    engine.runAndWait()
    return out_wav.exists()


def pick_backend(requested: str) -> str:
    if requested != "auto":
        return requested
    if HAS_PIPER:
        return "piper"
    if HAS_EDGE:
        return "edge"
    if HAS_PYTTSX3:
        return "pyttsx3"
    return "fallback"


def main() -> None:
    parser = argparse.ArgumentParser(description="Batch-generate GTA SA-style voice lines.")
    parser.add_argument("--out", default="Assets/Audio/Voices", help="Output directory")
    parser.add_argument("--models", default="tools/audio/piper_models", help="Piper .onnx folder")
    parser.add_argument(
        "--backend", choices=["auto", "piper", "edge", "pyttsx3"], default="auto"
    )
    args = parser.parse_args()

    out_root = Path(args.out)
    models_dir = Path(args.models)
    backend = pick_backend(args.backend)
    print(f"[VoiceGen] Backend={backend} | pydub={'ON' if HAS_PYDUB else 'OFF'} | Out={out_root}")
    if not HAS_PYDUB:
        print("[VoiceGen] Tip: pip install pydub  (plus ffmpeg) for police radio bandpass + static FX.")

    piper_cache: dict = {}
    pyttsx_engine = pyttsx3.init() if backend == "pyttsx3" and HAS_PYTTSX3 else None
    total = 0

    for a_idx, (archetype, categories) in enumerate(VOICE_LINES.items()):
        for cat, lines in categories.items():
            folder = out_root / archetype / cat
            folder.mkdir(parents=True, exist_ok=True)
            for clip_id, text in lines:
                wav_path = folder / f"{clip_id}.wav"
                ok = False
                if backend == "piper":
                    ok = synth_piper(PIPER_VOICE_MAP[archetype], text, wav_path, models_dir, piper_cache)
                elif backend == "edge":
                    ok = asyncio.run(synth_edge(EDGE_VOICE_MAP[archetype], text, wav_path))
                elif backend == "pyttsx3":
                    ok = synth_pyttsx3(text, wav_path, a_idx, pyttsx_engine)

                if not ok:
                    write_silence_beep_wav(wav_path, freq=320 + random.randint(0, 260))

                if archetype == "Police_Scanner":
                    apply_police_radio_fx(wav_path, is_megaphone=False)
                elif archetype == "Police_Megaphone":
                    apply_police_radio_fx(wav_path, is_megaphone=True)

                total += 1
                print(f"  -> {wav_path.relative_to(out_root)}  ({text[:44]})")

    print(f"[VoiceGen] Done! Generated {total} clips in {out_root}")


if __name__ == "__main__":
    main()
