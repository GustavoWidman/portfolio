/**
 * Being carried far along the river: while the page changes place the water runs in rapids, and
 * the river goes under them with the salmon in it. Whoever moves the visitor asks for them; the
 * river, if there is one, listens.
 */
type Listener = (way: number, to?: number) => void;
let listener: Listener | undefined;

/**
 * Starts the rapids, down the page (1) or up (-1), or lets them run out (0). `to` is where the
 * window comes to rest, if that is another place on this page.
 */
export function surge(way: 1 | -1 | 0, to?: number): void {
  listener?.(way, to);
}

export function onSurge(listen: Listener): void {
  listener = listen;
}
