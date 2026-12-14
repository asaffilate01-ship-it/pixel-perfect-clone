/** Existing local/online board geometry; keep the server rule parity unchanged. */
export const LADDERS:Record<number,number>={4:14,14:28,40:59,51:71,63:84};
export const SNAKES:Record<number,number>={17:7,32:12,48:26,69:49,88:68,96:76};
export const JUMPS:Record<number,number>={...LADDERS,...SNAKES};
export const LUDO_HOME=57;
export const LUDO_SAFE=new Set([1,9,14,22,27,35,40,48]);
