/**
 * Original, hand-authored SVG item icons.
 *
 * Emoji render differently on every OS (and read as "prototype" instantly),
 * so each item that can appear in the hotbar or inventory gets a small
 * vector icon here: flat shaded, warm-tinted, with a soft contact shadow so
 * it sits in a dark HUD slot the way painted game icons do.
 */

let uid = 0;

function grad(id: string, stops: Array<[string, string]>, x1 = 0, y1 = 0, x2 = 0, y2 = 1): string {
    const body = stops.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join("");
    return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${body}</linearGradient>`;
}

function wrap(inner: string, defs: string): string {
    return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${defs}${inner}</svg>`;
}

const builders: Record<string, () => string> = {
    stoneKnife: () => {
        const n = ++uid;
        const defs = grad(`blade${n}`, [["0", "#f4f1e6"], ["0.45", "#b9c0bd"], ["1", "#6d7674"]], 0, 0, 1, 1);
        return wrap(
            `<ellipse cx="33" cy="56" rx="17" ry="4" fill="rgba(0,0,0,0.45)"/>
             <g transform="rotate(-38 32 32)">
               <path d="M26 40 L36 40 L34 8 Q32 3 30 8 Z" fill="url(#blade${n})" stroke="#3a3f3d" stroke-width="1"/>
               <path d="M31 9 L33 38" stroke="#f7f4ea" stroke-width="1.2" opacity="0.65"/>
               <rect x="27" y="39" width="10" height="4" rx="1.5" fill="#4a4033"/>
               <rect x="28" y="42" width="8" height="16" rx="3" fill="#6b5138"/>
               <path d="M28 45 h8 M28 49 h8 M28 53 h8" stroke="#3d2c1c" stroke-width="1.6" opacity="0.85"/>
             </g>`,
            `<defs>${defs}</defs>`
        );
    },
    stoneAxe: () => {
        const n = ++uid;
        const defs = grad(`wood${n}`, [["0", "#8a6a45"], ["1", "#4a3421"]], 0, 0, 1, 1) + grad(`head${n}`, [["0", "#b8bcb6"], ["1", "#5c625e"]], 0, 0, 1, 1);
        return wrap(
            `<ellipse cx="32" cy="57" rx="16" ry="4" fill="rgba(0,0,0,0.45)"/>
             <g transform="rotate(24 32 32)">
               <rect x="29" y="12" width="6" height="44" rx="3" fill="url(#wood${n})"/>
               <path d="M29 20 L14 14 Q8 16 12 26 L29 30 Z" fill="url(#head${n})" stroke="#34383a" stroke-width="1"/>
               <path d="M30 20 L18 16" stroke="#e8ebe4" stroke-width="1.4" opacity="0.7"/>
               <path d="M30 44 h4 M30 48 h4" stroke="#2f2114" stroke-width="1.4"/>
             </g>`,
            `<defs>${defs}</defs>`
        );
    },
    coconut: () => {
        const n = ++uid;
        const defs = grad(`husk${n}`, [["0", "#b9d36a"], ["0.5", "#6f9c3c"], ["1", "#3f6622"]], 0, 0, 1, 1);
        return wrap(
            `<ellipse cx="32" cy="56" rx="13" ry="3.5" fill="rgba(0,0,0,0.45)"/>
             <circle cx="32" cy="32" r="20" fill="url(#husk${n})" stroke="#2f4f18" stroke-width="1.2"/>
             <path d="M18 26 Q26 14 40 18" stroke="#dff0a6" stroke-width="2.4" fill="none" opacity="0.55"/>
             <ellipse cx="27" cy="24" rx="3" ry="2" fill="#2d4416" opacity="0.8"/>
             <ellipse cx="37" cy="26" rx="3" ry="2" fill="#2d4416" opacity="0.8"/>
             <ellipse cx="32" cy="35" rx="3.4" ry="2.2" fill="#2d4416" opacity="0.8"/>
             <path d="M24 42 Q32 46 40 42" stroke="#33521a" stroke-width="1.4" fill="none" opacity="0.6"/>`,
            `<defs>${defs}</defs>`
        );
    },
    stone: () => {
        const n = ++uid;
        const defs = grad(`rock${n}`, [["0", "#b9b7b0"], ["0.55", "#807e77"], ["1", "#4f4e49"]], 0, 0, 1, 1);
        return wrap(
            `<ellipse cx="32" cy="54" rx="17" ry="4" fill="rgba(0,0,0,0.45)"/>
             <path d="M14 44 L19 22 L33 14 L48 22 L50 40 L38 52 L22 51 Z" fill="url(#rock${n})" stroke="#3c3b37" stroke-width="1.2"/>
             <path d="M19 22 L33 26 L48 22" stroke="#d6d4cc" stroke-width="1.6" fill="none" opacity="0.5"/>
             <path d="M33 26 L38 52" stroke="#55534e" stroke-width="1.4" fill="none" opacity="0.7"/>
             <path d="M33 26 L22 51" stroke="#6b6962" stroke-width="1.2" fill="none" opacity="0.6"/>`,
            `<defs>${defs}</defs>`
        );
    },
    wood: () => {
        const n = ++uid;
        const defs = grad(`plank${n}`, [["0", "#d8b98a"], ["1", "#9a7548"]], 0, 0, 0, 1);
        return wrap(
            `<ellipse cx="32" cy="55" rx="18" ry="4" fill="rgba(0,0,0,0.45)"/>
             <g transform="rotate(-12 32 32)">
               <rect x="10" y="20" width="44" height="10" rx="2" fill="url(#plank${n})" stroke="#5b3f24" stroke-width="1"/>
               <rect x="12" y="31" width="44" height="10" rx="2" fill="url(#plank${n})" stroke="#5b3f24" stroke-width="1"/>
               <rect x="9" y="42" width="44" height="10" rx="2" fill="url(#plank${n})" stroke="#5b3f24" stroke-width="1"/>
               <path d="M18 25 h20 M20 36 h22 M17 47 h20" stroke="#8a6a42" stroke-width="1.1" opacity="0.8"/>
               <circle cx="15" cy="25" r="1.4" fill="#4b3420"/><circle cx="49" cy="36" r="1.4" fill="#4b3420"/>
             </g>`,
            `<defs>${defs}</defs>`
        );
    },
    clothShard: () => {
        const n = ++uid;
        const defs = grad(`cloth${n}`, [["0", "#e8dfc9"], ["1", "#a89a7c"]], 0, 0, 1, 1);
        return wrap(
            `<ellipse cx="32" cy="54" rx="16" ry="4" fill="rgba(0,0,0,0.45)"/>
             <path d="M12 22 L40 14 L52 34 L42 50 L18 46 Z" fill="url(#cloth${n})" stroke="#6f6449" stroke-width="1.1"/>
             <path d="M18 24 L36 20 M20 32 L44 26 M22 40 L42 36" stroke="#c6b696" stroke-width="1.6" opacity="0.8"/>
             <path d="M12 22 L18 46 M40 14 L42 50" stroke="#7d7053" stroke-width="1" stroke-dasharray="2 2" opacity="0.7"/>`,
            `<defs>${defs}</defs>`
        );
    },
    flint: () => {
        const n = ++uid;
        const defs = grad(`flint${n}`, [["0", "#6b7280"], ["1", "#23262b"]], 0, 0, 1, 1);
        return wrap(
            `<ellipse cx="32" cy="55" rx="13" ry="3.5" fill="rgba(0,0,0,0.45)"/>
             <path d="M20 46 L26 18 L42 12 L48 32 L36 52 Z" fill="url(#flint${n})" stroke="#15171a" stroke-width="1.2"/>
             <path d="M26 18 L38 30 L36 52" stroke="#9aa3ad" stroke-width="1.4" fill="none" opacity="0.55"/>`,
            `<defs>${defs}</defs>`
        );
    },
    fiber: () => wrap(
        `<ellipse cx="32" cy="55" rx="14" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <path d="M32 52 C26 40 20 34 14 26 M32 52 C30 38 30 26 32 14 M32 52 C38 40 44 34 50 24" stroke="#7fae4a" stroke-width="3" fill="none" stroke-linecap="round"/>
         <path d="M32 52 C34 42 36 36 40 30" stroke="#a7cf6d" stroke-width="2" fill="none" stroke-linecap="round"/>`,
        ""
    ),
    berries: () => wrap(
        `<ellipse cx="32" cy="55" rx="13" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <circle cx="24" cy="38" r="8" fill="#a3272f"/><circle cx="38" cy="40" r="8" fill="#8d1f28"/>
         <circle cx="32" cy="27" r="8" fill="#b83039"/>
         <circle cx="21" cy="35" r="2.4" fill="#e2707a" opacity="0.85"/><circle cx="30" cy="24" r="2.4" fill="#e2707a" opacity="0.85"/>
         <path d="M32 19 C34 12 40 10 44 12" stroke="#4d7a2b" stroke-width="2" fill="none"/>`,
        ""
    ),
    rawFish: () => wrap(
        `<ellipse cx="32" cy="54" rx="15" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <path d="M14 34 C22 20 40 20 48 32 C42 46 22 48 14 34 Z" fill="#8fa3ad" stroke="#41525b" stroke-width="1.2"/>
         <path d="M48 32 L58 24 L56 40 Z" fill="#7d919b" stroke="#41525b" stroke-width="1.2"/>
         <circle cx="24" cy="31" r="2" fill="#1f2b31"/>`,
        ""
    ),
    cookedFish: () => wrap(
        `<ellipse cx="32" cy="54" rx="15" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <path d="M14 34 C22 20 40 20 48 32 C42 46 22 48 14 34 Z" fill="#c99253" stroke="#6d431d" stroke-width="1.2"/>
         <path d="M48 32 L58 24 L56 40 Z" fill="#b57f43" stroke="#6d431d" stroke-width="1.2"/>
         <path d="M22 28 L36 40 M30 24 L42 38" stroke="#8a5c2c" stroke-width="1.3" opacity="0.8"/>`,
        ""
    ),
    freshWater: () => {
        const n = ++uid;
        const defs = grad(`drop${n}`, [["0", "#bfeaf6"], ["1", "#2f7fa8"]], 0, 0, 0, 1);
        return wrap(
            `<ellipse cx="32" cy="55" rx="12" ry="3.5" fill="rgba(0,0,0,0.45)"/>
             <path d="M32 10 C40 22 48 30 48 39 C48 49 41 56 32 56 C23 56 16 49 16 39 C16 30 24 22 32 10 Z" fill="url(#drop${n})" stroke="#1d5b78" stroke-width="1.2"/>
             <path d="M24 38 Q24 30 31 24" stroke="#e8f8ff" stroke-width="2.4" fill="none" opacity="0.7"/>`,
            `<defs>${defs}</defs>`
        );
    },
    dirtyWater: () => wrap(
        `<ellipse cx="32" cy="55" rx="12" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <path d="M32 10 C40 22 48 30 48 39 C48 49 41 56 32 56 C23 56 16 49 16 39 C16 30 24 22 32 10 Z" fill="#8a7b4e" stroke="#4d4327" stroke-width="1.2"/>
         <path d="M23 40 q4 -3 8 0 q4 3 8 0" stroke="#5d5230" stroke-width="2" fill="none"/>`,
        ""
    ),
    bandage: () => wrap(
        `<ellipse cx="32" cy="54" rx="14" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <rect x="10" y="24" width="44" height="16" rx="6" fill="#efe9da" stroke="#a89f89" stroke-width="1.2"/>
         <rect x="24" y="28" width="6" height="8" fill="#c9c0aa"/><rect x="34" y="28" width="6" height="8" fill="#c9c0aa"/>`,
        ""
    ),
    woodenSpear: () => wrap(
        `<ellipse cx="32" cy="55" rx="14" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <path d="M40 54 L20 16" stroke="#8a6a45" stroke-width="4" stroke-linecap="round"/>
         <path d="M22 20 L16 6 L28 12 Z" fill="#b9bdb6" stroke="#3d4140" stroke-width="1.2"/>
         <path d="M24 22 L30 18" stroke="#e6e6df" stroke-width="1.6"/>`,
        ""
    ),
    stonePickaxe: () => wrap(
        `<ellipse cx="32" cy="55" rx="14" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <rect x="29" y="14" width="5" height="40" rx="2.5" fill="#7d5d3c"/>
         <path d="M12 20 Q32 8 52 20 Q32 18 12 20 Z" fill="#9aa09a" stroke="#3d4140" stroke-width="1.2"/>`,
        ""
    ),
    fishingRod: () => wrap(
        `<ellipse cx="32" cy="55" rx="14" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <path d="M18 54 L46 12" stroke="#8a6a45" stroke-width="3" stroke-linecap="round"/>
         <path d="M46 12 Q52 26 44 34" stroke="#d8d4c4" stroke-width="1" fill="none"/>
         <circle cx="44" cy="35" r="2" fill="#c9a44c"/>`,
        ""
    ),
    campfireKit: () => wrap(
        `<ellipse cx="32" cy="55" rx="14" ry="4" fill="rgba(0,0,0,0.45)"/>
         <path d="M18 52 L46 46 M18 46 L46 52" stroke="#6b4a2c" stroke-width="4" stroke-linecap="round"/>
         <path d="M32 12 C38 22 44 28 40 36 C44 38 44 44 38 46 C40 38 34 34 34 28 C30 34 28 38 26 46 C18 42 20 30 26 24 C26 30 28 32 30 26 Z" fill="#f0a13a" stroke="#c05a16" stroke-width="1"/>`,
        ""
    ),
    foundationKit: () => wrap(
        `<ellipse cx="32" cy="55" rx="16" ry="4" fill="rgba(0,0,0,0.45)"/>
         <path d="M12 40 L32 30 L52 40 L32 50 Z" fill="#b08a5a" stroke="#5b3f24" stroke-width="1.2"/>
         <path d="M18 39 L32 43 L46 39" stroke="#8a6a42" stroke-width="1.4" fill="none"/>`,
        ""
    ),
    wallKit: () => wrap(
        `<ellipse cx="32" cy="55" rx="16" ry="4" fill="rgba(0,0,0,0.45)"/>
         <rect x="14" y="16" width="36" height="34" rx="2" fill="#c3a173" stroke="#5b3f24" stroke-width="1.2"/>
         <path d="M14 28 h36 M14 39 h36 M26 16 v12 M38 28 v11 M26 39 v11" stroke="#8a6a42" stroke-width="1.2"/>`,
        ""
    ),
    leanToKit: () => wrap(
        `<ellipse cx="32" cy="55" rx="16" ry="4" fill="rgba(0,0,0,0.45)"/>
         <path d="M12 48 L30 18 L52 44 Z" fill="#c9a86f" stroke="#6b4a2c" stroke-width="1.4"/>
         <path d="M16 44 L32 22 M22 46 L36 24 M28 48 L40 26 M34 49 L44 30 M40 50 L48 35" stroke="#8a6a42" stroke-width="1.2"/>
         <path d="M18 48 L18 54 M48 44 L48 52" stroke="#5b3f24" stroke-width="2.6"/>`,
        ""
    ),
    notebook: () => wrap(
        `<ellipse cx="32" cy="55" rx="14" ry="3.5" fill="rgba(0,0,0,0.45)"/>
         <rect x="18" y="12" width="28" height="38" rx="3" fill="#8a5c33" stroke="#4a3018" stroke-width="1.3"/>
         <rect x="22" y="16" width="22" height="30" rx="1.5" fill="#e6dcc0"/>
         <path d="M26 23 h14 M26 28 h14 M26 33 h10" stroke="#9b8f6d" stroke-width="1.2"/>`,
        ""
    ),
};

/** Returns inline SVG markup for the item; falls back to a neutral crate glyph. */
export function itemIconSvg(itemId: string): string {
    const builder = builders[itemId];
    if (builder) return builder();
    return wrap(
        `<rect x="14" y="16" width="36" height="32" rx="3" fill="#8f8570" stroke="#4d4535" stroke-width="1.3"/>
         <path d="M14 24 h36 M14 40 h36" stroke="#4d4535" stroke-width="1.2" opacity="0.7"/>`,
        ""
    );
}

/** Icon used by the survival meters (line art, tinted by CSS). */
export function vitalIconSvg(kind: "hunger" | "thirst" | "energy" | "comfort" | "hygiene" | "health"): string {
    const stroke = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
    switch (kind) {
        case "hunger":
            return `<svg viewBox="0 0 24 24"><path d="M8 3v7M5 3v4a3 3 0 0 0 6 0V3M8 10v11" ${stroke}/><path d="M16 3c2 1 3 3 3 6s-1 4-3 4v8" ${stroke}/></svg>`;
        case "thirst":
            return `<svg viewBox="0 0 24 24"><path d="M12 3c3.5 4 6 7 6 10a6 6 0 0 1-12 0c0-3 2.5-6 6-10Z" ${stroke}/></svg>`;
        case "energy":
            return `<svg viewBox="0 0 24 24"><path d="M13 2 5 14h6l-1 8 8-12h-6l1-8Z" ${stroke}/></svg>`;
        case "comfort":
            return `<svg viewBox="0 0 24 24"><path d="M12 3c1 3 4 4 4 7a4 4 0 0 1-8 0c0-3 3-4 4-7Z" ${stroke}/><path d="M4 20h16" ${stroke}/></svg>`;
        case "hygiene":
            return `<svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.4L18 9l-4.2 1.6L12 15l-1.8-4.4L6 9l4.2-1.6L12 3Z" ${stroke}/><path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9L18 15Z" ${stroke}/></svg>`;
        case "health":
            return `<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9Z" ${stroke}/></svg>`;
    }
}
