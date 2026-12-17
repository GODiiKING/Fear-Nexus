"use strict";

// ==========================================
// VISUAL EFFECTS (canvas, tick based so they freeze while paused)
// ==========================================
window.Effects = {
    items: [],   // rings, bolts, beams
    texts: [],   // floating combat text

    reset() {
        this.items.length = 0;
        this.texts.length = 0;
        const gc = document.getElementById("game-container");
        if (gc) gc.classList.remove("fx-hurt", "fx-astra", "fx-heal");
    },

    ring(x, y, radius, color, life, fill) {
        this.items.push({ kind: "ring", x, y, radius, color, life, max: life, fill: !!fill });
    },

    bolt(x1, y1, x2, y2, color, life) {
        this.items.push({ kind: "bolt", x1, y1, x2, y2, color, life: life || 8, max: life || 8 });
    },

    beam(x, y, angle, length, width, color, life) {
        this.items.push({ kind: "beam", x, y, angle, length, width, color, life, max: life });
    },

    text(x, y, str, color, size) {
        // keep the number of simultaneous texts bounded
        if (this.texts.length > 24) this.texts.shift();
        this.texts.push({ x, y, str, color: color || "#ffffff", size: size || 20, life: 55, max: 55 });
    },

    /** Brief full-screen tint on the game container (CSS animation, not gameplay relevant). */
    flash(cls) {
        const gc = document.getElementById("game-container");
        if (!gc) return;
        gc.classList.remove(cls);
        void gc.offsetWidth; // restart animation
        gc.classList.add(cls);
    },

    draw(ctx) {
        for (let i = this.items.length - 1; i >= 0; i--) {
            const f = this.items[i];
            const t = 1 - f.life / f.max;   // 0 -> 1
            ctx.save();
            ctx.globalAlpha = Math.max(0, f.life / f.max);
            if (f.kind === "ring") {
                const r = f.radius * (0.25 + 0.75 * t);
                ctx.beginPath();
                ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
                if (f.fill) { ctx.fillStyle = f.color; ctx.globalAlpha *= 0.25; ctx.fill(); ctx.globalAlpha = Math.max(0, f.life / f.max); }
                ctx.strokeStyle = f.color; ctx.lineWidth = 6 * (1 - t) + 2; ctx.shadowColor = f.color; ctx.shadowBlur = 18;
                ctx.stroke();
            } else if (f.kind === "bolt") {
                ctx.strokeStyle = f.color; ctx.lineWidth = 3; ctx.shadowColor = f.color; ctx.shadowBlur = 12;
                ctx.beginPath(); ctx.moveTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.stroke();
            } else if (f.kind === "beam") {
                ctx.translate(f.x, f.y); ctx.rotate(f.angle);
                const w = f.width * (1 - t * 0.6);
                const grad = ctx.createLinearGradient(0, 0, f.length, 0);
                grad.addColorStop(0, "rgba(255,255,255,0.95)");
                grad.addColorStop(0.15, f.color);
                grad.addColorStop(1, "rgba(255,192,72,0)");
                ctx.fillStyle = grad; ctx.shadowColor = f.color; ctx.shadowBlur = 30;
                ctx.fillRect(0, -w / 2, f.length, w);
                ctx.fillStyle = "rgba(255,255,255,0.9)";
                ctx.fillRect(0, -w / 6, f.length, w / 3);
            }
            ctx.restore();
            f.life--;
            if (f.life <= 0) this.items.splice(i, 1);
        }

        ctx.save();
        ctx.textAlign = "center";
        for (let i = this.texts.length - 1; i >= 0; i--) {
            const tx = this.texts[i];
            const t = 1 - tx.life / tx.max;
            ctx.globalAlpha = Math.max(0, Math.min(1, tx.life / 20));
            ctx.font = `bold ${tx.size}px Arial`;
            ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,0.85)";
            ctx.strokeText(tx.str, tx.x, tx.y - t * 40);
            ctx.fillStyle = tx.color;
            ctx.fillText(tx.str, tx.x, tx.y - t * 40);
            tx.life--;
            if (tx.life <= 0) this.texts.splice(i, 1);
        }
        ctx.restore();
    }
};
