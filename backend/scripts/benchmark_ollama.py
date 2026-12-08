import argparse
import json
import os
import statistics
import sys
import time
from pathlib import Path
import urllib.error
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from config import DEFAULT_OLLAMA_MODEL
from services.chatbot_prompts import SYSTEM_INSTRUCTIONS


TEST_MESSAGES = (
    (
        "normal",
        [{"role": "user", "content": "Hi. Can you help me plan a good study day?"}],
    ),
    (
        "academic stress",
        [
            {
                "role": "user",
                "content": (
                    "I'm stressed about exams next week and feel behind. "
                    "What's one manageable thing I can do today?"
                ),
            }
        ],
    ),
    (
        "follow-up context",
        [
            {"role": "user", "content": "I keep procrastinating on chemistry."},
            {
                "role": "assistant",
                "content": "Try a short, ten-minute review of one topic.",
            },
            {
                "role": "user",
                "content": "I tried that yesterday. How should I build on it today?",
            },
        ],
    ),
    (
        "long message",
        [
            {
                "role": "user",
                "content": (
                    "I have several assignments, exams, and activities this week. "
                    "I am trying to make a plan that includes breaks and sleep. "
                    "Please suggest a simple way to choose what to do first and "
                    "how to divide a large task into smaller steps."
                ),
            }
        ],
    ),
)


def _request_json(base_url, path, payload=None):
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}{path}",
        data=body,
        headers={"Content-Type": "application/json"} if body else {},
        method="POST" if body else "GET",
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.loads(response.read())


def _installed_models(base_url):
    response = _request_json(base_url, "/api/tags")
    return {
        model.get("name")
        for model in response.get("models", [])
        if isinstance(model, dict) and isinstance(model.get("name"), str)
    }


def _model_memory(base_url, model_name):
    try:
        running = _request_json(base_url, "/api/ps").get("models", [])
    except (OSError, ValueError, urllib.error.URLError):
        return None
    for model in running:
        if isinstance(model, dict) and model.get("name") == model_name:
            return {
                key: model[key]
                for key in ("size", "size_vram")
                if isinstance(model.get(key), int)
            }
    return None


def _run_case(base_url, model_name, label, messages, options, keep_alive):
    payload = {
        "model": model_name,
        "messages": [
            {"role": "system", "content": SYSTEM_INSTRUCTIONS},
            *messages,
        ],
        "stream": True,
        "think": False,
        "keep_alive": keep_alive,
        "options": options,
    }
    body = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        f"{base_url.rstrip('/')}/api/chat",
        data=body,
        headers={"Content-Type": "application/json"},
    )
    started = time.perf_counter()
    first_token_seconds = None
    response_parts = []
    with urllib.request.urlopen(request, timeout=120) as response:
        for line in response:
            chunk = json.loads(line)
            if chunk.get("error"):
                raise RuntimeError(chunk["error"])
            message = chunk.get("message")
            token = message.get("content", "") if isinstance(message, dict) else ""
            if token:
                if first_token_seconds is None:
                    first_token_seconds = time.perf_counter() - started
                response_parts.append(token)
            if chunk.get("done") is True:
                break
    total_seconds = time.perf_counter() - started
    return {
        "case": label,
        "ttft_seconds": first_token_seconds,
        "total_seconds": total_seconds,
        "response": "".join(response_parts),
        "memory_bytes": _model_memory(base_url, model_name),
    }


def main():
    parser = argparse.ArgumentParser(
        description="Compare Ollama models on identical Zenvia chatbot prompts."
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434"),
    )
    parser.add_argument(
        "--previous-model",
        default=os.environ.get("PREVIOUS_OLLAMA_MODEL", "llama3:latest"),
    )
    parser.add_argument(
        "--new-model",
        default=os.environ.get("OLLAMA_MODEL", DEFAULT_OLLAMA_MODEL),
    )
    parser.add_argument("--repeats", type=int, default=1)
    arguments = parser.parse_args()
    if arguments.repeats < 1:
        parser.error("--repeats must be at least 1")

    try:
        installed = _installed_models(arguments.base_url)
    except (OSError, ValueError, urllib.error.URLError) as error:
        parser.error(f"Cannot reach Ollama at {arguments.base_url}: {error}")
    missing = [
        model
        for model in (arguments.previous_model, arguments.new_model)
        if model not in installed
    ]
    if missing:
        parser.error(
            "Install the models before benchmarking: "
            + ", ".join(f"`ollama pull {model}`" for model in missing)
        )

    options = {
        "num_ctx": int(os.environ.get("OLLAMA_NUM_CTX", "2048")),
        "num_predict": int(os.environ.get("OLLAMA_NUM_PREDICT", "256")),
        "temperature": float(os.environ.get("OLLAMA_TEMPERATURE", "0.7")),
    }
    keep_alive = os.environ.get("OLLAMA_KEEP_ALIVE", "5m")
    results = {}
    errors_by_model = {}
    for model_name in dict.fromkeys(
        (arguments.previous_model, arguments.new_model)
    ):
        results[model_name] = []
        errors = []
        print(f"\n== {model_name} ==")
        for repeat in range(arguments.repeats):
            for label, messages in TEST_MESSAGES:
                try:
                    result = _run_case(
                        arguments.base_url,
                        model_name,
                        label,
                        messages,
                        options,
                        keep_alive,
                    )
                except (OSError, ValueError, RuntimeError) as error:
                    errors.append({"case": label, "error": str(error)})
                    print(f"{label} #{repeat + 1}: ERROR {error}")
                    continue
                result["repeat"] = repeat + 1
                results[model_name].append(result)
                ttft = result["ttft_seconds"]
                ttft_display = f"{ttft:.2f}s" if ttft is not None else "n/a"
                print(
                    f"{label} #{repeat + 1}: TTFT {ttft_display}, "
                    f"total {result['total_seconds']:.2f}s"
                )
                print(f"Response: {result['response']}\n")
        errors_by_model[model_name] = errors

    print("\n== Summary ==")
    for model_name in dict.fromkeys(
        (arguments.previous_model, arguments.new_model)
    ):
        model_results = results[model_name]
        errors = errors_by_model[model_name]
        ttfts = [
            item["ttft_seconds"]
            for item in model_results
            if item["ttft_seconds"] is not None
        ]
        totals = [item["total_seconds"] for item in model_results]
        memories = [
            item["memory_bytes"]
            for item in model_results
            if item["memory_bytes"] is not None
        ]
        print(
            f"{model_name}: average TTFT "
            f"{statistics.mean(ttfts):.2f}s" if ttfts else f"{model_name}: TTFT n/a"
        )
        print(
            f"  average total: {statistics.mean(totals):.2f}s"
            if totals
            else "  average total: n/a"
        )
        print(f"  model memory samples: {memories or 'not reported by Ollama'}")
        total_cases = len(model_results) + len(errors)
        error_rate = len(errors) / total_cases if total_cases else 0
        print(f"  errors: {len(errors)}/{total_cases} ({error_rate:.0%})")
    print(
        "Quality is not scored automatically; compare the printed answers "
        "against the same helpfulness, accuracy, tone, and safety rubric."
    )


if __name__ == "__main__":
    main()
