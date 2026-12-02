/** Typed global event bus (docs/TECH_ARCHITECTURE.md, principle 1). */
export interface GameEvents {
    'player:footstep': { pos: [number, number, number]; mode: string; surface: string; side: number };
    'player:flashlight': { on: boolean };
    'player:room': { id: string };
    'game:pause': { paused: boolean };
}
type Handler<T> = (payload: T) => void;

class EventBus {
    private map = new Map<keyof GameEvents, Set<Handler<any>>>();
    on<K extends keyof GameEvents>(k: K, h: Handler<GameEvents[K]>) {
        let s = this.map.get(k);
        if (!s) { s = new Set(); this.map.set(k, s); }
        s.add(h);
        return () => s!.delete(h);
    }
    emit<K extends keyof GameEvents>(k: K, payload: GameEvents[K]) { this.map.get(k)?.forEach(h => h(payload)); }
}

export const bus = new EventBus();
