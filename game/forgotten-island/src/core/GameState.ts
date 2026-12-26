export enum GameStateName {
    Boot = "boot",
    MainMenu = "mainMenu",
    Loading = "loading",
    Playing = "playing",
    Paused = "paused",
    Cinematic = "cinematic",
    Dead = "dead",
}

import { gameEvents } from "./EventBus";

/**
 * Tiny finite-state machine controlling which top level mode the game is in.
 * UI panels and input handling both react to this instead of maintaining
 * their own ad-hoc flags.
 */
export class GameState {
    private current: GameStateName = GameStateName.Boot;

    public get state(): GameStateName {
        return this.current;
    }

    public set(next: GameStateName): void {
        if (this.current === next) return;
        this.current = next;
        gameEvents.emit("game:stateChanged", { state: next });
    }

    public is(...states: GameStateName[]): boolean {
        return states.includes(this.current);
    }
}
