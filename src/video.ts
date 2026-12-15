/**
 * Optional MP4 compilation for capture_sequence steps.
 *
 * GIFs are universal but heavy and low-colour; when ffmpeg is available on
 * PATH (or at SNAPMCP_FFMPEG), the same frames can be compiled to a small
 * H.264 MP4 with the concat demuxer. Without ffmpeg the feature fails with
 * an actionable error instead of silently skipping the video.
 *
 * @module
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export interface VideoFrame {
  filePath: string;
  /** How long this frame stays on screen, in milliseconds. */
  durationMs: number;
}

/** Locate a working ffmpeg binary (SNAPMCP_FFMPEG wins over PATH). */
export function findFfmpeg(): string | null {
  const candidates = [process.env.SNAPMCP_FFMPEG, "ffmpeg"].filter(
    (value): value is string => Boolean(value?.trim()),
  );
  for (const candidate of candidates) {
    try {
      const probe = spawnSync(candidate, ["-version"], { encoding: "utf-8" });
      if (probe.status === 0) return candidate;
    } catch {
      // A throwing spawnSync (missing binary, mocked registry) just means
      // this candidate is unusable; try the next one.
    }
  }
  return null;
}

function concatListPath(outputPath: string): string {
  return path.join(
    path.dirname(outputPath),
    "." + path.basename(outputPath) + ".concat.txt",
  );
}

function escapeConcatPath(filePath: string): string {
  return filePath.replace(/'/g, "'\\''");
}

/**
 * Compile still frames into an H.264 MP4 (yuv420p, faststart) at outputPath.
 * Frames may be PNG or JPEG. Throws when ffmpeg is unavailable or fails.
 */
export function createVideo(
  frames: VideoFrame[],
  outputPath: string,
): string {
  if (frames.length < 2) {
    throw new Error("compileVideo requires at least 2 frames");
  }
  const ffmpeg = findFfmpeg();
  if (!ffmpeg) {
    throw new Error(
      "compileVideo requires ffmpeg on PATH (or set SNAPMCP_FFMPEG to its path), e.g. install it with your package manager: apt install ffmpeg / brew install ffmpeg",
    );
  }
  const listPath = concatListPath(outputPath);
  const lines: string[] = [];
  for (const frame of frames) {
    lines.push("file '" + escapeConcatPath(path.resolve(frame.filePath)) + "'");
    lines.push("duration " + (frame.durationMs / 1000).toFixed(3));
  }
  // The concat demuxer needs the last file repeated to honour its duration.
  lines.push("file '" + escapeConcatPath(path.resolve(frames[frames.length - 1].filePath)) + "'");
  fs.writeFileSync(listPath, lines.join("\n") + "\n", "utf-8");
  try {
    const result = spawnSync(
      ffmpeg,
      [
        "-y",
        "-f", "concat", "-safe", "0", "-i", listPath,
        "-fps_mode", "vfr",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        outputPath,
      ],
      { encoding: "utf-8" },
    );
    if (result.status !== 0) {
      const stderr = (result.stderr ?? "").trim().split("\n").slice(-5).join(" ");
      throw new Error("ffmpeg failed to compile the video: " + stderr);
    }
  } finally {
    fs.rmSync(listPath, { force: true });
  }
  return outputPath;
}
