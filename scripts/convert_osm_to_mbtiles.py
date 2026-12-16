#!/usr/bin/env python3
"""
Converts a raw OpenStreetMap extract (.osm.pbf) into an .mbtiles vector
tileset compatible with this project's styles (basic-preview, dark-preview,
grayscale-preview, osm-preview all expect the OpenMapTiles layer schema).

Under the hood this runs Planetiler (https://github.com/onthegomap/planetiler),
the same tool that produced data/europe_2024.mbtiles (see its
"planetiler:version" tilejson metadata). Planetiler needs either:
  - Docker (preferred - no local Java install required), or
  - a local Java 17+ runtime, in which case this script downloads the
    Planetiler "fat jar" once and caches it under scripts/.cache/.

Usage:
    python scripts/convert_osm_to_mbtiles.py
    python scripts/convert_osm_to_mbtiles.py --input data/sources/other.osm.pbf --output data/other.mbtiles
    python scripts/convert_osm_to_mbtiles.py --method jar --force-download

After it finishes, add the output file as a new "data" entry in config.json
(see README/docs/config.rst), e.g.:

    "data": {
      "ukraine": { "mbtiles": "ukraine.mbtiles" }
    }
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_INPUT = REPO_ROOT / "data" / "sources" / "ukraine-261209.osm.pbf"
DEFAULT_OUTPUT = REPO_ROOT / "data" / "ukraine.mbtiles"

PLANETILER_VERSION = "0.9.1"
PLANETILER_JAR_URL = (
    f"https://github.com/onthegomap/planetiler/releases/download/"
    f"v{PLANETILER_VERSION}/planetiler.jar"
)
PLANETILER_DOCKER_IMAGE = f"ghcr.io/onthegomap/planetiler:{PLANETILER_VERSION}"
CACHE_DIR = Path(__file__).resolve().parent / ".cache"


def tool_available(name: str) -> bool:
    """Returns True if `name` is found on PATH."""
    return shutil.which(name) is not None


def run(cmd: list[str]) -> None:
    """Runs a command, streaming output, and raises if it fails."""
    print(f"$ {' '.join(cmd)}")
    subprocess.run(cmd, check=True)


def convert_via_docker(input_path: Path, output_path: Path, extra_args: list[str]) -> None:
    """Runs Planetiler through its official Docker image."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    run(
        [
            "docker",
            "run",
            "--rm",
            "-v",
            f"{input_path.parent}:/data/sources:ro",
            "-v",
            f"{output_path.parent}:/data/output",
            PLANETILER_DOCKER_IMAGE,
            f"--osm-path=/data/sources/{input_path.name}",
            f"--output=/data/output/{output_path.name}",
            "--download=true",
            *extra_args,
        ]
    )


def ensure_planetiler_jar(force_download: bool) -> Path:
    """Downloads (and caches) the Planetiler fat jar, returning its local path."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    jar_path = CACHE_DIR / f"planetiler-{PLANETILER_VERSION}.jar"
    if jar_path.exists() and not force_download:
        return jar_path

    print(f"Downloading Planetiler v{PLANETILER_VERSION} to {jar_path} ...")
    with urllib.request.urlopen(PLANETILER_JAR_URL) as response, open(
        jar_path, "wb"
    ) as out_file:
        shutil.copyfileobj(response, out_file)
    print("Download complete.")
    return jar_path


def convert_via_jar(
    input_path: Path, output_path: Path, force_download: bool, extra_args: list[str]
) -> None:
    """Runs Planetiler through a locally downloaded jar via `java -jar`."""
    jar_path = ensure_planetiler_jar(force_download)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    run(
        [
            "java",
            "-Xmx8g",
            "-jar",
            str(jar_path),
            f"--osm-path={input_path}",
            f"--output={output_path}",
            "--download=true",
            *extra_args,
        ]
    )


def pick_method(preferred: str) -> str:
    if preferred != "auto":
        return preferred
    if tool_available("docker"):
        return "docker"
    if tool_available("java"):
        return "jar"
    return "none"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_INPUT,
        help=f"Path to the source .osm.pbf file (default: {DEFAULT_INPUT.relative_to(REPO_ROOT)})",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help=f"Path to write the resulting .mbtiles file (default: {DEFAULT_OUTPUT.relative_to(REPO_ROOT)})",
    )
    parser.add_argument(
        "--method",
        choices=["auto", "docker", "jar"],
        default="auto",
        help="Conversion method. 'auto' prefers Docker, falls back to a local Java jar.",
    )
    parser.add_argument(
        "--force-download",
        action="store_true",
        help="Re-download the Planetiler jar even if it's already cached (only used with --method jar).",
    )
    parser.add_argument(
        "planetiler_args",
        nargs="*",
        help="Extra arguments passed through to Planetiler as-is (e.g. --force to overwrite an existing output).",
    )
    args = parser.parse_args()

    if not args.input.exists():
        print(f"ERROR: input file not found: {args.input}", file=sys.stderr)
        return 1

    method = pick_method(args.method)

    if method == "docker":
        print(f"Using Docker ({PLANETILER_DOCKER_IMAGE}) to run Planetiler.")
        convert_via_docker(args.input, args.output, args.planetiler_args)
    elif method == "jar":
        print("Using a local Java runtime to run Planetiler.")
        convert_via_jar(args.input, args.output, args.force_download, args.planetiler_args)
    else:
        print(
            "ERROR: neither 'docker' nor 'java' was found on PATH.\n"
            "Install one of them and re-run this script:\n"
            "  - Docker Desktop: https://www.docker.com/products/docker-desktop/\n"
            "  - Java 17+ (e.g. Temurin): https://adoptium.net/\n",
            file=sys.stderr,
        )
        return 1

    print(f"\nDone: {args.output}")
    print(
        "Next step: add it as a data source in config.json, e.g.\n"
        '  "data": { "ukraine": { "mbtiles": "'
        + args.output.name
        + '" } }'
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
