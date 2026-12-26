export class LoadingScreenUI {
    private el = document.getElementById("loading-screen")!;
    private fill = document.getElementById("loading-bar-fill") as HTMLDivElement;
    private label = document.getElementById("loading-label") as HTMLDivElement;

    public setProgress(pct: number, label: string): void {
        this.fill.style.width = `${Math.min(100, Math.max(0, pct))}%`;
        this.label.textContent = label;
    }

    public hide(): void {
        this.el.classList.add("hidden");
    }

    public show(): void {
        this.el.classList.remove("hidden");
    }
}
