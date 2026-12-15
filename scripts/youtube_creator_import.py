#!/usr/bin/env python3
"""Import permitted YouTube creator uploads into the Casual Jobs AI video library."""

from __future__ import annotations

import json
import html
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
INITIAL_IMPORT_TARGET = 10
INITIAL_IMPORT_SCAN_LIMIT = max(INITIAL_IMPORT_TARGET, int(os.getenv("YOUTUBE_INITIAL_SCAN_LIMIT", "30")))
DAILY_SCAN_LIMIT = max(INITIAL_IMPORT_SCAN_LIMIT, int(os.getenv("YOUTUBE_DAILY_SCAN_LIMIT", "50")))
FULL_CATALOGUE_SCAN = os.getenv("YOUTUBE_FULL_CATALOGUE_SCAN", "false").strip().lower() in {"1", "true", "yes"}
CATALOGUE_SCAN_LIMIT = max(100, int(os.getenv("YOUTUBE_CATALOGUE_SCAN_LIMIT", "10000")))
MAX_CHANNELS = 3
REQUEST_TIMEOUT = (30, 180)
DEFAULT_INVIDIOUS_INSTANCES = [
    "https://invidious.nerdvpn.de",
    "https://invidious.tiekoetter.com",
    "https://yt.chocolatemoo53.com",
    "https://inv.nadeko.net",
]
INVIDIOUS_INSTANCES = [
    item.strip().rstrip("/")
    for item in os.getenv("INVIDIOUS_INSTANCES", os.getenv("INVIDIOUS_INSTANCE", "")).split(",")
    if item.strip()
]
if not INVIDIOUS_INSTANCES:
    INVIDIOUS_INSTANCES = DEFAULT_INVIDIOUS_INSTANCES.copy()
INVIDIOUS_INSTANCE = INVIDIOUS_INSTANCES[0]
LAST_INVIDIOUS_INSTANCE = INVIDIOUS_INSTANCE
INVIDIOUS_HEADERS = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", "Accept": "application/json"}
INVIDIOUS_TIMEOUT = (8, 15)
DEFAULT_PIPED_INSTANCES = [
    "https://pipedapi.kavin.rocks",
    "https://pipedapi.leptons.xyz",
    "https://pipedapi.nosebs.ru",
    "https://piped-api.privacy.com.de",
    "https://pipedapi.adminforge.de",
]
PIPED_INSTANCES = [
    item.strip().rstrip("/")
    for item in os.getenv("PIPED_INSTANCES", "").split(",")
    if item.strip()
] or DEFAULT_PIPED_INSTANCES.copy()
PIPED_TIMEOUT = (8, 15)
LAST_PIPED_INSTANCE = PIPED_INSTANCES[0]
INVIDIOUS_STREAM_READ_TIMEOUT = max(30, int(os.getenv("YOUTUBE_STREAM_READ_TIMEOUT_SECONDS", "60")))
MAX_TRACK_DOWNLOAD_SECONDS = max(120, int(os.getenv("YOUTUBE_STREAM_MAX_SECONDS", "600")))
FFMPEG_TIMEOUT_SECONDS = max(300, int(os.getenv("YOUTUBE_FFMPEG_TIMEOUT_SECONDS", "1200")))
YOUTUBE_IMPORT_DRY_RUN = os.getenv("YOUTUBE_IMPORT_DRY_RUN", "false").strip().lower() in {"1", "true", "yes"}
YOUTUBE_IMPORT_MAX_PER_CHANNEL = max(0, int(os.getenv("YOUTUBE_IMPORT_MAX_PER_CHANNEL", "0")))
YOUTUBE_MAX_VIDEO_HEIGHT = max(144, int(os.getenv("YOUTUBE_MAX_VIDEO_HEIGHT", "480")))
YOUTUBE_MAX_DURATION_SECONDS = max(600, int(os.getenv("YOUTUBE_MAX_DURATION_SECONDS", "7200")))
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,64}$")
CHANNEL_ID_RE = re.compile(r"^UC[A-Za-z0-9_-]{20,30}$")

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


def invidious_json(endpoint: str, params: dict[str, str] | None = None) -> Any:
    """Call maintained public Invidious instances in sequence when one blocks the runner."""
    global LAST_INVIDIOUS_INSTANCE
    errors: list[str] = []
    for instance in INVIDIOUS_INSTANCES:
        for attempt in range(1):
            try:
                response = requests.get(
                    instance + endpoint,
                    params=params,
                    headers=INVIDIOUS_HEADERS,
                    timeout=INVIDIOUS_TIMEOUT,
                )
                if response.status_code in {429, 500, 502, 503, 504} and attempt == 0:
                    raise requests.HTTPError("temporary HTTP " + str(response.status_code))
                if not response.ok:
                    detail = (response.text or "").replace("\n", " ")[:120]
                    message = (
                        instance + " returned HTTP " + str(response.status_code)
                        + (": " + detail if detail else "")
                    )
                    errors.append(message)
                    log("Invidious endpoint blocked/failed on " + instance + " (" + str(response.status_code) + "); trying another instance.")
                    break
                try:
                    data = response.json()
                except ValueError as exc:
                    errors.append(instance + " returned invalid JSON")
                    log("Invidious returned invalid JSON on " + instance + "; trying another instance.")
                    break
                LAST_INVIDIOUS_INSTANCE = instance
                log("Using Invidious instance " + instance + " for " + endpoint)
                return data
            except requests.RequestException as exc:
                errors.append(instance + ": " + str(exc)[:180])
                if attempt == 0:
                    time.sleep(1)
                    continue
                log("Invidious request failed on " + instance + "; trying the next documented instance.")
                break
    raise RuntimeError(
        "All configured Invidious instances failed for " + endpoint + ": "
        + " | ".join(errors[-4:])
    )


def piped_json(endpoint: str, params: dict[str, str] | None = None) -> Any:
    """Call the documented unauthenticated Piped API instances in sequence."""
    global LAST_PIPED_INSTANCE
    errors: list[str] = []
    for instance in PIPED_INSTANCES:
        try:
            response = requests.get(
                instance + endpoint,
                params=params,
                headers=INVIDIOUS_HEADERS,
                timeout=PIPED_TIMEOUT,
            )
            if not response.ok:
                errors.append(instance + " HTTP " + str(response.status_code))
                log("Piped API failed on " + instance + " (" + str(response.status_code) + "); trying another instance.")
                continue
            try:
                payload = response.json()
            except ValueError:
                errors.append(instance + " invalid JSON")
                continue
            LAST_PIPED_INSTANCE = instance
            log("Using Piped API instance " + instance + " for " + endpoint)
            return payload
        except requests.RequestException as exc:
            errors.append(instance + ": " + str(exc)[:140])
            log("Piped API request failed on " + instance + "; trying another instance.")
    raise RuntimeError(
        "All configured Piped instances failed for " + endpoint + ": "
        + " | ".join(errors[-5:])
    )


def discover_channel_piped(
    channel_id: str,
    fallback_name: str,
    limit: int | None,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Discover and paginate a creator's channel using Piped's public channel API."""
    from urllib.parse import quote, urlparse, parse_qs

    videos: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    seen_pages: set[str] = set()
    page_token: str | None = None
    channel_name = fallback_name

    while limit is None or len(videos) < limit:
        endpoint = (
            "/channel/" + quote(channel_id, safe="")
            if page_token is None
            else "/nextpage/channel/" + quote(channel_id, safe="")
        )
        params = {"nextpage": page_token} if page_token else None
        payload = piped_json(endpoint, params)
        if not isinstance(payload, dict):
            raise RuntimeError("Piped returned an unexpected channel response.")
        channel_name = str(payload.get("name") or channel_name or channel_id).strip()
        streams = payload.get("relatedStreams") or []
        if not isinstance(streams, list):
            raise RuntimeError("Piped returned an invalid channel video list.")

        for item in streams:
            if not isinstance(item, dict):
                continue
            raw_url = str(item.get("url") or "")
            query = parse_qs(urlparse(raw_url).query)
            video_id = str(item.get("videoId") or (query.get("v") or [""])[0]).strip()
            if not VIDEO_ID_RE.fullmatch(video_id) or video_id in seen_ids:
                continue
            seen_ids.add(video_id)
            videos.append({
                "id": video_id,
                "title": str(item.get("title") or "").strip(),
                "channel_id": channel_id,
                "channel": str(item.get("uploader") or channel_name).strip(),
                "thumbnail": "https://i.ytimg.com/vi/" + video_id + "/hqdefault.jpg",
                "lengthSeconds": item.get("duration"),
                "publishedText": item.get("uploadedDate"),
            })
            if limit is not None and len(videos) >= limit:
                break

        nextpage = str(payload.get("nextpage") or "").strip() or None
        if not nextpage or nextpage in seen_pages or not streams:
            break
        seen_pages.add(nextpage)
        page_token = nextpage

    if not videos:
        raise RuntimeError("Piped returned no public videos for this channel.")
    log("Resolved " + channel_name + " (" + channel_id + ") and found " + str(len(videos)) + " videos through Piped.")
    return {"channel_id": channel_id, "channel": channel_name, "provider": "piped"}, videos


def discover_channel(channel: dict[str, Any], limit: int | None) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Resolve a channel URL and list videos entirely through Invidious APIs."""
    from urllib.parse import quote

    channel_url = str(channel.get("channel_url") or "").strip()
    if not channel_url:
        raise RuntimeError("The registered creator source has no channel URL.")

    # Prefer the channel ID already verified and stored by the admin channel
    # registry. Resolve the handle only for newly registered sources without a UCID.
    channel_id = str(channel.get("channel_id") or "").strip()
    if CHANNEL_ID_RE.fullmatch(channel_id):
        log("Using the saved channel ID for " + (str(channel.get("channel_name") or channel_id)))
    else:
        from urllib.parse import urlsplit, urlunsplit
        parts = urlsplit(channel_url)
        clean_path = parts.path.removesuffix("/videos").rstrip("/")
        lookup_url = urlunsplit((parts.scheme, parts.netloc, clean_path, "", ""))
        resolved = invidious_json("/api/v1/resolveurl", {"url": lookup_url})
        channel_id = str(resolved.get("ucid") or resolved.get("browseId") or "").strip()

        if not CHANNEL_ID_RE.fullmatch(channel_id):
            handle = next((part for part in clean_path.split("/") if part.startswith("@")), "")
            if handle:
                matches = invidious_json("/api/v1/search", {"q": handle, "type": "channel"})
                if isinstance(matches, list):
                    for candidate in matches:
                        if not isinstance(candidate, dict) or candidate.get("type") != "channel":
                            continue
                        candidate_id = str(candidate.get("authorId") or "").strip()
                        candidate_url = str(candidate.get("authorUrl") or "")
                        candidate_name = str(candidate.get("author") or "").strip().casefold()
                        expected_name = str(channel.get("channel_name") or "").strip().casefold()
                        if CHANNEL_ID_RE.fullmatch(candidate_id) and (
                            handle.casefold() in candidate_url.casefold()
                            or (expected_name and candidate_name == expected_name)
                        ):
                            channel_id = candidate_id
                            break

    if not CHANNEL_ID_RE.fullmatch(channel_id):
        raise RuntimeError("Invidious could not resolve this creator URL to a valid YouTube channel ID.")

    log("Requesting Invidious channel metadata for " + channel_id)
    try:
        channel_info = invidious_json("/api/v1/channels/" + quote(channel_id, safe=""))
    except RuntimeError as exc:
        log("Invidious channel metadata unavailable (" + str(exc)[:220] + "); switching to Piped.")
        return discover_channel_piped(
            channel_id, str(channel.get("channel_name") or channel_id), limit
        )
    channel_name = str(channel_info.get("author") or channel.get("channel_name") or "").strip()
    continuation: str | None = None
    seen_tokens: set[str] = set()
    seen_video_ids: set[str] = set()
    videos: list[dict[str, Any]] = []

    # Invidious channel metadata already carries latestVideos. Use it first so
    # the first ten can be discovered without a second channel-page request.
    first_page = channel_info.get("latestVideos") or []
    if isinstance(first_page, list):
        for item in first_page:
            if not isinstance(item, dict):
                continue
            video_id = str(item.get("videoId") or item.get("id") or "").strip()
            if not VIDEO_ID_RE.fullmatch(video_id) or video_id in seen_video_ids:
                continue
            seen_video_ids.add(video_id)
            thumbnail = ""
            for thumb in item.get("videoThumbnails") or []:
                if isinstance(thumb, dict) and thumb.get("url"):
                    thumbnail = str(thumb["url"])
            videos.append({
                "id": video_id,
                "title": str(item.get("title") or "").strip(),
                "channel_id": channel_id,
                "channel": str(item.get("author") or channel_name).strip(),
                "thumbnail": thumbnail,
                "published": item.get("published"),
                "publishedText": item.get("publishedText"),
                "lengthSeconds": item.get("lengthSeconds"),
            })
            if limit is not None and len(videos) >= limit:
                break

    while limit is None or len(videos) < limit:
        params = {"continuation": continuation} if continuation else None
        log("Requesting Invidious latest-video page for " + channel_id)
        try:
            payload = invidious_json(
                "/api/v1/channels/" + quote(channel_id, safe="") + "/latest",
                params,
            )
        except RuntimeError as exc:
            log("Invidious channel pagination unavailable (" + str(exc)[:220] + "); switching to Piped.")
            return discover_channel_piped(
                channel_id, channel_name or str(channel.get("channel_name") or channel_id), limit
            )
        if isinstance(payload, dict):
            items = payload.get("videos") or []
            continuation = str(payload.get("continuation") or "").strip() or None
        elif isinstance(payload, list):
            items = payload
            continuation = None
        else:
            raise RuntimeError("Invidious returned an unexpected channel-video response.")

        if not isinstance(items, list):
            raise RuntimeError("Invidious returned an invalid video list for this channel.")

        for item in items:
            if not isinstance(item, dict):
                continue
            video_id = str(item.get("videoId") or item.get("id") or "").strip()
            if not VIDEO_ID_RE.fullmatch(video_id) or video_id in seen_video_ids:
                continue
            seen_video_ids.add(video_id)
            thumbnail = ""
            for thumb in item.get("videoThumbnails") or []:
                if isinstance(thumb, dict) and thumb.get("url"):
                    thumbnail = str(thumb["url"])
            videos.append({
                "id": video_id,
                "title": str(item.get("title") or "").strip(),
                "channel_id": channel_id,
                "channel": str(item.get("author") or channel_name).strip(),
                "thumbnail": thumbnail,
                "published": item.get("published"),
                "publishedText": item.get("publishedText"),
                "lengthSeconds": item.get("lengthSeconds"),
            })
            if limit is not None and len(videos) >= limit:
                break

        if not continuation or continuation in seen_tokens or not items:
            break
        seen_tokens.add(continuation)

    if not videos:
        # Some instances include the latest videos directly on the channel object.
        fallback = channel_info.get("latestVideos") or []
        for item in fallback:
            if not isinstance(item, dict):
                continue
            video_id = str(item.get("videoId") or "").strip()
            if VIDEO_ID_RE.fullmatch(video_id):
                videos.append({
                    "id": video_id,
                    "title": str(item.get("title") or "").strip(),
                    "channel_id": channel_id,
                    "channel": str(item.get("author") or channel_name).strip(),
                    "thumbnail": "",
                })
                if limit is not None and len(videos) >= limit:
                    break

    if not videos:
        raise RuntimeError("Invidious resolved the channel but returned no public videos.")

    log("Resolved " + (channel_name or channel_id) + " (" + channel_id + ") and found " + str(len(videos)) + " videos through Invidious.")
    return {"channel_id": channel_id, "channel": channel_name}, videos



def relevance_reason(title: str) -> str | None:
    """Return a topic label only for titles related to practical earning opportunities."""
    text = re.sub(r"\s+", " ", str(title or "")).casefold()
    ai = re.search(r"\b(?:a\.i|ai|artificial intelligence|chatgpt|gpt|ai agents?|ai tools?|automation|automate)\b", text)
    money = re.search(
        r"\b(?:make money|making money|earn money|earning money|money-making|income|passive income|"
        r"side hustle|side hustles|cash|profit|profitable|earnings|paid|paying|salary|millionaire|"
        r"monetiz(?:e|ation)|get rich|financial freedom)\b|\$\s?\d",
        text,
    )
    business = re.search(
        r"\b(?:business(?:es)?|entrepreneur(?:ship)?|e-?commerce|dropship(?:ping)?|affiliate marketing|"
        r"digital products?|online store|online business|freelanc(?:e|ing)|creator business|"
        r"start a company|start a business|business ideas?)\b",
        text,
    )
    business_model = re.search(
        r"\b(?:shopify|etsy|amazon fba|amazon storefront|gumroad|woocommerce|"
        r"print[- ]on[- ]demand|digital products?|dropship(?:ping)?|affiliate marketing|"
        r"sell(?:ing)? courses|sell(?:ing)? templates|online store|side hustles?)\b",
        text,
    )
    jobs = re.search(
        r"\b(?:remote jobs?|work from home|work-from-home|online jobs?|high[- ]paying jobs?|"
        r"jobs that pay|online work|virtual assistant|freelance jobs?)\b",
        text,
    )
    student = re.search(r"\b(?:student|students|college|university)\b", text)
    if ai and (money or business or re.search(r"\b(?:side hustle|sell|selling|monetiz|freelanc|online business)\b", text)):
        return "AI income and AI businesses"
    if re.search(r"\b(?:passive income|side hustles?|ways to make money|make money online|"
                 r"making money online|earn money online|online income|income ideas)\b", text):
        return "passive income and side hustles"
    if business_model:
        return "online business models and selling platforms"
    if jobs:
        return "remote work and high-paying jobs"
    if student and (money or business or jobs):
        return "student earning opportunities"
    if business and money:
        return "business and online earning"
    if money and re.search(r"\b(?:online|internet|work|earn|make|start|build|sell|selling)\b", text):
        return "online earning opportunities"
    if re.search(r"\b(?:get rich|become a millionaire|millionaire business|build wealth with a business)\b", text):
        return "business and wealth-building"
    return None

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
    """Read public video metadata from Invidious, then Piped if all mirrors block access."""
    from urllib.parse import quote

    try:
        details = invidious_json("/api/v1/videos/" + quote(video_id, safe=""))
        if not isinstance(details, dict) or details.get("error"):
            raise RuntimeError("Invidious did not return public video metadata.")
        log("Read video metadata through " + LAST_INVIDIOUS_INSTANCE)
        return details, LAST_INVIDIOUS_INSTANCE
    except RuntimeError as invidious_error:
        log("Invidious video metadata unavailable for " + video_id + " (" + str(invidious_error)[:180] + "); trying Piped.")
    details = piped_json("/streams/" + quote(video_id, safe=""))
    if not isinstance(details, dict) or details.get("error"):
        raise RuntimeError("Piped did not return public video metadata for " + video_id)
    details["_piped"] = True
    details["lengthSeconds"] = details.get("duration")
    details["thumbnail"] = details.get("thumbnailUrl")
    details["author"] = details.get("uploader")
    details["live_status"] = "is_live" if details.get("livestream") is True else ""
    if details.get("livestream") is True:
        details["is_live"] = True
    log("Read video metadata through Piped instance " + LAST_PIPED_INSTANCE)
    return details, "piped::" + LAST_PIPED_INSTANCE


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
    """Download a track, falling back across documented Invidious instances."""
    from urllib.parse import urlencode

    query = urlencode({"id": video_id, "itag": str(itag), "local": "true"})
    instance_order = [instance] + [item for item in INVIDIOUS_INSTANCES if item != instance]
    last_error: Exception | None = None
    started_at = time.monotonic()

    for candidate_instance in instance_order:
        url = candidate_instance.rstrip("/") + "/latest_version?" + query
        for attempt in range(1):
            total = 0
            try:
                log(
                    "Requesting " + label + " for " + video_id + " from "
                    + candidate_instance + " (attempt " + str(attempt + 1) + "/2)."
                )
                with requests.get(
                    url,
                    headers=INVIDIOUS_HEADERS,
                    stream=True,
                    timeout=(20, min(30, INVIDIOUS_STREAM_READ_TIMEOUT)),
                ) as response:
                    if response.status_code in {429, 500, 502, 503, 504} and attempt == 0:
                        raise requests.HTTPError("temporary proxy HTTP " + str(response.status_code))
                    if response.status_code not in (200, 206):
                        last_error = RuntimeError(
                            label + " proxy returned HTTP " + str(response.status_code)
                            + " on " + candidate_instance
                        )
                        log(str(last_error) + "; trying another instance.")
                        break
                    content_type = str(response.headers.get("Content-Type") or "").lower()
                    if "text/html" in content_type or "application/json" in content_type:
                        last_error = RuntimeError(label + " proxy returned a non-media response on " + candidate_instance)
                        log(str(last_error) + "; trying another instance.")
                        break
                    with destination.open("wb") as handle:
                        for chunk in response.iter_content(chunk_size=1024 * 1024):
                            if time.monotonic() - started_at > MAX_TRACK_DOWNLOAD_SECONDS:
                                raise RuntimeError(
                                    label + " stream exceeded the "
                                    + str(MAX_TRACK_DOWNLOAD_SECONDS // 60)
                                    + "-minute total download limit; skipping this candidate."
                                )
                            if chunk:
                                handle.write(chunk)
                                total += len(chunk)
                                if total and total % (10 * 1024 * 1024) < len(chunk):
                                    log(
                                        "Downloaded " + str(total // (1024 * 1024))
                                        + " MB of " + label + " for " + video_id
                                    )

                if total < 100 * 1024:
                    last_error = RuntimeError(
                        label + " response was too small (" + str(total) + " bytes) on " + candidate_instance
                    )
                    log(str(last_error) + "; trying another instance.")
                    destination.unlink(missing_ok=True)
                    break
                log("Downloaded " + label + ": " + str(total) + " bytes via " + candidate_instance)
                return destination
            except requests.RequestException as exc:
                last_error = exc
                destination.unlink(missing_ok=True)
                if attempt == 0:
                    log(
                        label + " request failed on " + candidate_instance
                        + "; retrying once on that instance."
                    )
                    time.sleep(1)
                    continue
                log("Both media attempts failed on " + candidate_instance + "; trying the next instance.")
                break
            except RuntimeError as exc:
                destination.unlink(missing_ok=True)
                if "total download limit" in str(exc):
                    raise
                last_error = exc
                log(str(exc) + "; trying another Invidious instance.")
                break

    raise RuntimeError(
        label + " media download failed across configured Invidious instances: "
        + str(last_error or "unknown error")
    )


def download_piped_track(url: str, destination: Path, label: str, video_id: str) -> Path:
    """Download one direct HTTPS media URL returned by the Piped stream API."""
    from urllib.parse import urlparse

    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc:
        raise RuntimeError("Piped returned an invalid " + label + " URL.")
    started_at = time.monotonic()
    total = 0
    try:
        with requests.get(
            url,
            headers=INVIDIOUS_HEADERS,
            stream=True,
            timeout=(20, min(30, INVIDIOUS_STREAM_READ_TIMEOUT)),
        ) as response:
            if response.status_code not in (200, 206):
                raise RuntimeError("Piped " + label + " stream returned HTTP " + str(response.status_code))
            content_type = str(response.headers.get("Content-Type") or "").lower()
            if "text/html" in content_type or "application/json" in content_type:
                raise RuntimeError("Piped " + label + " URL returned a non-media response.")
            with destination.open("wb") as handle:
                for chunk in response.iter_content(chunk_size=1024 * 1024):
                    if time.monotonic() - started_at > MAX_TRACK_DOWNLOAD_SECONDS:
                        raise RuntimeError("Piped " + label + " exceeded the total download time limit.")
                    if chunk:
                        handle.write(chunk)
                        total += len(chunk)
                        if total and total % (10 * 1024 * 1024) < len(chunk):
                            log("Downloaded " + str(total // (1024 * 1024)) + " MB of Piped " + label + " for " + video_id)
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    if total < 100 * 1024:
        destination.unlink(missing_ok=True)
        raise RuntimeError("Piped " + label + " response was too small (" + str(total) + " bytes).")
    log("Downloaded Piped " + label + ": " + str(total) + " bytes")
    return destination


def download_piped_video(video_id: str, details: dict[str, Any], workdir: Path) -> tuple[Path, Path | None]:
    """Choose a progressive MP4 or a compatible separate video/audio pair from Piped."""
    video_streams = details.get("videoStreams") or []
    audio_streams = details.get("audioStreams") or []
    if not isinstance(video_streams, list):
        video_streams = []
    if not isinstance(audio_streams, list):
        audio_streams = []

    progressive = [
        item for item in video_streams
        if isinstance(item, dict)
        and item.get("videoOnly") is False
        and str(item.get("mimeType") or "").lower() == "video/mp4"
        and item.get("url")
        and 0 < int(item.get("height") or 0) <= YOUTUBE_MAX_VIDEO_HEIGHT
    ]
    if progressive:
        selected = max(progressive, key=lambda item: (
            1 if "avc1" in str(item.get("codec") or "").lower() else 0,
            int(item.get("height") or 0),
            int(item.get("bitrate") or 0),
        ))
        log("Selected Piped progressive MP4 at " + str(selected.get("quality") or selected.get("height")) + ".")
        path = download_piped_track(
            str(selected["url"]), workdir / (video_id + "-piped-progressive.mp4"), "progressive video", video_id
        )
        return path, None

    video_candidates = [
        item for item in video_streams
        if isinstance(item, dict)
        and str(item.get("mimeType") or "").lower() == "video/mp4"
        and item.get("url")
        and 0 < int(item.get("height") or 0) <= YOUTUBE_MAX_VIDEO_HEIGHT
    ]
    if not video_candidates:
        video_candidates = [
            item for item in video_streams
            if isinstance(item, dict) and item.get("url")
            and 0 < int(item.get("height") or 0) <= YOUTUBE_MAX_VIDEO_HEIGHT
        ]
    if not video_candidates:
        raise RuntimeError("Piped did not provide a compatible video track.")
    video = max(video_candidates, key=lambda item: (
        1 if "avc1" in str(item.get("codec") or "").lower() else 0,
        1 if str(item.get("mimeType") or "").lower() == "video/mp4" else 0,
        int(item.get("height") or 0),
        int(item.get("bitrate") or 0),
    ))
    audio_candidates = [
        item for item in audio_streams
        if isinstance(item, dict) and item.get("url")
    ]
    if not audio_candidates:
        raise RuntimeError("Piped did not provide a compatible audio track.")
    audio = max(audio_candidates, key=lambda item: (
        1 if str(item.get("mimeType") or "").lower() == "audio/mp4" else 0,
        int(item.get("bitrate") or 0),
    ))
    log(
        "Selected Piped video " + str(video.get("quality") or video.get("height"))
        + " and audio " + str(audio.get("quality") or audio.get("bitrate")) + "."
    )
    video_path = download_piped_track(
        str(video["url"]), workdir / (video_id + "-piped-video.mp4"), "video", video_id
    )
    audio_ext = ".m4a" if str(audio.get("mimeType") or "").lower() == "audio/mp4" else ".webm"
    audio_path = download_piped_track(
        str(audio["url"]), workdir / (video_id + "-piped-audio" + audio_ext), "audio", video_id
    )
    return video_path, audio_path


def download_video(video_id: str, details: dict[str, Any], instance: str, workdir: Path) -> tuple[Path, Path | None]:
    """Download actual MP4 media, using Piped only if Invidious metadata was unavailable."""
    if details.get("_piped") is True or instance.startswith("piped::"):
        return download_piped_video(video_id, details, workdir)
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
        # Match the already-proven 480p download profile for reliable loading,
        # predictable R2 size and fast mobile playback. Prefer a lower-resolution
        # MP4 track when no format is at or below the configured ceiling.
        within_limit = [
            item for item in video_formats
            if 0 < _format_height(item) <= YOUTUBE_MAX_VIDEO_HEIGHT
        ]
        video_pool = within_limit or [min(video_formats, key=_format_height)]
        # Prefer H.264/AVC when Invidious exposes it at the chosen resolution.
        # This avoids expensive AV1-to-H.264 conversion and improves compatibility.
        h264_pool = [
            item for item in video_pool
            if "avc1" in str(item.get("codecs") or "").lower()
            or "h264" in str(item.get("codecs") or "").lower()
        ]
        if h264_pool:
            video_pool = h264_pool
        video_format = max(video_pool, key=lambda item: (_format_height(item), _format_bitrate(item)))

        # Prefer an MP4/M4A audio track when the source exposes one, otherwise
        # use the best available audio track (usually WebM/Opus).
        mp4_audio_formats = [
            item for item in audio_formats
            if "audio/mp4" in str(item.get("type") or "").lower()
            or str(item.get("container") or "").lower() == "m4a"
        ]
        audio_pool = mp4_audio_formats or audio_formats
        audio_format = max(audio_pool, key=_format_bitrate)
        log("Selected video itag " + str(video_format["itag"]) + " at "
            + str(_format_height(video_format)) + "p; audio itag " + str(audio_format["itag"]) + ".")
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

    # Probe the separate audio track when present. The normal itag 140 track is
    # already AAC; copying it avoids hours of needless re-encoding on long videos.
    audio_stream = embedded_audio
    if audio_source is not None:
        audio_probe = subprocess.run([
            "ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name",
            "-of", "json", str(audio_source),
        ], capture_output=True, text=True, check=True, timeout=120)
        audio_streams = json.loads(audio_probe.stdout).get("streams", [])
        audio_stream = next((item for item in audio_streams if item.get("codec_type") == "audio"), None)
    if not audio_stream:
        raise RuntimeError("Downloaded audio track could not be verified.")

    # Copy H.264 video and AAC audio where possible. Only transcode when a
    # source codec is not browser-compatible.
    video_args = (
        ["-c:v", "copy"] if video_stream.get("codec_name") == "h264"
        else ["-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p"]
    )
    audio_args = (
        ["-c:a", "copy"] if audio_stream.get("codec_name") == "aac"
        else ["-c:a", "aac", "-b:a", "128k"]
    )
    log(
        "Finalizing MP4 with video codec " + str(video_stream.get("codec_name"))
        + " and audio codec " + str(audio_stream.get("codec_name"))
        + (" (copy)" if audio_stream.get("codec_name") == "aac" else " (AAC encode)")
    )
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
    subprocess.run(command, capture_output=True, text=True, check=True, timeout=FFMPEG_TIMEOUT_SECONDS)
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
            "isPublished": False,
        })
        if result.get("success") is not True or result.get("video", {}).get("isPublished") is not False:
            raise RuntimeError("The video service did not confirm that the creator video was staged as hidden.")
    except Exception:
        try:
            edge_post({"action": "learning-video-multipart-abort", "path": path, "uploadId": upload_id})
        except Exception as abort_error:
            log("Warning: could not abort incomplete R2 upload: " + str(abort_error))
        raise


def catalogue_video_description(title: str) -> str:
    """Create conservative topic metadata from the verified title only."""
    name = str(title or "AI learning video").strip().rstrip(".")
    lowered = name.casefold()
    if "index fund" in lowered:
        detail = "This lesson discusses index funds and the investing themes named in the title. It is educational content, not a personal recommendation; returns are uncertain and investments carry risk."
    elif "40 books" in lowered or ("books" in lowered and "rich" in lowered):
        detail = "This lesson focuses on book recommendations connected with money, learning and personal development. Treat recommendations as starting points and choose material that fits your own circumstances."
    elif "remote job" in lowered:
        detail = "This lesson covers remote-work opportunities named in its title. Job availability, eligibility, pay and location restrictions vary; verify each vacancy directly before applying."
    elif "passive income" in lowered:
        detail = "This lesson explores passive-income ideas named in its title. Each idea can involve work, costs and risk; any earnings figure is an example, not a guaranteed outcome."
    elif "digital product" in lowered:
        detail = "This lesson explores digital products as an online-business topic, including the opportunity described in its title. Results depend on demand, execution, costs and platform rules; income is not guaranteed."
    elif "dropshipping" in lowered:
        detail = "This lesson explores the dropshipping business model and the AI-related approach named in its title. Consider supplier reliability, advertising costs, refunds and platform rules before testing any idea."
    elif "side hustle" in lowered:
        detail = "This lesson reviews side-hustle ideas named in its title. Compare the time, startup costs, skills and risks of each option; earnings examples are not promises."
    elif "student" in lowered:
        detail = "This lesson discusses money-making or business ideas framed for students. Check age limits, school commitments, startup costs and local rules before trying an idea; results are not guaranteed."
    elif "claude" in lowered or "make money with ai" in lowered or "using ai" in lowered:
        detail = "This lesson explores the AI or Claude-related online-business idea named in its title. Verify current tool features, pricing, platform policies and customer demand; any income claim is an example, not a guaranteed result."
    elif "make money online" in lowered or "selling" in lowered:
        detail = "This lesson discusses the online-income or selling topic stated in its title. Evaluate the practical work, costs, demand and risks before acting; results and earnings are not guaranteed."
    else:
        detail = "The title does not identify the specific lesson topic in enough detail to summarise its claims. Watch the video for the creator's full context and independently verify any financial or business claims."
    return (name + ". " + detail)[:4000]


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

    try:
        duration_seconds = int(details.get("lengthSeconds") or entry.get("lengthSeconds") or 0)
    except (TypeError, ValueError):
        duration_seconds = 0
    if duration_seconds > YOUTUBE_MAX_DURATION_SECONDS:
        log(
            "Skipping " + video_id + ": duration " + str(duration_seconds // 60)
            + " minutes exceeds the " + str(YOUTUBE_MAX_DURATION_SECONDS // 60)
            + "-minute classroom limit."
        )
        return False

    title = str(details.get("title") or entry.get("title") or "").strip()
    if len(title) < 3:
        raise RuntimeError("The source did not provide a real video title; refusing to publish a placeholder.")
    if not relevance_reason(title):
        log("Skipping " + video_id + " because the final source title does not match the requested money-making topics: " + title)
        return False
    description = str(details.get("description") or "").strip()
    if not description:
        description = catalogue_video_description(title)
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
    log("Staged as unpublished in the website library: " + title)
    return True

def process_channel(channel: dict[str, Any]) -> tuple[int, int]:
    channel_id = str(channel.get("channel_id") or "").strip()
    channel_name = str(channel.get("channel_name") or "").strip()
    initial_done = channel.get("initial_import_complete") is True
    scan_limit = CATALOGUE_SCAN_LIMIT if FULL_CATALOGUE_SCAN else (DAILY_SCAN_LIMIT if initial_done else INITIAL_IMPORT_SCAN_LIMIT)
    channel_url = str(channel["channel_url"])
    log("Checking " + (channel_name or channel_url) + " (scan up to " + str(scan_limit) + " videos)")

    try:
        channel_info, entries = discover_channel(channel, scan_limit)
        channel_id = (
            str(channel_info.get("channel_id") or "").strip()
            or next((str(item.get("channel_id") or "").strip() for item in entries if item.get("channel_id")), "")
            or channel_id
        )
        channel_name = (
            str(channel_info.get("channel") or "").strip()
            or next((str(item.get("channel") or "").strip() for item in entries if item.get("channel")), "")
            or channel_name
            or channel_url
        )
        valid_entries = [item for item in entries if VIDEO_ID_RE.fullmatch(str(item.get("id") or ""))]
        catalogue_matches: list[dict[str, Any]] = []
        for item in valid_entries:
            reason = relevance_reason(str(item.get("title") or ""))
            if reason:
                item["topic_match"] = reason
                catalogue_matches.append(item)
        known = existing_video_ids([str(item["id"]) for item in catalogue_matches])
        fresh = [item for item in catalogue_matches if str(item["id"]) not in known]
        log(
            "Topic filter kept " + str(len(catalogue_matches)) + " of "
            + str(len(valid_entries)) + " catalogue videos; "
            + str(len(valid_entries) - len(catalogue_matches)) + " unrelated titles will be ignored."
        )
        channel_rows = rest_get(
            "ai_learning_videos",
            {
                "select": "source_video_id",
                "source_platform": "eq.youtube",
                "source_channel_id": "eq." + channel_id,
            },
        )
        channel_existing_ids = {
            str(row["source_video_id"]) for row in channel_rows
            if row.get("source_video_id")
        }
        total_existing = len(channel_existing_ids)
        log(
            "Found " + str(len(valid_entries)) + " channel entries; "
            + str(len(known)) + " are already present in this scan; "
            + str(len(fresh)) + " are new. Library already contains "
            + str(total_existing) + " unique videos for this creator."
        )

        if FULL_CATALOGUE_SCAN:
            # Full first-pass scans have no arbitrary per-channel download cap:
            # every new title matching the requested earning themes is attempted.
            target = 0
        elif not initial_done:
            remaining_initial = max(0, INITIAL_IMPORT_TARGET - total_existing)
            if remaining_initial == 0:
                rest_patch("youtube_channel_sources", str(channel["id"]), {
                    "initial_import_complete": True,
                    "last_checked_at": datetime.now(timezone.utc).isoformat(),
                    "last_error": None,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                })
                log(
                    "Initial import already complete: "
                    + str(total_existing) + " unique videos are in the library; switching to daily monitoring."
                )
                return 0, 0
            target = min(YOUTUBE_IMPORT_MAX_PER_CHANNEL, remaining_initial) if YOUTUBE_IMPORT_MAX_PER_CHANNEL else remaining_initial
        else:
            target = YOUTUBE_IMPORT_MAX_PER_CHANNEL

        if target:
            log(
                "Target for this run: " + str(target) + " usable new videos; "
                + "scanning up to " + str(scan_limit) + " channel entries to replace skipped/unsupported items."
            )

        verified = 0
        staged = 0
        attempts = 0
        failures: list[str] = []
        with tempfile.TemporaryDirectory(prefix="youtube-import-") as temp_dir:
            workdir = Path(temp_dir)
            for entry in fresh:
                completed = verified if YOUTUBE_IMPORT_DRY_RUN else staged
                if target and completed >= target:
                    break
                attempts += 1
                video_id = str(entry["id"])
                try:
                    log("Importing candidate " + str(attempts) + "/" + str(len(fresh)) + ": " + video_id)
                    if import_one_video(entry, channel, channel_id, channel_name, workdir):
                        verified += 1
                        if not YOUTUBE_IMPORT_DRY_RUN:
                            staged += 1
                except Exception as exc:
                    message = str(exc).replace("\n", " ")[:350]
                    failures.append(video_id + ": " + message)
                    log("FAILED " + video_id + ": " + message)

        status_error = "; ".join(failures[:5]) if failures else None
        initial_target_met = (
            not YOUTUBE_IMPORT_DRY_RUN
            and (total_existing + staged) >= INITIAL_IMPORT_TARGET
        )
        complete_after = initial_done or initial_target_met or (FULL_CATALOGUE_SCAN and not YOUTUBE_IMPORT_DRY_RUN)
        rest_patch("youtube_channel_sources", str(channel["id"]), {
            "channel_id": channel_id,
            "channel_name": channel_name[:200],
            "initial_import_complete": complete_after,
            "last_checked_at": datetime.now(timezone.utc).isoformat(),
            "last_error": status_error,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })
        log(
            "Channel complete: " + str(verified) + " MP4s verified; "
            + str(staged) + " videos staged as hidden after " + str(attempts)
            + " candidates; " + str(len(failures)) + " candidate(s) skipped/failed."
        )
        if initial_target_met:
            log(
                "Initial import target met: " + str(total_existing + staged)
                + " unique creator videos are staged. Candidate skips are warnings, not a batch failure."
            )
        # Candidate-level 403s, unsupported formats and unavailable videos are
        # recorded in last_error and skipped. They must not fail the whole job
        # when the requested initial target was successfully reached (or during
        # routine daily monitoring).
        return staged, 0
    except Exception as exc:
        message = str(exc).replace("\n", " ")[:500]
        log("Channel scan failed: " + message)
        rest_patch("youtube_channel_sources", str(channel["id"]), {
            "last_checked_at": datetime.now(timezone.utc).isoformat(),
            "last_error": message,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        })
        return 0, 1



def refresh_existing_video_descriptions() -> None:
    """Replace title-only fallback copy only when the matching source returns real description text."""
    rows = rest_get("ai_learning_videos", {
        "select": "id,title,description,source_video_id,source_platform,is_published",
        "source_platform": "eq.youtube",
        "is_published": "eq.true",
        "limit": "1000",
        "order": "created_at.desc",
    })
    candidates = []
    for row in rows:
        video_id = str(row.get("source_video_id") or "").strip()
        current = str(row.get("description") or "").strip()
        if not VIDEO_ID_RE.fullmatch(video_id):
            continue
        fallback = (
            current.startswith("This lesson explores ")
            or current.startswith("This lesson discusses ")
            or current.startswith("The title does not identify ")
        )
        if fallback:
            candidates.append(row)

    if not candidates:
        log("VIDEO DESCRIPTION ENRICHMENT | no published title-only fallback descriptions found.")
        return

    updated = skipped = unavailable = failed = 0
    log("VIDEO DESCRIPTION ENRICHMENT START | title-only fallbacks: " + str(len(candidates)))

    for index, row in enumerate(candidates, 1):
        video_id = str(row.get("source_video_id") or "").strip()
        title = str(row.get("title") or "").strip()
        try:
            details, provider = get_video_details(video_id)
            raw = details.get("description")
            if (not isinstance(raw, str) or not raw.strip()) and not str(provider).startswith("piped::"):
                # Some Invidious mirrors omit creator description text even when
                # video metadata is available. Try the documented Piped streams
                # endpoint before leaving the saved description unchanged.
                try:
                    piped_details = piped_json("/streams/" + video_id)
                    if isinstance(piped_details, dict) and not piped_details.get("error"):
                        details = piped_details
                        provider = "piped::" + LAST_PIPED_INSTANCE
                        raw = details.get("description")
                except Exception as piped_error:
                    log("VIDEO DESCRIPTION PIPED FALLBACK FAILED | " + title + " | " + str(piped_error)[:160])
            if not isinstance(raw, str) or not raw.strip():
                unavailable += 1
                log("VIDEO DESCRIPTION SKIP | original source returned no description | " + title)
                continue

            description = html.unescape(raw)
            description = re.sub(r"(?is)<(script|style)\b[^>]*>.*?</\1>", " ", description)
            description = re.sub(r"(?s)<[^>]+>", " ", description)
            description = re.sub(r"https?://\S+", " ", description)
            description = re.sub(r"\bwww\.\S+", " ", description)
            description = re.sub(r"[ \t]+", " ", description)
            description = re.sub(r"\n[ \t]+", "\n", description)
            description = re.sub(r"\n{3,}", "\n\n", description).strip()

            # Keep the original content details, but avoid using bare links as page copy.
            if len(description) < 100:
                skipped += 1
                log("VIDEO DESCRIPTION SKIP | source description too short after link cleanup | " + title)
                continue

            description = description[:3500]
            rest_patch("ai_learning_videos", str(row["id"]), {
                "description": description,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            })
            updated += 1
            log("VIDEO DESCRIPTION UPDATED " + str(index) + "/" + str(len(candidates)) + " | " + title + " | " + str(len(description)) + " chars | " + provider)
        except Exception as exc:
            failed += 1
            log("VIDEO DESCRIPTION FAILED | " + title + " | " + str(exc).replace("\n", " ")[:180])

    log(
        "VIDEO DESCRIPTION ENRICHMENT COMPLETE | updated=" + str(updated)
        + " | no_source_description=" + str(unavailable)
        + " | too_short=" + str(skipped)
        + " | failed=" + str(failed)
    )



def main() -> None:
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured in GitHub Actions secrets.")
    import_mode = os.getenv("YOUTUBE_IMPORT_MODE", "import").strip().lower()
    if import_mode == "refresh_descriptions":
        refresh_existing_video_descriptions()
        return
    log("Using Invidious for channel resolution, video metadata and local=true video/audio proxy downloads.")
    log("Full catalogue mode: " + ("enabled (up to " + str(CATALOGUE_SCAN_LIMIT) + " videos per creator)" if FULL_CATALOGUE_SCAN else "disabled; daily recent-upload mode applies."))
    if YOUTUBE_IMPORT_DRY_RUN:
        log("DRY RUN is enabled: files will be verified locally and will not be uploaded.")
    else:
        log("Staging mode is enabled: completed videos will be uploaded to R2 as hidden library entries.")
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

    log("Run finished: " + str(total_imported) + " videos staged as hidden; " + str(total_errors) + " video/channel errors.")
    if total_errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
