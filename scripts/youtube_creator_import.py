#!/usr/bin/env python3
"""Import permitted YouTube creator uploads into the Casual Jobs AI video library."""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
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
INVIDIOUS_INSTANCE = os.getenv("INVIDIOUS_INSTANCE", "https://yt.chocolatemoo53.com").strip().rstrip("/")
INVIDIOUS_HEADERS = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"}
YOUTUBE_IMPORT_DRY_RUN = os.getenv("YOUTUBE_IMPORT_DRY_RUN", "false").strip().lower() in {"1", "true", "yes"}
YOUTUBE_IMPORT_MAX_PER_CHANNEL = max(0, int(os.getenv("YOUTUBE_IMPORT_MAX_PER_CHANNEL", "0")))
YOUTUBE_COOKIE_ARGS: list[str] = []
YOUTUBE_EXTRACTOR_ARGS = [
    "--extractor-args",
    os.getenv("YOUTUBE_EXTRACTOR_ARGS", "youtube:player-client=mweb,web_safari,tv"),
]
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
        "yt-dlp",
        *YOUTUBE_COOKIE_ARGS,
        *YOUTUBE_EXTRACTOR_ARGS,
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


def get_video_details(video_id: str) -> tuple[dict[str, Any], str]:
    """Read public video metadata from the tested Invidious instance."""
    from urllib.parse import quote

    url = INVIDIOUS_INSTANCE + "/api/v1/videos/" + quote(video_id, safe="")
    response = requests.get(url, headers=INVIDIOUS_HEADERS, timeout=REQUEST_TIMEOUT)
    if not response.ok:
        raise RuntimeError("Invidious metadata request failed with HTTP " + str(response.status_code))
    try:
        details = response.json()
    except ValueError as exc:
        raise RuntimeError("Invidious returned invalid video metadata.") from exc
    if not isinstance(details, dict) or details.get("error"):
        raise RuntimeError("Invidious did not return public video metadata.")
    log("Read video metadata through " + INVIDIOUS_INSTANCE)
    return details, INVIDIOUS_INSTANCE


def _format_height(item: dict[str, Any]) -> int:
    label = str(item.get("qualityLabel") or item.get("resolution") or "")
    match = re.search(r"(\d{3,4})p", label)
    if match:
        return int(match.group(1))
    size = str(item.get("size") or "")
    match = re.search(r"x(\d{3,4})$", size)
    return int(match.group(1)) if match else 0


def _format_bitrate(item: dict[str, Any]) -> int:
    try:
        return int(item.get("bitrate") or 0)
    except (TypeError, ValueError):
        return 0


def _download_invidious_track(instance: str, video_id: str, itag: Any, destination: Path, label: str) -> Path:
    from urllib.parse import urlencode

    query = urlencode({"id": video_id, "itag": str(itag), "local": "true"})
    url = instance.rstrip("/") + "/latest_version?" + query
    total = 0
    with requests.get(
        url,
        headers=INVIDIOUS_HEADERS,
        stream=True,
        timeout=(60, 1200),
    ) as response:
        if response.status_code not in (200, 206):
            raise RuntimeError(label + " proxy download failed with HTTP " + str(response.status_code))
        content_type = str(response.headers.get("Content-Type") or "").lower()
        if "text/html" in content_type or "application/json" in content_type:
            raise RuntimeError(label + " proxy returned an error page instead of media.")
        with destination.open("wb") as handle:
            for chunk in response.iter_content(chunk_size=1024 * 1024):
                if chunk:
                    handle.write(chunk)
                    total += len(chunk)
    if total < 100 * 1024:
        raise RuntimeError(label + " media response was too small (" + str(total) + " bytes).")
    log("Downloaded " + label + ": " + str(total) + " bytes via Invidious local proxy")
    return destination


def download_video(video_id: str, details: dict[str, Any], instance: str, workdir: Path) -> tuple[Path, Path | None]:
    """Download adaptive video/audio tracks only through Invidious local=true proxy."""
    formats = details.get("adaptiveFormats") or details.get("adaptive_formats") or []
    if not isinstance(formats, list):
        formats = []

    video_formats: list[dict[str, Any]] = []
    audio_formats: list[dict[str, Any]] = []
    for item in formats:
        if not isinstance(item, dict) or not item.get("itag"):
            continue
        media_type = str(item.get("type") or "").lower()
        container = str(item.get("container") or "").lower()
        if media_type.startswith("video/") and ("mp4" in media_type or container == "mp4"):
            video_formats.append(item)
        elif media_type.startswith("audio/"):
            audio_formats.append(item)

    if video_formats and audio_formats:
        # Select the best MP4 video track and the highest-bitrate audio track.
        video_format = max(video_formats, key=lambda item: (_format_height(item), _format_bitrate(item)))
        audio_format = max(audio_formats, key=_format_bitrate)
        video_path = _download_invidious_track(
            instance, video_id, video_format["itag"], workdir / (video_id + "-video.mp4"), "video"
        )
        audio_ext = ".m4a" if "audio/mp4" in str(audio_format.get("type") or "").lower() else ".webm"
        audio_path = _download_invidious_track(
            instance, video_id, audio_format["itag"], workdir / (video_id + "-audio" + audio_ext), "audio"
        )
        return video_path, audio_path

    # Some videos expose a progressive MP4 stream containing both audio and video.
    progressive = details.get("formatStreams") or details.get("format_streams") or []
    candidates = [
        item for item in progressive
        if isinstance(item, dict)
        and item.get("itag")
        and str(item.get("type") or "").lower().startswith("video/")
        and ("mp4" in str(item.get("type") or "").lower() or str(item.get("container") or "").lower() == "mp4")
    ]
    if candidates:
        selected = max(candidates, key=lambda item: (_format_height(item), _format_bitrate(item)))
        path = _download_invidious_track(
            instance, video_id, selected["itag"], workdir / (video_id + "-progressive.mp4"), "progressive video"
        )
        return path, None

    raise RuntimeError("Invidious did not provide compatible MP4 video and audio formats.")

def make_fast_start_mp4(video_source: Path, audio_source: Path | None, destination: Path) -> None:
    probe = subprocess.run([
        "ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name",
        "-of", "json", str(video_source),
    ], capture_output=True, text=True, check=True, timeout=120)
    streams = json.loads(probe.stdout).get("streams", [])
    video_stream = next((item for item in streams if item.get("codec_type") == "video"), None)
    if not video_stream:
        raise RuntimeError("Downloaded file has no video stream.")

    embedded_audio = next((item for item in streams if item.get("codec_type") == "audio"), None)
    if audio_source is None and not embedded_audio:
        raise RuntimeError("Downloaded video has no audio stream.")

    # Copy H.264 video where possible; normalize other codecs to browser-friendly H.264.
    video_args = (
        ["-c:v", "copy"] if video_stream.get("codec_name") == "h264"
        else ["-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p"]
    )
    audio_args = ["-c:a", "aac", "-b:a", "128k"]
    command = ["ffmpeg", "-y", "-i", str(video_source)]
    if audio_source is not None:
        command.extend(["-i", str(audio_source)])
        command.extend(["-map", "0:v:0", "-map", "1:a:0"])
    else:
        command.extend(["-map", "0:v:0", "-map", "0:a:0"])
    command.extend([
        *video_args, *audio_args,
        "-movflags", "+faststart",
        "-map_metadata", "-1",
        str(destination),
    ])
    subprocess.run(command, capture_output=True, text=True, check=True, timeout=5400)
    if not destination.exists() or destination.stat().st_size < 1024:
        raise RuntimeError("MP4 conversion did not produce a valid video file.")

    final_probe = subprocess.run([
        "ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name",
        "-of", "json", str(destination),
    ], capture_output=True, text=True, check=True, timeout=120)
    final_streams = json.loads(final_probe.stdout).get("streams", [])
    has_video = any(item.get("codec_type") == "video" for item in final_streams)
    has_audio = any(item.get("codec_type") == "audio" for item in final_streams)
    if not has_video or not has_audio:
        raise RuntimeError("Final MP4 is missing its video or audio stream.")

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
    details, instance = get_video_details(video_id)
    availability = str(details.get("availability") or "").lower()
    live_status = str(details.get("live_status") or "").lower()
    if availability in {"private", "needs_auth", "subscriber_only", "premium_only", "needs_subscription"}:
        log("Skipping unavailable or restricted video " + video_id)
        return False
    if (
        live_status in {"is_live", "is_upcoming"}
        or details.get("is_live") is True
        or details.get("liveNow") is True
        or details.get("isUpcoming") is True
    ):
        log("Skipping live/upcoming stream " + video_id)
        return False

    title = str(details.get("title") or entry.get("title") or "").strip()
    if len(title) < 3:
        raise RuntimeError("The source did not provide a real video title; refusing to publish a placeholder.")
    description = str(details.get("description") or "").strip()
    video_channel_name = str(details.get("author") or details.get("channel") or details.get("uploader") or channel_name).strip()

    # Keep the creator's actual YouTube thumbnail URL. The R2 service validates i.ytimg.com.
    thumbnail_candidates: list[str] = []
    if details.get("thumbnail"):
        thumbnail_candidates.append(str(details["thumbnail"]))
    for item in details.get("videoThumbnails") or details.get("thumbnails") or []:
        if isinstance(item, dict) and item.get("url"):
            thumbnail_candidates.append(str(item["url"]))
    thumbnail_url = ""
    for candidate in reversed(thumbnail_candidates):
        try:
            from urllib.parse import urlparse
            parsed = urlparse(candidate)
            if (
                parsed.scheme == "https"
                and parsed.hostname == "i.ytimg.com"
                and parsed.path.startswith("/vi/" + video_id + "/")
            ):
                thumbnail_url = candidate
                break
        except Exception:
            continue
    if not thumbnail_url:
        thumbnail_url = "https://i.ytimg.com/vi/" + video_id + "/hqdefault.jpg"

    title = title[:140]
    description = description[:4000]

    with tempfile.TemporaryDirectory(prefix=video_id + "-", dir=str(workdir)) as video_temp:
        video_dir = Path(video_temp)
        video_track, audio_track = download_video(video_id, details, instance, video_dir)
        mp4_path = video_dir / (video_id + "-web.mp4")
        make_fast_start_mp4(video_track, audio_track, mp4_path)

        if YOUTUBE_IMPORT_DRY_RUN:
            log("DRY RUN verified MP4 (not uploaded or published): " + title)
            log("Validated file size: " + str(mp4_path.stat().st_size) + " bytes")
            return True

        upload_to_library(
            mp4_path, title, description, str(channel["category"]),
            video_id, channel_id, video_channel_name or channel_name, source_url, thumbnail_url,
        )
    log("Published to the website library: " + title)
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
        if YOUTUBE_IMPORT_MAX_PER_CHANNEL:
            fresh = fresh[:YOUTUBE_IMPORT_MAX_PER_CHANNEL]
            log("This run is limited to " + str(len(fresh)) + " video(s) for this channel.")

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
            "initial_import_complete": (not failures and not YOUTUBE_IMPORT_DRY_RUN),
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
    if encoded_cookies:
        try:
            cookie_bytes = base64.b64decode(encoded_cookies, validate=True)
            cookie_text = cookie_bytes.decode("utf-8-sig")
            cookie_lines = cookie_text.splitlines()
            if not cookie_lines or not cookie_lines[0].startswith("#"):
                raise ValueError("not Netscape cookie format")

            # Keep only YouTube/Google authentication domains; never log cookie values.
            safe_cookie_lines = [cookie_lines[0]]
            for line in cookie_lines[1:]:
                if not line or (line.startswith("#") and not line.startswith("#HttpOnly_")):
                    continue
                fields = line.split("\t")
                if len(fields) < 7:
                    continue
                domain = fields[0].removeprefix("#HttpOnly_").lstrip(".").lower()
                if domain == "youtube.com" or domain.endswith(".youtube.com") or domain == "google.com" or domain.endswith(".google.com"):
                    safe_cookie_lines.append(line)
            if len(safe_cookie_lines) < 2:
                raise ValueError("no YouTube or Google sign-in cookies")
        except Exception:
            # Optional credential data must never prevent a no-cookie import attempt.
            log("Ignoring invalid optional YOUTUBE_COOKIES_BASE64; continuing without browser cookies.")
        else:
            with tempfile.TemporaryDirectory(prefix="youtube-auth-") as auth_dir:
                cookie_path = Path(auth_dir) / "youtube-cookies.txt"
                cookie_path.write_text("\n".join(safe_cookie_lines) + "\n", encoding="utf-8", newline="\n")
                try:
                    cookie_path.chmod(0o600)
                except OSError:
                    pass
                YOUTUBE_COOKIE_ARGS = ["--cookies", str(cookie_path)]
                log("Using the optional YouTube session cookie secret.")
                run_imports()
                return

    log("Using Invidious local=true media proxy for full video and audio downloads.")
    run_imports()

def run_imports() -> None:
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
