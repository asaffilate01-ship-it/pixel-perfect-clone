import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

// These checked-in migrations may not yet be deployed. Keep their fields
// optional, and retain the callers' runtime capability checks before writes.
type Tables = Database["public"]["Tables"];
type WithOptionalField<Table, Field> = {
  [Key in keyof Table]: Key extends "Row" | "Insert" | "Update"
    ? Table[Key] & Field
    : Table[Key];
};
type CompatibleDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables"> & {
    Tables: Omit<Tables, "answer_reports" | "notification_preferences"> & {
      answer_reports: WithOptionalField<Tables["answer_reports"], { decision_note?: string | null }>;
      notification_preferences: WithOptionalField<Tables["notification_preferences"], { match_results?: boolean }>;
    };
  };
};

// Same authenticated client and access rules; only staged field typing differs.
export const optionalFieldsClient = supabase as unknown as SupabaseClient<CompatibleDatabase>;