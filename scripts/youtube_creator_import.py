#!/usr/bin/env python3
"""Import permitted YouTube creator uploads into the Casual Jobs AI video library."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import requests

SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
EDGE_URL = SUPABASE_URL + "/functions/v1/featured-video-r2"
SITE_ORIGIN = "https://casualjobskenya.co.ke"
INITIAL_IMPORT_LIMIT = 10
DAILY_SCAN_LIMIT = int(os.getenv("YOUTUBE_DAILY_SCAN_LIMIT", "50"))
MAX_CHANNELS = 3
REQUEST_TIMEOUT = (30, 180)
YOUTUBE_COOKIE_ARGS: list[str] = []
YT_DLP_BINARY = (
    os.getenv("YT_DLP_PATH", "").strip()
    or shutil.which("yt-dlp.exe")
    or shutil.which("yt-dlp")
    or ("yt-dlp.exe" if os.name == "nt" else "yt-dlp")
)
YT_DLP_COMMAND = [YT_DLP_BINARY]
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,64}$")

REST_HEADERS = {
    "apikey": SUPABASE_SERVICE_ROLE_KEY,
    "Authorization": "Bearer " + SUPABASE_SERVICE_ROLE_KEY,
    "Content-Type": "application/json",
}
EDGE_HEADERS = {
    **REST_HEADERS,
    "Origin": SITE_ORIGIN,
}


def log(message: str) -> None:
    print(datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC") + " | " + message, flush=True)


def rest_url(table: str) -> str:
    return SUPABASE_URL + "/rest/v1/" + table


def rest_get(table: str, params: dict[str, str]) -> list[dict[str, Any]]:
    response = requests.get(rest_url(table), headers=REST_HEADERS, params=params, timeout=REQUEST_TIMEOUT)
    response.raise_for_status()
    result = response.json()
    if not isinstance(result, list):
        raise RuntimeError("Supabase returned an unexpected response for " + table)
    return result


def rest_patch(table: str, row_id: str, payload: dict[str, Any]) -> None:
    response = requests.patch(
        rest_url(table) + "?id=eq." + row_id,
        headers={**REST_HEADERS, "Prefer": "return=minimal"},
        json=payload,
        timeout=REQUEST_TIMEOUT,
    )
    response.raise_for_status()


def edge_post(payload: dict[str, Any]) -> dict[str, Any]:
    response = requests.post(EDGE_URL, headers=EDGE_HEADERS, json=payload, timeout=REQUEST_TIMEOUT)
    if not response.ok:
        try:
            message = response.json().get("error", response.text)
        except ValueError:
            message = response.text
        raise RuntimeError("Video service returned HTTP " + str(response.status_code) + ": " + str(message))
    data = response.json()
    if not isinstance(data, dict):
        raise RuntimeError("Video service returned an unexpected response.")
    return data


def run_json(command: list[str], timeout: int = 180) -> dict[str, Any]:
    result = subprocess.run(command, capture_output=True, text=True, timeout=timeout, check=False)
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "Command failed").strip()
        raise RuntimeError(detail[-1200:])
    try:
        payload = json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError("Could not read downloader metadata: " + str(exc)) from exc
    if not isinstance(payload, dict):
        raise RuntimeError("Downloader returned an unexpected metadata object.")
    return payload


def stable_channel_id(channel_url: str) -> str:
    return "yt_" + hashlib.sha256(channel_url.encode("utf-8")).hexdigest()[:24]


def discover_channel(channel: dict[str, Any], limit: int) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    payload = run_json([
        *YT_DLP_COMMAND,
        *YOUTUBE_COOKIE_ARGS,
        "--no-warnings",
        "--ignore-errors",
        "--flat-playlist",
        "--skip-download",
        "--dump-single-json",
        "--playlist-end",
        str(limit),
        channel["channel_url"],
    ], timeout=240)
    entries = payload.get("entries") or []
    videos = [entry for entry in entries if isinstance(entry, dict) and entry.get("id")]
    return payload, videos


def existing_video_ids(video_ids: list[str]) -> set[str]:
    if not video_ids:
        return set()
    # YouTube IDs contain only URL-safe characters, so they can safely be
    # placed inside PostgREST's in.(...) filter expression.
    params = {
        "select": "source_video_id",
        "source_platform": "eq.youtube",
        "source_video_id": "in.(" + ",".join(video_ids) + ")",
    }
    rows = rest_get("ai_learning_videos", params)
    return {str(row["source_video_id"]) for row in rows if row.get("source_video_id")}


def get_video_details(video_url: str) -> dict[str, Any]:
    return run_json([
        *YT_DLP_COMMAND, *YOUTUBE_COOKIE_ARGS, "--no-warnings", "--no-playlist", "--skip-download",
        "--dump-single-json", video_url,
    ], timeout=180)


def download_video(video_url: str, video_id: str, workdir: Path) -> Path:
    output_template = str(workdir / (video_id + ".%(ext)s"))
    subprocess.run([
        *YT_DLP_COMMAND, *YOUTUBE_COOKIE_ARGS, "--no-warnings", "--no-playlist",
        "--format", "bv*+ba/b",
        "--merge-output-format", "mkv",
        "--output", output_template,
        video_url,
    ], check=True, timeout=5400, capture_output=True, text=True)
    candidates = [
        path for path in workdir.glob(video_id + ".*")
        if path.is_file() and path.suffix.lower() not in (".json", ".part", ".ytdl")
    ]
    if not candidates:
        raise RuntimeError("yt-dlp completed but no downloaded video file was found.")
    return max(candidates, key=lambda path: path.stat().st_size)


def make_fast_start_mp4(source: Path, destination: Path) -> None:
    probe = subprocess.run([
        "ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name",
        "-of", "json", str(source),
    ], capture_output=True, text=True, check=True, timeout=120)
    streams = json.loads(probe.stdout).get("streams", [])
    video_stream = next((item for item in streams if item.get("codec_type") == "video"), None)
    if not video_stream:
        raise RuntimeError("Downloaded file has no video stream.")
    audio_stream = next((item for item in streams if item.get("codec_type") == "audio"), None)

    # Avoid a needless video re-encode when the creator's file is already
    # browser-friendly H.264. Otherwise convert to H.264/AAC and move the MP4
    # index to the beginning for faster playback startup.
    if video_stream.get("codec_name") == "h264":
        video_args = ["-c:v", "copy"]
    else:
        video_args = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p"]

    audio_args = ["-c:a", "aac", "-b:a", "128k"] if audio_stream else ["-an"]
    command = [
        "ffmpeg", "-y", "-i", str(source),
        *video_args, *audio_args,
        "-movflags", "+faststart",
        "-map_metadata", "-1",
        str(destination),
    ]
    subprocess.run(command, capture_output=True, text=True, check=True, timeout=5400)
    if not destination.exists() or destination.stat().st_size < 1024:
        raise RuntimeError("MP4 conversion did not produce a valid video file.")


def upload_to_library(
    file_path: Path,
    title: str,
    description: str,
    category: str,
    video_id: str,
    channel_id: str,
    channel_name: str,
    source_url: str,
    thumbnail_url: str,
) -> None:
    file_size = file_path.stat().st_size
    created = edge_post({
        "action": "learning-video-multipart-create",
        "title": title[:140],
        "description": description[:4000],
        "category": category,
        "fileType": "video/mp4",
        "fileSize": file_size,
    })
    path = created.get("path")
    upload_id = created.get("uploadId")
    part_size = int(created.get("partSize") or 0)
    part_count = int(created.get("partCount") or 0)
    if not path or not upload_id or part_size < 5 * 1024 * 1024 or part_count < 1:
        raise RuntimeError("R2 did not return valid multipart upload details.")

    completed_parts: list[dict[str, Any]] = []
    try:
        with file_path.open("rb") as handle:
            for part_number in range(1, part_count + 1):
                chunk = handle.read(part_size)
                if not chunk:
                    raise RuntimeError("Video file ended before all R2 parts were read.")
                last_error: Exception | None = None
                for attempt in range(3):
                    try:
                        signed = edge_post({
                            "action": "learning-video-part-url",
                            "path": path,
                            "uploadId": upload_id,
                            "partNumber": part_number,
                        })
                        upload_url = signed.get("uploadUrl")
                        if not upload_url:
                            raise RuntimeError("R2 did not return a signed upload URL.")
                        response = requests.put(
                            upload_url,
                            data=chunk,
                            headers={"Content-Length": str(len(chunk))},
                            timeout=(60, 900),
                        )
                        response.raise_for_status()
                        etag = response.headers.get("ETag")
                        if not etag:
                            raise RuntimeError("R2 did not return the ETag for part " + str(part_number))
                        completed_parts.append({"PartNumber": part_number, "ETag": etag})
                        log("Uploaded " + str(part_number) + "/" + str(part_count) + " parts for " + video_id)
                        last_error = None
                        break
                    except Exception as exc:  # retry transient signed URL/network failures
                        last_error = exc
                        if attempt < 2:
                            time.sleep(2 * (attempt + 1))
                if last_error:
                    raise last_error

        result = edge_post({
            "action": "learning-video-multipart-complete",
            "title": title[:140],
            "description": description[:4000],
            "category": category,
            "fileType": "video/mp4",
            "fileSize": file_size,
            "path": path,
            "uploadId": upload_id,
            "partSize": part_size,
            "parts": completed_parts,
            "sourcePlatform": "youtube",
            "sourceVideoId": video_id,
            "sourceChannelId": channel_id,
            "sourceChannelName": channel_name[:200],
            "sourceVideoUrl": source_url,
            "thumbnailUrl": thumbnail_url,
        })
        if result.get("success") is not True:
            raise RuntimeError("The video service did not confirm the completed upload.")
    except Exception:
        try:
            edge_post({"action": "learning-video-multipart-abort", "path": path, "uploadId": upload_id})
        except Exception as abort_error:
            log("Warning: could not abort incomplete R2 upload: " + str(abort_error))
        raise


def import_one_video(
    entry: dict[str, Any],
    channel: dict[str, Any],
    channel_id: str,
    channel_name: str,
    workdir: Path,
) -> bool:
    video_id = str(entry.get("id") or "").strip()
    if not VIDEO_ID_RE.fullmatch(video_id):
        log("Skipping a channel entry with an invalid video ID.")
        return False

    source_url = "https://www.youtube.com/watch?v=" + video_id
    details = get_video_details(source_url)
    availability = str(details.get("availability") or "").lower()
    live_status = str(details.get("live_status") or "").lower()
    if availability in {"private", "needs_auth", "subscriber_only", "premium_only", "needs_subscription"}:
        log("Skipping unavailable or restricted video " + video_id)
        return False
    if live_status in {"is_live", "is_upcoming"} or details.get("is_live") is True:
        log("Skipping live/upcoming stream " + video_id)
        return False

    title = str(details.get("title") or entry.get("title") or "AI learning video").strip()
    description = str(details.get("description") or "").strip()
    video_channel_name = str(details.get("channel") or details.get("uploader") or channel_name).strip()
    # Prefer the creator's actual highest-resolution YouTube video thumbnail.
    # Only use YouTube's image CDN; fall back to its standard hq thumbnail.
    thumbnail_candidates = []
    if details.get("thumbnail"):
        thumbnail_candidates.append(details["thumbnail"])
    for item in details.get("thumbnails") or []:
        if isinstance(item, dict) and item.get("url"):
            thumbnail_candidates.append(item["url"])
    thumbnail_url = ""
    for candidate in reversed(thumbnail_candidates):
        try:
            from urllib.parse import urlparse
            parsed = urlparse(str(candidate))
            if parsed.scheme == "https" and parsed.hostname == "i.ytimg.com" and parsed.path.startswith("/vi/"):
                thumbnail_url = str(candidate)
                break
        except Exception:
            continue
    if not thumbnail_url:
        thumbnail_url = "https://i.ytimg.com/vi/" + video_id + "/hqdefault.jpg"
    title = title[:140] if len(title) >= 3 else ("AI learning video " + video_id)
    description = description[:4000]

    with tempfile.TemporaryDirectory(prefix=video_id + "-", dir=str(workdir)) as video_temp:
        video_dir = Path(video_temp)
        downloaded = download_video(source_url, video_id, video_dir)
        mp4_path = video_dir / (video_id + "-web.mp4")
        make_fast_start_mp4(downloaded, mp4_path)
        upload_to_library(
            mp4_path, title, description, str(channel["category"]),
            video_id, channel_id, video_channel_name or channel_name, source_url, thumbnail_url,
        )
    log("Published: " + title)
    return True


def process_channel(channel: dict[str, Any]) -> tuple[int, int]:
    channel_id = str(channel.get("channel_id") or "").strip()
    channel_name = str(channel.get("channel_name") or "").strip()
    initial_done = channel.get("initial_import_complete") is True
    scan_limit = DAILY_SCAN_LIMIT if initial_done else INITIAL_IMPORT_LIMIT
    channel_url = str(channel["channel_url"])
    log("Checking " + (channel_name or channel_url) + " (scan up to " + str(scan_limit) + " videos)")

    try:
        channel_info, entries = discover_channel(channel, scan_limit)
        channel_id = (
            str(channel_info.get("channel_id") or "").strip()
            or next((str(item.get("channel_id") or "").strip() for item in entries if item.get("channel_id")), "")
            or channel_id
            or stable_channel_id(channel_url)
        )
        channel_name = (
            str(channel_info.get("channel") or channel_info.get("uploader") or "").strip()
            or next((str(item.get("channel") or item.get("uploader") or "").strip() for item in entries if item.get("channel") or item.get("uploader")), "")
            or channel_name
            or channel_url
        )
        valid_entries = [item for item in entries if VIDEO_ID_RE.fullmatch(str(item.get("id") or ""))]
        known = existing_video_ids([str(item["id"]) for item in valid_entries])
        fresh = [item for item in valid_entries if str(item["id"]) not in known]
        log("Found " + str(len(valid_entries)) + " videos; " + str(len(known)) + " already imported; " + str(len(fresh)) + " new.")

        published = 0
        failures: list[str] = []
        with tempfile.TemporaryDirectory(prefix="youtube-import-") as temp_dir:
            workdir = Path(temp_dir)
            for index, entry in enumerate(fresh, start=1):
                video_id = str(entry["id"])
                try:
                    log("Importing " + str(index) + "/" + str(len(fresh)) + ": " + video_id)
                    if import_one_video(entry, channel, channel_id, channel_name, workdir):
                        published += 1
                except Exception as exc:
                    message = str(exc).replace("\n", " ")[:350]
                    failures.append(video_id + ": " + message)
                    log("FAILED " + video_id + ": " + message)

        status_error = "; ".join(failures[:5]) if failures else None
        rest_patch("youtube_channel_sources", str(channel["id"]), {
            "channel_id": channel_id,
            "channel_name": channel_name[:200],
            "initial_import_complete": not failures,
            "last_checked_at": datetime.now(timezone.utc).isoformat(),
            "last_error": status_error,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })
        log("Channel complete: " + str(published) + " videos imported.")
        return published, len(failures)
    except Exception as exc:
        message = str(exc).replace("\n", " ")[:500]
        log("Channel scan failed: " + message)
        rest_patch("youtube_channel_sources", str(channel["id"]), {
            "last_checked_at": datetime.now(timezone.utc).isoformat(),
            "last_error": message,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })
        return 0, 1


def main() -> None:
    global YOUTUBE_COOKIE_ARGS

    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured in GitHub Actions secrets.")

    encoded_cookies = os.getenv("YOUTUBE_COOKIES_BASE64", "").strip()
    with tempfile.TemporaryDirectory(prefix="youtube-auth-") as auth_dir:
        if encoded_cookies:
            try:
                cookie_bytes = base64.b64decode(encoded_cookies, validate=True)
                cookie_text = cookie_bytes.decode("utf-8-sig")
            except Exception as exc:
                raise RuntimeError("YOUTUBE_COOKIES_BASE64 is not valid base64-encoded UTF-8 cookie data.") from exc

            cookie_lines = cookie_text.splitlines()
            if not cookie_lines or not cookie_lines[0].startswith("#"):
                raise RuntimeError("The YouTube cookie file must be in Netscape format.")
            # Keep only Google/YouTube domains if a cookie secret is explicitly supplied.
            safe_cookie_lines = [cookie_lines[0]]
            for line in cookie_lines[1:]:
                if not line or (line.startswith("#") and not line.startswith("#HttpOnly_")):
                    continue
                fields = line.split("\\t")
                if len(fields) < 7:
                    continue
                domain = fields[0].removeprefix("#HttpOnly_").lstrip(".").lower()
                if domain == "youtube.com" or domain.endswith(".youtube.com") or domain == "google.com" or domain.endswith(".google.com"):
                    safe_cookie_lines.append(line)
            if len(safe_cookie_lines) < 2:
                raise RuntimeError("The cookie file contains no YouTube or Google sign-in cookies.")

            cookie_path = Path(auth_dir) / "youtube-cookies.txt"
            cookie_path.write_text("\\n".join(safe_cookie_lines) + "\\n", encoding="utf-8", newline="\\n")
            try:
                cookie_path.chmod(0o600)
            except OSError:
                pass
            YOUTUBE_COOKIE_ARGS = ["--cookies", str(cookie_path)]
            log("Using the configured YouTube cookies file.")
        elif os.name == "nt":
            browser = os.getenv("YOUTUBE_BROWSER", "edge").strip() or "edge"
            YOUTUBE_COOKIE_ARGS = ["--cookies-from-browser", browser]
            log("Using the signed-in " + browser + " browser profile on this Windows runner.")
        else:
            raise RuntimeError(
                "No browser cookies were configured. Run this workflow on the Windows self-hosted runner "
                "to read the signed-in Edge profile, or provide YOUTUBE_COOKIES_BASE64 for a Linux runner."
            )

        channels = rest_get(
            "youtube_channel_sources",
            {"select": "*", "is_active": "eq.true", "order": "created_at.asc"},
        )
        if len(channels) > MAX_CHANNELS:
            raise RuntimeError("More than three active creator channels are registered. Remove extra sources before importing.")
        if not channels:
            log("No active YouTube creator channels are registered. Nothing to do.")
            return

        total_imported = 0
        total_errors = 0
        for channel in channels:
            imported, errors = process_channel(channel)
            total_imported += imported
            total_errors += errors

        log("Run finished: " + str(total_imported) + " videos imported; " + str(total_errors) + " video/channel errors.")
        if total_errors:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
