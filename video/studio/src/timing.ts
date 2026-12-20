import voice from "./voice.json";

export const FPS = 30;
const LINE_GAP_S = 0.35;
const SCENE_TAIL_S = 0.7;
const INTRO_S = 0.6;

export type Line = { file: string; text: string; start: number; frames: number };
export type Scene = { title: string; start: number; frames: number; lines: Line[] };

const f = (s: number) => Math.round(s * FPS);

export const scenes: Scene[] = (() => {
  let cursor = f(INTRO_S);
  return voice.map((scene) => {
    const start = cursor;
    let t = start;
    const lines = scene.lines.map((l) => {
      const line = { file: l.file, text: l.text, start: t, frames: f(l.seconds) };
      t += line.frames + f(LINE_GAP_S);
      return line;
    });
    cursor = t + f(SCENE_TAIL_S);
    return { title: scene.title, start, frames: cursor - start, lines };
  });
})();

export const TOTAL_FRAMES = scenes[scenes.length - 1].start + scenes[scenes.length - 1].frames + f(1.5);
export const scene = (title: string) => scenes.find((s) => s.title === title)!;
