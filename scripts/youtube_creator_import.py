#!/usr/bin/env python3
"""Import permitted YouTube creator uploads into the Casual Jobs AI video library."""

from __future__ import annotations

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
IMPORTLY_API = "https://api.importly.io"
IMPORTLY_API_KEY = os.getenv("IMPORTLY_API_KEY", "").strip()
IMPORTLY_MAX_COST_USD = float(os.getenv("IMPORTLY_MAX_COST_PER_VIDEO_USD", "0.30"))
IMPORTLY_POLL_SECONDS = 5
IMPORTLY_JOB_TIMEOUT = 2700
IMPORTLY_HEADERS = {
    "Authorization": "Bearer " + IMPORTLY_API_KEY,
    "Content-Type": "application/json",
}
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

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


def stable_channel_id(channel_url: str) -> str:
    return "yt_" + hashlib.sha256(channel_url.encode("utf-8")).hexdigest()[:24]


def importly_data(response: requests.Response, context: str) -> dict[str, Any]:
    try:
        body = response.json()
    except ValueError as exc:
        raise RuntimeError(context + " returned an unreadable response.") from exc
    if not response.ok or body.get("success") is not True:
        code = str(body.get("code") or response.status_code)
        message = str(body.get("error") or body.get("message") or "Request failed.")
        raise RuntimeError(context + " failed (" + code + "): " + message)
    data = body.get("data")
    if not isinstance(data, dict):
        raise RuntimeError(context + " returned an unexpected response.")
    return data


def poll_importly_job(endpoint: str, job_id: str) -> dict[str, Any]:
    deadline = time.monotonic() + IMPORTLY_JOB_TIMEOUT
    while time.monotonic() < deadline:
        time.sleep(IMPORTLY_POLL_SECONDS)
        response = requests.get(
            IMPORTLY_API + endpoint,
            headers=IMPORTLY_HEADERS,
            params={"id": job_id},
            timeout=REQUEST_TIMEOUT,
        )
        data = importly_data(response, "Importly job status")
        status = str(data.get("status") or "").lower()
        if status == "completed":
            result = data.get("result")
            if not isinstance(result, dict):
                raise RuntimeError("Importly completed the job without returning its result.")
            return result
        if status == "failed":
            code = str(data.get("code") or "IMPORT_FAILED")
            message = str(data.get("message") or "The media provider could not complete the job.")
            raise RuntimeError(code + ": " + message)
    raise TimeoutError("Importly job " + job_id + " did not finish within 15 minutes.")


def discover_channel(channel: dict[str, Any], limit: int) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    # Importly accepts a channel page, not the /videos subpage URL saved by the admin UI.
    channel_url = str(channel["channel_url"]).strip().rstrip("/")
    if channel_url.lower().endswith("/videos"):
        channel_url = channel_url[:-7].rstrip("/")
    response = requests.post(
        IMPORTLY_API + "/collection",
        headers=IMPORTLY_HEADERS,
        json={"url": channel_url, "limit": min(max(int(limit), 1), 200)},
        timeout=REQUEST_TIMEOUT,
    )
    data = importly_data(response, "Importly channel listing")
    job_id = str(data.get("jobId") or "").strip()
    if not job_id:
        if data.get("status") == "completed" and isinstance(data.get("result"), dict):
            result = data["result"]
        else:
            raise RuntimeError("Importly did not return a channel-list job ID.")
    else:
        result = poll_importly_job("/collection/status", job_id)

    collection = result.get("collection") if isinstance(result.get("collection"), dict) else {}
    entries = result.get("items") if isinstance(result.get("items"), list) else []
    return collection, [entry for entry in entries if isinstance(entry, dict)]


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


def download_with_importly(video_url: str, video_id: str, workdir: Path) -> tuple[dict[str, Any], Path]:
    request_body = {
        "url": video_url,
        "videoQuality": "720p",
        "compatibleCodecs": True,
        "maxCostDollars": IMPORTLY_MAX_COST_USD,
    }
    response = requests.post(
        IMPORTLY_API + "/import",
        headers=IMPORTLY_HEADERS,
        json=request_body,
        timeout=REQUEST_TIMEOUT,
    )
    data = importly_data(response, "Importly video download")
    job_id = str(data.get("jobId") or "").strip()
    if not job_id:
        if data.get("status") == "completed" and isinstance(data.get("result"), dict):
            result = data["result"]
        else:
            raise RuntimeError("Importly did not return a video-download job ID.")
    else:
        result = poll_importly_job("/import/status", job_id)

    media_url = str(result.get("mediaUrl") or "").strip()
    if not media_url or not media_url.startswith("https://"):
        raise RuntimeError("Importly completed without providing a secure MP4 download link.")
    mime_type = str(result.get("mimeType") or "").lower()
    if mime_type and mime_type != "video/mp4":
        raise RuntimeError("Importly returned " + mime_type + " instead of an MP4 file.")

    destination = workdir / (video_id + "-importly.mp4")
    total_bytes = 0
    with requests.get(media_url, stream=True, timeout=(60, 900)) as media:
        media.raise_for_status()
        with destination.open("wb") as output:
            for chunk in media.iter_content(chunk_size=1024 * 1024):
                if not chunk:
                    continue
                output.write(chunk)
                total_bytes += len(chunk)
    if total_bytes < 1024:
        raise RuntimeError("The downloaded MP4 was empty or incomplete.")
    if result.get("fileSizeBytes") and total_bytes < int(result["fileSizeBytes"]) * 0.98:
        raise RuntimeError("The downloaded MP4 was smaller than Importly's reported file size.")
    return result, destination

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
        log("Skipping a channel entry with an invalid YouTube video ID.")
        return False
    if entry.get("isLive") is True:
        log("Skipping live video " + video_id + " until its stream has ended.")
        return False

    source_url = str(entry.get("url") or ("https://www.youtube.com/watch?v=" + video_id)).strip()
    if not source_url.startswith("https://www.youtube.com/"):
        source_url = "https://www.youtube.com/watch?v=" + video_id

    with tempfile.TemporaryDirectory(prefix=video_id + "-", dir=str(workdir)) as video_temp:
        video_dir = Path(video_temp)
        details, downloaded = download_with_importly(source_url, video_id, video_dir)

        title = str(details.get("title") or entry.get("title") or ("AI learning video " + video_id)).strip()
        title = title[:140] if len(title) >= 3 else ("AI learning video " + video_id)
        description = str(entry.get("description") or "").strip()[:4000]
        video_channel_name = str(
            entry.get("uploader") or entry.get("channel") or channel_name
        ).strip() or channel_name

        # Keep the creator's original YouTube thumbnail for the card and the poster.
        thumbnail_url = str(details.get("thumbnailUrl") or "").strip()
        try:
            from urllib.parse import urlparse
            parsed = urlparse(thumbnail_url)
            if not (
                parsed.scheme == "https"
                and parsed.hostname == "i.ytimg.com"
                and parsed.path.startswith("/vi/" + video_id + "/")
            ):
                thumbnail_url = ""
        except Exception:
            thumbnail_url = ""
        if not thumbnail_url:
            thumbnail_url = "https://i.ytimg.com/vi/" + video_id + "/hqdefault.jpg"

        mp4_path = video_dir / (video_id + "-web.mp4")
        make_fast_start_mp4(downloaded, mp4_path)
        upload_to_library(
            mp4_path, title, description, str(channel["category"]),
            video_id, channel_id, video_channel_name, source_url, thumbnail_url,
        )

        cost = details.get("costInDollars")
        cost_note = (" (download cost $" + format(float(cost), ".3f") + ")") if cost is not None else ""
        log("Published to R2: " + title + cost_note)
    return True

def process_channel(channel: dict[str, Any]) -> tuple[int, int]:
    channel_id = str(channel.get("channel_id") or "").strip()
    channel_name = str(channel.get("channel_name") or "").strip()
    initial_done = channel.get("initial_import_complete") is True
    scan_limit = DAILY_SCAN_LIMIT if initial_done else INITIAL_IMPORT_LIMIT
    channel_url = str(channel["channel_url"])
    log("Checking " + (channel_name or channel_url) + " via Importly's public channel listing (up to " + str(scan_limit) + ").")

    try:
        collection, entries = discover_channel(channel, scan_limit)
        channel_id = (
            channel_id
            or str(collection.get("id") or "").strip()
            or stable_channel_id(channel_url)
        )
        channel_name = (
            str(collection.get("uploader") or collection.get("title") or "").strip()
            or channel_name
            or channel_url
        )
        valid_entries = [
            item for item in entries
            if VIDEO_ID_RE.fullmatch(str(item.get("id") or ""))
            and item.get("isCollection") is not True
        ][:scan_limit]
        known = existing_video_ids([str(item["id"]) for item in valid_entries])
        fresh = [item for item in valid_entries if str(item["id"]) not in known]
        log("Channel listing returned " + str(len(valid_entries)) + " videos; " + str(len(known)) + " already in R2; " + str(len(fresh)) + " new.")

        published = 0
        failures: list[str] = []
        with tempfile.TemporaryDirectory(prefix="youtube-import-") as temp_dir:
            workdir = Path(temp_dir)
            for index, entry in enumerate(fresh, start=1):
                video_id = str(entry["id"])
                try:
                    log("Downloading and uploading " + str(index) + "/" + str(len(fresh)) + ": " + video_id)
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
        log("Channel complete: " + str(published) + " videos downloaded and published to R2.")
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
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured in GitHub Actions secrets.")
    if not IMPORTLY_API_KEY:
        raise RuntimeError("Add the IMPORTLY_API_KEY GitHub Actions secret. Importly provides $3 trial credit without a card.")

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

    log("Run finished: " + str(total_imported) + " MP4 files uploaded to R2; " + str(total_errors) + " errors.")
    if total_errors:
        raise SystemExit(1)




if __name__ == "__main__":
    main()
