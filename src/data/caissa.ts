/**
 * The chess puzzles of the caissa picture: the h8 corner of the board, files d to h and ranks
 * 4 to 8, white to move. Every piece of the position is inside that corner.
 */
import { both } from "./types";
import type { Localized } from "./types";

/** White in capitals, as in FEN: `Rd7` is a white rook on d7, `rf8` a black rook on f8. */
export type Placed = string;

export interface Step {
  /** Every legal white move that ends inside the corner, as from and to: `d7h7`. */
  legal: string;
  /** The only move that keeps the promise of the puzzle. */
  key: string;
  /** Black's only answer, when the key is not mate yet. */
  reply?: string;
}

export interface Puzzle {
  pieces: Placed[];
  steps: Step[];
  /** Where the black king falls: direction in files and ranks, and how far in degrees. */
  fall: [file: number, rank: number, degrees: number];
}

export const PUZZLES: Puzzle[] = [
  {
    pieces: ["Kg4", "Rd7", "Nf6", "kh8", "rf8", "be5"],
    steps: [
      {
        legal:
          "d7d8 d7e7 d7f7 d7g7 d7h7 d7d6 d7d5 d7d4 f6e8 f6g8 f6h7 f6h5 f6e4 f6d5 g4f5 g4g5 g4h5 g4h4",
        key: "d7h7",
      },
    ],
    fall: [-1, 0, 97],
  },
  {
    pieces: ["Kh4", "Qd4", "Re4", "kg8", "re8", "pf7", "pg7", "ph7"],
    steps: [
      {
        legal: "d4d5 d4d6 d4d7 d4d8 d4e5 d4f6 d4g7 e4e5 e4e6 e4e7 e4e8 e4f4 e4g4 h4g5 h4h5 h4g4",
        key: "e4e8",
      },
    ],
    fall: [1, 0, 97],
  },
  {
    pieces: ["Kg4", "Qe6", "Nh6", "kh8", "rf8", "pg7", "ph7"],
    steps: [
      {
        legal:
          "e6d7 e6e7 e6e8 e6f7 e6g8 e6f6 e6g6 e6f5 e6e5 e6e4 e6d5 e6d6 h6f7 h6g8 h6f5 g4g5 g4h5 g4h4",
        key: "e6g8",
        reply: "f8g8",
      },
      { legal: "h6f7 h6g8 h6f5 g4f5 g4g5 g4h5 g4h4 g4f4", key: "h6f7" },
    ],
    fall: [-1, 0, 24],
  },
];

export const FILES = "defgh";
/** Rank of the nearest row. */
export const FIRST_RANK = 4;

export const PIECE_NAMES: Record<string, Localized> = {
  p: both("pawn", "peão"),
  r: both("rook", "torre"),
  n: both("knight", "cavalo"),
  b: both("bishop", "bispo"),
  q: both("queen", "dama"),
  k: both("king", "rei"),
};

export const CAISSA_WORDS = {
  board: both("chess puzzle. white to move", "problema de xadrez. brancas jogam"),
  white: both("white", "brancas"),
  black: both("black", "pretas"),
  target: both("can move here", "pode vir aqui"),
  one: both("white to move. mate in one.", "brancas jogam. mate em um."),
  two: both("white to move. mate in two.", "brancas jogam. mate em dois."),
  next: both("now finish it.", "agora termine."),
  wrong: both("the king gets away.", "o rei escapa."),
  mate: both("checkmate.", "xeque-mate."),
};
