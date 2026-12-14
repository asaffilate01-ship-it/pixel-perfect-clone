import { supabase } from "@/integrations/supabase/client";

type RpcClient = {
  rpc: (
    name: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message?: string } | null }>;
};

const contentApi = supabase as unknown as RpcClient;

import {buildCrosswordLayout,type CrosswordEntry} from "./crosswordPlay.ts";
export type {CrosswordEntry} from "./crosswordPlay.ts";

export type CrosswordPuzzle = {
  id: string;
  title: string;
  sportLabel: string;
  difficulty: number;
  size: number;
  entries: CrosswordEntry[];
};

export type HigherLowerCard = {
  id: string;
  name: string;
  value: number;
  display: string;
  metric: string;
  sport: string;
};

export function isValidCrossword(entries: CrosswordEntry[], size: number): boolean {
 return buildCrosswordLayout(entries,size)!==null;
}

export async function reserveCrossword(difficulty: number): Promise<CrosswordPuzzle | null> {
  const { data, error } = await contentApi.rpc("reserve_crossword_puzzle", {
    p_difficulty: difficulty,
  });
  if (error) throw error;
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  const puzzle = {
    id: String(row['id']),
    title: String(row['title'] ?? "Sports Crossword"),
    sportLabel: String(row['sport_label'] ?? "Mixed sports"),
    difficulty: Number(row['difficulty'] ?? difficulty),
    size: Number(row['grid_size'] ?? 9),
    entries: Array.isArray(row['entries']) ? (row['entries'] as CrosswordEntry[]) : [],
  };
  const layout=buildCrosswordLayout(puzzle.entries,puzzle.size);
  return layout?{...puzzle,entries:layout.entries}:null;
}

export async function fetchHigherLowerCards(difficulty: number): Promise<HigherLowerCard[]> {
  const { data, error } = await contentApi.rpc("reserve_higher_lower_cards", {
    p_difficulty: difficulty,
    p_limit: 40,
  });
  if (error) throw error;
  if (!Array.isArray(data)) return [];
  return data.map((row) => {
    const value = row as Record<string, unknown>;
    return {
      id: String(value['id']),
      name: String(value['name']),
      value: Number(value['value']),
      display: String(value['display_value']),
      metric: String(value['metric_label']),
      sport: String(value['sport_label']),
    };
  });
}
