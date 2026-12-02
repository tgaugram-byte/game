/// <reference lib="webworker" />
import { genChunk } from '../world/gen';
/** World generation off the main thread: the UI never stalls while new land is explored. */
self.onmessage = (e: MessageEvent<{ id: number; seed: number; cx: number; cy: number }>) => {
    const { id, seed, cx, cy } = e.data;
    const d = genChunk(seed, cx, cy);
    (self as unknown as Worker).postMessage({ id, d }, [d.ground.buffer, d.ore.buffer, d.amount.buffer, d.decor.buffer]);
};
