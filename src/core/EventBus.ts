/** Typed global event bus (docs/TECH_ARCHITECTURE.md, principle 1). */
export interface GameEvents {
    'player:footstep': { pos: [number, number, number]; mode: string; surface: string; side: number };
    'player:flashlight': { on: boolean };
    'player:room': { id: string };
    'game:pause': { paused: boolean };
    /** Any sound the enemy may hear. radius = audible distance in metres without obstacles. */
    'noise': { pos: [number, number, number]; radius: number; source: string };
    'door:state': { id: string; open: boolean; pos: [number, number, number]; speed: 'slow' | 'normal' | 'fast' };
    'door:locked': { id: string; pos: [number, number, number] };
    'sfx': { name: string; pos?: [number, number, number]; gain?: number };
    'enemy:state': { state: string };
    'player:caught': {};
    'toast': { text: string; ms?: number };
    'power': { on: boolean };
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
