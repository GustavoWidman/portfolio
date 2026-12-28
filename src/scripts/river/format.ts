/** The layout of the solved water, shared by the worker that writes it and the page that draws it. */

/**
 * Numbers per character: x, y, slot along its line, line; slope, weight, quickness, and the
 * distance to the nearest text, or -1 at the end of a run.
 */
export const STRIDE = 8;
/** Characters are stored in bands of the page this tall, so a window draws a contiguous part. */
export const BAND = 160;
/** Distance between two points of the path the fish keeps to. */
export const PATH_STEP = 8;
/** Windows narrower than this get the phone's course and its smaller characters. */
export const NARROW = 900;
