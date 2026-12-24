// The shape of the suggestions board, shared by the route (server) and the page (browser).
import type { Comparison, IdeaHints, OutReason } from "./matching";

export type BoardSuggestion = {
  packageId: number;
  destination: string;
  country: string;
  departDate: string;
  returnDate: string;
  price: number; // per person, flight + hotel, from the packages table
  priceCheckedAt: string; // timestamp (UTC)
  isTest: boolean;
  kind: "best" | "alternative";
  fits: string[]; // userIds
  out: { userId: string; reason: OutReason }[];
  nearLimit: string[]; // userIds
  comparison: Comparison | null;
  explanation: string;
  explanationBy: "ai" | "code";
};

export type Board = {
  suggestions: BoardSuggestion[];
  filledCount: number;
  memberCount: number;
  idea: IdeaHints & { by: "ai" | "code" };
  ideaNotes: string[]; // written by code: why a place or length from the idea is not the best one
  aiEnabled: boolean;
};
