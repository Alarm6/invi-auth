"""Render the existing story illustrations as depth-aware camera shots."""

import argparse
import subprocess
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort


FPS = 30
STRIDE = 50
OVERLAP = 12
WIDTH, HEIGHT = 1280, 720
ASSETS = Path(__file__).resolve().parents[1] / "dist" / "assets"
# Focus point and camera travel for each shot, in sequence.
CAMERAS = [
    (.60, .51, .12, .020, -.012),
    (.52, .52, .17, .013, -.011),
    (.62, .43, .14, -.014, .012),
    (.56, .48, .17, .014, -.013),
    (.56, .43, .13, -.020, .010),
    (.54, .52, .24, .012, -.012),
    (.62, .48, .13, -.014, -.016),
]


def estimate_depth(session, image):
    preview = cv2.resize(image, (686, 392), interpolation=cv2.INTER_AREA)
    rgb = preview[:, :, ::-1].astype(np.float32) / 255
    rgb = (rgb - np.array([.485, .456, .406], np.float32)) / np.array(
        [.229, .224, .225], np.float32
    )
    depth = session.run(None, {session.get_inputs()[0].name: rgb.transpose(2, 0, 1)[None]})
    disparity = cv2.resize(np.squeeze(depth[0]), (WIDTH, HEIGHT))
    low, high = np.percentile(disparity, [3, 97])
    disparity = np.clip((disparity - low) / max(high - low, 1e-6), 0, 1)
    return (.20 + .80 * cv2.GaussianBlur(disparity, (0, 0), 4.5)).astype(np.float32)


def render_scene(image, disparity, camera, grids, progress):
    focus_x, focus_y, push, drift_x, drift_y = camera
    xx, yy = grids
    aim_x, aim_y = WIDTH * focus_x, HEIGHT * focus_y
    base_x = aim_x + (xx - aim_x) / 1.055
    base_y = aim_y + (yy - aim_y) / 1.055
    source_x, source_y = base_x, base_y
    for _ in range(3):
        depth = cv2.remap(disparity, source_x, source_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        distance = progress * depth
        source_x = base_x - (base_x - aim_x) * push * distance + drift_x * WIDTH * distance
        source_y = base_y - (base_y - aim_y) * push * distance + drift_y * HEIGHT * distance
    return cv2.remap(image, source_x, source_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    model = parser.parse_args().model
    session = ort.InferenceSession(str(model), providers=["CPUExecutionProvider"])
    paths = sorted(ASSETS.glob("flight-*.webp"))
    if len(paths) != len(CAMERAS):
        raise ValueError(f"Expected {len(CAMERAS)} scenes, got {len(paths)}")
    scenes = []
    for path in paths:
        decoded = cv2.imdecode(np.fromfile(path, dtype=np.uint8), cv2.IMREAD_COLOR)
        image = cv2.resize(decoded, (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA)
        scenes.append((image, estimate_depth(session, image)))
        print(f"Depth ready: {path.name}", flush=True)

    grids = np.meshgrid(np.arange(WIDTH, dtype=np.float32), np.arange(HEIGHT, dtype=np.float32))
    output = ASSETS / "institute-flight.mp4"
    command = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "rawvideo", "-pixel_format", "bgr24", "-video_size", f"{WIDTH}x{HEIGHT}",
        "-framerate", str(FPS), "-i", "-", "-an", "-c:v", "libx264",
        "-preset", "fast", "-crf", "20", "-g", "5", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", output.name,
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE, cwd=ASSETS) as encoder:
        for frame_number in range(len(scenes) * STRIDE + OVERLAP):
            scene_index = min(frame_number // STRIDE, len(scenes) - 1)
            local_frame = frame_number - scene_index * STRIDE
            image = render_scene(*scenes[scene_index], CAMERAS[scene_index], grids, local_frame / (STRIDE + OVERLAP - 1))
            if scene_index and local_frame < OVERLAP:
                alpha = local_frame / (OVERLAP - 1)
                alpha = alpha * alpha * (3 - 2 * alpha)
                previous = render_scene(*scenes[scene_index - 1], CAMERAS[scene_index - 1], grids, (STRIDE + local_frame) / (STRIDE + OVERLAP - 1))
                image = cv2.addWeighted(previous, 1 - alpha, image, alpha, 0)
            encoder.stdin.write(image.tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("FFmpeg could not encode the flight")
    print(output, flush=True)


if __name__ == "__main__":
    main()
