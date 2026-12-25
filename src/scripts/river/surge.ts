/**
 * Being carried far along the river: while the page changes place the water runs in rapids.
 * Whoever moves the visitor asks for them; the river, if there is one, listens.
 */
let listener: ((way: number) => void) | undefined;

/** Starts the rapids, down the page (1) or up (-1), or lets them run out (0). */
export function surge(way: 1 | -1 | 0): void {
  listener?.(way);
}

export function onSurge(listen: (way: number) => void): void {
  listener = listen;
}
