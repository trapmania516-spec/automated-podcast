#!/usr/bin/env python3
"""Add permitted YouTube creator uploads to the AI Money Classroom without downloading media."""

from __future__ import annotations

import html
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

import requests

SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
INITIAL_IMPORT_LIMIT = 10
# YouTube's public channel Atom feed exposes up to 15 recent uploads.
DAILY_SCAN_LIMIT = min(max(int(os.getenv("YOUTUBE_DAILY_SCAN_LIMIT", "15")), 1), 15)
MAX_CHANNELS = 3
REQUEST_TIMEOUT = (20, 60)
ATOM = "{http://www.w3.org/2005/Atom}"
YT = "{http://www.youtube.com/xml/schemas/2015}"
MEDIA = "{http://search.yahoo.com/mrss/}"
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
CHANNEL_ID_RE = re.compile(r"^UC[A-Za-z0-9_-]{20,30}$")
REST_HEADERS = {
    "apikey": SUPABASE_SERVICE_ROLE_KEY,
    "Authorization": "Bearer " + SUPABASE_SERVICE_ROLE_KEY,
    "Content-Type": "application/json",
}
HTTP = requests.Session()
HTTP.headers.update({
    "User-Agent": "Mozilla/5.0 (compatible; CasualJobsAIClassroom/1.0; +https://casualjobskenya.co.ke)"
})


def log(message: str) -> None:
    print(datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC") + " | " + message, flush=True)


def rest_url(table: str) -> str:
    return SUPABASE_URL + "/rest/v1/" + table


def rest_get(table: str, params: dict[str, str]) -> list[dict[str, Any]]:
    response = HTTP.get(rest_url(table), headers=REST_HEADERS, params=params, timeout=REQUEST_TIMEOUT)
    response.raise_for_status()
    result = response.json()
    if not isinstance(result, list):
        raise RuntimeError("Supabase returned an unexpected response for " + table)
    return result


def rest_patch(table: str, row_id: str, payload: dict[str, Any]) -> None:
    response = HTTP.patch(
        rest_url(table) + "?id=eq." + row_id,
        headers={**REST_HEADERS, "Prefer": "return=minimal"},
        json=payload,
        timeout=REQUEST_TIMEOUT,
    )
    response.raise_for_status()


def rest_insert_video(payload: dict[str, Any]) -> bool:
    response = HTTP.post(
        rest_url("ai_learning_videos"),
        headers={**REST_HEADERS, "Prefer": "return=representation"},
        json=payload,
        timeout=REQUEST_TIMEOUT,
    )
    if response.status_code == 409:
        return False
    response.raise_for_status()
    return True


def parse_published(value: str) -> str:
    text = (value or "").strip()
    if not text:
        return datetime.now(timezone.utc).isoformat()
    try:
        parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc).isoformat()
    except ValueError:
        return datetime.now(timezone.utc).isoformat()


def resolve_channel_id(channel: dict[str, Any]) -> str:
    current = str(channel.get("channel_id") or "").strip()
    if CHANNEL_ID_RE.fullmatch(current):
        return current

    channel_url = str(channel.get("channel_url") or "").strip()
    parsed = urlparse(channel_url)
    page_url = "https://" + parsed.netloc + re.sub(r"/videos/?$", "", parsed.path.rstrip("/"))
    response = HTTP.get(page_url, timeout=REQUEST_TIMEOUT)
    response.raise_for_status()
    patterns = [
        r'"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{20,30})"',
        r'"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{20,30})"',
        r'"browseId"\s*:\s*"(UC[A-Za-z0-9_-]{20,30})"',
        r'<meta\s+itemprop=["\']channelId["\']\s+content=["\'](UC[A-Za-z0-9_-]{20,30})["\']',
    ]
    for pattern in patterns:
        match = re.search(pattern, response.text)
        if match:
            return match.group(1)
    raise RuntimeError("Could not resolve the YouTube channel ID from its public channel page.")


def parse_feed(xml_text: str) -> list[dict[str, Any]]:
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise RuntimeError("YouTube returned an invalid channel feed: " + str(exc)) from exc

    entries: list[dict[str, Any]] = []
    for entry in root.findall(ATOM + "entry"):
        video_node = entry.find(YT + "videoId")
        video_id = (video_node.text or "").strip() if video_node is not None else ""
        if not VIDEO_ID_RE.fullmatch(video_id):
            raw_id = entry.findtext(ATOM + "id", default="")
            match = re.search(r"yt:video:([A-Za-z0-9_-]{11})", raw_id)
            video_id = match.group(1) if match else ""
        if not VIDEO_ID_RE.fullmatch(video_id):
            continue

        title = html.unescape(entry.findtext(ATOM + "title", default="")).strip()
        published = entry.findtext(ATOM + "published", default="").strip()
        author = entry.findtext(ATOM + "author/" + ATOM + "name", default="").strip()
        group = entry.find(MEDIA + "group")
        description = ""
        thumbnail = ""
        if group is not None:
            description_node = group.find(MEDIA + "description")
            if description_node is not None and description_node.text:
                description = html.unescape(description_node.text).strip()
            thumb_node = group.find(MEDIA + "thumbnail")
            if thumb_node is not None:
                thumbnail = str(thumb_node.attrib.get("url") or "").strip()

        if not title:
            title = "YouTube video " + video_id
        if not thumbnail:
            thumbnail = "https://i.ytimg.com/vi/" + video_id + "/hqdefault.jpg"
        parsed_thumb = urlparse(thumbnail)
        if parsed_thumb.scheme != "https" or parsed_thumb.hostname != "i.ytimg.com" or not parsed_thumb.path.startswith("/vi/"):
            thumbnail = "https://i.ytimg.com/vi/" + video_id + "/hqdefault.jpg"

        entries.append({
            "id": video_id,
            "title": title[:140],
            "description": description[:4000],
            "published_at": parse_published(published),
            "channel_name": author,
            "thumbnail_url": thumbnail,
        })

    entries.sort(key=lambda item: item["published_at"], reverse=True)
    return entries


def fetch_channel_feed(channel_id: str) -> list[dict[str, Any]]:
    url = "https://www.youtube.com/feeds/videos.xml?channel_id=" + channel_id
    response = HTTP.get(url, timeout=REQUEST_TIMEOUT)
    if not response.ok:
        raise RuntimeError("YouTube channel feed returned HTTP " + str(response.status_code))
    return parse_feed(response.text)


def existing_video_ids(video_ids: list[str]) -> set[str]:
    if not video_ids:
        return set()
    params = {
        "select": "source_video_id",
        "source_platform": "eq.youtube",
        "source_video_id": "in.(" + ",".join(video_ids) + ")",
    }
    rows = rest_get("ai_learning_videos", params)
    return {str(row["source_video_id"]) for row in rows if row.get("source_video_id")}


def add_video(entry: dict[str, Any], channel: dict[str, Any], channel_id: str, channel_name: str) -> bool:
    video_id = entry["id"]
    source_url = "https://www.youtube.com/watch?v=" + video_id
    video = {
        "title": entry["title"],
        "description": entry["description"],
        "category": str(channel["category"]),
        "storage_path": None,
        "file_type": None,
        "file_size": None,
        "is_published": True,
        "source_platform": "youtube",
        "source_video_id": video_id,
        "source_channel_id": channel_id,
        "source_channel_name": (entry.get("channel_name") or channel_name)[:200],
        "source_video_url": source_url,
        "thumbnail_url": entry["thumbnail_url"],
        "source_published_at": entry["published_at"],
    }
    return rest_insert_video(video)


def process_channel(channel: dict[str, Any]) -> tuple[int, int]:
    channel_url = str(channel["channel_url"])
    channel_name = str(channel.get("channel_name") or "").strip() or channel_url
    initial_done = channel.get("initial_import_complete") is True
    scan_limit = DAILY_SCAN_LIMIT if initial_done else INITIAL_IMPORT_LIMIT

    log("Checking " + channel_name + " using YouTube's public channel feed.")
    try:
        channel_id = resolve_channel_id(channel)
        entries = fetch_channel_feed(channel_id)
        if not entries:
            raise RuntimeError("The YouTube channel feed did not contain any public videos.")

        entries = entries[:scan_limit]
        feed_channel_name = next((item["channel_name"] for item in entries if item.get("channel_name")), channel_name)
        channel_name = feed_channel_name or channel_name
        known = existing_video_ids([item["id"] for item in entries])
        fresh = [item for item in entries if item["id"] not in known]
        log("Feed returned " + str(len(entries)) + " videos; " + str(len(known)) + " already in the library; " + str(len(fresh)) + " new.")

        published = 0
        failures: list[str] = []
        for index, entry in enumerate(fresh, start=1):
            try:
                if add_video(entry, channel, channel_id, channel_name):
                    published += 1
                    log("Added embedded YouTube lesson " + str(index) + "/" + str(len(fresh)) + ": " + entry["title"])
                else:
                    log("Skipped duplicate video " + entry["id"])
            except Exception as exc:
                message = str(exc).replace("\n", " ")[:350]
                failures.append(entry["id"] + ": " + message)
                log("FAILED " + entry["id"] + ": " + message)

        rest_patch("youtube_channel_sources", str(channel["id"]), {
            "channel_id": channel_id,
            "channel_name": channel_name[:200],
            "initial_import_complete": not failures,
            "last_checked_at": datetime.now(timezone.utc).isoformat(),
            "last_error": "; ".join(failures[:5]) if failures else None,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })
        log("Channel complete: " + str(published) + " new embedded videos added.")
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

    channels = rest_get(
        "youtube_channel_sources",
        {"select": "*", "is_active": "eq.true", "order": "created_at.asc"},
    )
    if len(channels) > MAX_CHANNELS:
        raise RuntimeError("More than three active creator channels are registered.")
    if not channels:
        log("No active YouTube creator channels are registered. Nothing to do.")
        return

    total_added = 0
    total_errors = 0
    for channel in channels:
        added, errors = process_channel(channel)
        total_added += added
        total_errors += errors

    log("Run finished: " + str(total_added) + " embedded YouTube videos added; " + str(total_errors) + " channel/video errors.")
    if total_errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
