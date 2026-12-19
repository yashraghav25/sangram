"""Write web/.env.local from the deployed stack's outputs.

    python scripts/web_env.py [--stack sangram] [--region ap-southeast-2]

Needs the AWS CLI. The map key's value is not a stack output, so it is read
with `aws location describe-key`. Other lines already in .env.local are kept.
"""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENV_FILE = ROOT / "web" / ".env.local"


def aws(*args: str) -> dict:
    exe = shutil.which("aws")
    if exe is None:
        raise SystemExit("aws CLI not found on PATH")
    out = subprocess.run([exe, *args, "--output", "json"], check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def stack_outputs(stack: str, region: str) -> dict[str, str]:
    stacks = aws("cloudformation", "describe-stacks", "--stack-name", stack, "--region", region)["Stacks"]
    return {o["OutputKey"]: o["OutputValue"] for o in stacks[0].get("Outputs", [])}


def env_values(outputs: dict[str, str], region: str, map_key: str) -> dict[str, str]:
    return {
        "VITE_API_URL": outputs["ApiUrl"],
        "VITE_REGION": region,
        "VITE_MAP_API_KEY": map_key,
        "VITE_USER_POOL_ID": outputs["VolunteerUserPoolId"],
        "VITE_USER_POOL_CLIENT_ID": outputs["VolunteerUserPoolClientId"],
    }


def merge(existing: str, values: dict[str, str]) -> str:
    kept = [line for line in existing.splitlines() if line.split("=", 1)[0].strip() not in values]
    return "\n".join([*kept, *(f"{k}={v}" for k, v in values.items())]) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--stack", default="sangram")
    parser.add_argument("--region", default="ap-southeast-2")
    parser.add_argument("--out", type=Path, default=ENV_FILE, help="env file to write (default web/.env.local)")
    args = parser.parse_args()
    env_file = args.out.resolve()

    outputs = stack_outputs(args.stack, args.region)
    key = aws("location", "describe-key", "--key-name", outputs["MapApiKeyName"], "--region", args.region)["Key"]
    values = env_values(outputs, args.region, key)
    existing = env_file.read_text(encoding="utf-8") if env_file.is_file() else ""
    env_file.write_text(merge(existing, values), encoding="utf-8")
    print(f"wrote {', '.join(values)} to {env_file}")


if __name__ == "__main__":
    main()
