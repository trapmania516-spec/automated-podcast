#!/usr/bin/env python3
"""Optimize the existing featured R2 video for fast HTML5 playback."""

from __future__ import annotations

import base64
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

import requests

ORIGIN = "https://casualjobskenya.co.ke"
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
PUBLIC_KEY = os.environ.get(
    "SUPABASE_ANON_KEY",
    "sb_publishable_sKap4qPT7xm40wnY5VVqVQ_-5Tu1iKI",
).strip()
PUBLIC_ENDPOINT = SUPABASE_URL + "/functions/v1/featured-video"
ADMIN_ENDPOINT = SUPABASE_URL + "/functions/v1/featured-video-r2"
SESSION = requests.Session()
SESSION.headers.update({"Origin": ORIGIN})


def public_headers() -> dict[str, str]:
    return {"apikey": PUBLIC_KEY, "Accept": "application/json"}


def admin_headers() -> dict[str, str]:
    return {
        "apikey": PUBLIC_KEY,
        "x-automation-token": SERVICE_KEY,
        "Content-Type": "application/json",
        "Accept": "application/json",
    }


def call_admin(action: str, **payload: Any) -> dict[str, Any]:
    response = SESSION.post(
        ADMIN_ENDPOINT,
        headers=admin_headers(),
        json={"action": action, **payload},
        timeout=(30, 300),
    )
    try:
        data = response.json()
    except ValueError:
        data = {}
    if not response.ok:
        raise RuntimeError(
            f"R2 upload action {action} failed ({response.status_code}): "
            + str(data.get("error") or response.text[:500])
        )
    return data


def run(command: list[str]) -> str:
    result = subprocess.run(
        command,
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    if result.stderr.strip():
        print(result.stderr[-1800:], flush=True)
    return result.stdout


def probe(path: Path) -> dict[str, Any]:
    raw = run([
        "ffprobe", "-v", "error", "-show_streams", "-show_format",
        "-of", "json", str(path),
    ])
    return json.loads(raw)


def download_video(url: str, destination: Path) -> int:
    total = 0
    with SESSION.get(url, stream=True, timeout=(30, 300)) as response:
        response.raise_for_status()
        with destination.open("wb") as out:
            for chunk in response.iter_content(chunk_size=8 * 1024 * 1024):
                if not chunk:
                    continue
                out.write(chunk)
                total += len(chunk)
                if total and total % (128 * 1024 * 1024) < len(chunk):
                    print(f"Downloaded {total / 1024 / 1024:.0f} MiB", flush=True)
    if total == 0:
        raise RuntimeError("The existing R2 video returned an empty file.")
    return total


def make_web_mp4(source: Path, destination: Path) -> None:
    metadata = probe(source)
    streams = metadata.get("streams") or []
    video = next((item for item in streams if item.get("codec_type") == "video"), None)
    audio = next((item for item in streams if item.get("codec_type") == "audio"), None)
    if not video:
        raise RuntimeError("The uploaded file does not contain a video stream.")

    width = int(video.get("width") or 0)
    height = int(video.get("height") or 0)
    codec = str(video.get("codec_name") or "").lower()
    pixel_format = str(video.get("pix_fmt") or "").lower()
    audio_codec = str(audio.get("codec_name") or "").lower() if audio else None
    already_browser_friendly = (
        codec == "h264"
        and pixel_format in {"yuv420p", "yuvj420p"}
        and (audio is None or audio_codec == "aac")
        and width <= 1920
        and height <= 1080
    )

    if already_browser_friendly:
        print("Video already uses browser-friendly H.264/AAC; moving MP4 index to the front.", flush=True)
        run([
            "ffmpeg", "-hide_banner", "-y", "-i", str(source),
            "-map", "0:v:0", "-map", "0:a?",
            "-c", "copy", "-movflags", "+faststart",
            "-metadata", "title=AI Money Classroom",
            str(destination),
        ])
    else:
        print("Converting to H.264/AAC at a maximum 1080p with MP4 fast-start.", flush=True)
        run([
            "ffmpeg", "-hide_banner", "-y", "-i", str(source),
            "-map", "0:v:0", "-map", "0:a?",
            "-vf",
            "scale=w='min(1920,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease,"
            "scale=trunc(iw/2)*2:trunc(ih/2)*2",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart",
            "-metadata", "title=AI Money Classroom",
            str(destination),
        ])

    output = probe(destination)
    out_streams = output.get("streams") or []
    out_video = next((item for item in out_streams if item.get("codec_type") == "video"), None)
    out_audio = next((item for item in out_streams if item.get("codec_type") == "audio"), None)
    if not out_video or out_video.get("codec_name") != "h264":
        raise RuntimeError("The optimized output did not validate as H.264 video.")
    if out_video.get("pix_fmt") not in {"yuv420p", "yuvj420p"}:
        raise RuntimeError("The optimized output is not in a browser-friendly pixel format.")
    if out_audio and out_audio.get("codec_name") != "aac":
        raise RuntimeError("The optimized output audio is not AAC.")
    print(
        f"Optimized MP4 verified: {out_video.get('width')}x{out_video.get('height')}, "
        f"{destination.stat().st_size / 1024 / 1024:.1f} MiB",
        flush=True,
    )


def make_thumbnail(video: Path, destination: Path) -> bytes:
    metadata = probe(video)
    duration = float((metadata.get("format") or {}).get("duration") or 0)
    timestamp = min(2.0, max(0.2, duration * 0.06)) if duration else 1.0
    run([
        "ffmpeg", "-hide_banner", "-y", "-ss", str(timestamp), "-i", str(video),
        "-frames:v", "1", "-update", "1",
        "-vf", "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease",
        "-q:v", "5", str(destination),
    ])
    if not destination.exists():
        raise RuntimeError("FFmpeg did not create a thumbnail from the video.")
    data = destination.read_bytes()
    if len(data) > 500 * 1024:
        run([
            "ffmpeg", "-hide_banner", "-y", "-i", str(video),
            "-frames:v", "1", "-update", "1",
            "-vf", "scale=w='min(960,iw)':h='min(540,ih)':force_original_aspect_ratio=decrease",
            "-q:v", "8", str(destination),
        ])
        data = destination.read_bytes()
    if len(data) > 500 * 1024:
        raise RuntimeError("The generated video-frame thumbnail exceeds the 500 KB upload limit.")
    return data


def upload_multipart(
    file_path: Path,
    title: str,
    thumbnail_bytes: bytes,
) -> dict[str, Any]:
    size = file_path.stat().st_size
    created = call_admin(
        "featured-video-multipart-create",
        title=title,
        fileType="video/mp4",
        fileSize=size,
    )
    path = str(created.get("path") or "")
    upload_id = str(created.get("uploadId") or "")
    part_size = int(created.get("partSize") or 0)
    part_count = int(created.get("partCount") or 0)
    if not path or not upload_id or part_size <= 0 or part_count <= 0:
        raise RuntimeError("R2 did not return valid multipart upload details.")

    completed: list[dict[str, Any]] = []
    try:
        with file_path.open("rb") as source:
            for part_number in range(1, part_count + 1):
                chunk = source.read(part_size)
                if not chunk:
                    raise RuntimeError(f"Video part {part_number} was unexpectedly empty.")
                signed = call_admin(
                    "featured-video-part-url",
                    path=path,
                    uploadId=upload_id,
                    partNumber=part_number,
                )
                upload_url = str(signed.get("uploadUrl") or "")
                if not upload_url:
                    raise RuntimeError(f"R2 did not provide a signed URL for part {part_number}.")
                response = requests.put(
                    upload_url,
                    data=chunk,
                    headers={"Content-Type": "application/octet-stream"},
                    timeout=(30, 900),
                )
                response.raise_for_status()
                etag = response.headers.get("ETag")
                if not etag:
                    raise RuntimeError(f"R2 did not return an ETag for part {part_number}.")
                completed.append({"PartNumber": part_number, "ETag": etag})
                print(f"Uploaded optimized part {part_number}/{part_count}", flush=True)

        thumbnail_data_url = "data:image/jpeg;base64," + base64.b64encode(thumbnail_bytes).decode("ascii")
        return call_admin(
            "featured-video-multipart-complete",
            title=title,
            fileType="video/mp4",
            fileSize=size,
            path=path,
            uploadId=upload_id,
            partSize=part_size,
            parts=completed,
            thumbnailDataUrl=thumbnail_data_url,
            playbackOptimized=True,
            reuseLibraryVideoId=True,
        )
    except Exception:
        try:
            call_admin("featured-video-multipart-abort", path=path, uploadId=upload_id)
        except Exception:
            pass
        raise


def main() -> None:
    if not SUPABASE_URL or not SERVICE_KEY:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured.")

    response = SESSION.get(
        PUBLIC_ENDPOINT,
        headers=public_headers(),
        timeout=(30, 90),
    )
    response.raise_for_status()
    featured = response.json()

    if not featured.get("active") or not featured.get("videoUrl") or not featured.get("videoId"):
        print("No active featured MP4 is available to optimize.", flush=True)
        return
    if featured.get("playbackOptimized") is True:
        print("The featured MP4 is already optimized. No upload is needed.", flush=True)
        return

    print(f"Preparing: {featured.get('title')}", flush=True)
    with tempfile.TemporaryDirectory(prefix="featured-video-optimize-") as temp:
        folder = Path(temp)
        source = folder / "source-video"
        output = folder / "optimized.mp4"
        thumbnail = folder / "video-frame.jpg"
        original_size = download_video(str(featured["videoUrl"]), source)
        print(f"Downloaded existing R2 object: {original_size / 1024 / 1024:.1f} MiB", flush=True)
        make_web_mp4(source, output)
        frame_bytes = make_thumbnail(output, thumbnail)
        result = upload_multipart(output, str(featured.get("title") or "AI Money Classroom"), frame_bytes)
        if result.get("success") is not True:
            raise RuntimeError("The optimized MP4 upload did not return success.")
        print("Featured video replaced with a fast-start MP4; the same library ID and comments were preserved.", flush=True)
        print("A real frame from the optimized video was saved as its card thumbnail.", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Featured video optimization failed: {exc}", file=sys.stderr, flush=True)
        raise
