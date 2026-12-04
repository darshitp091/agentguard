"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { getPrivateApiToken } from "./private-api-access";
import { createSupabaseBrowserClient } from "./supabase-browser";

export function usePrivateApiAccess() {
  const [user, setUser] = useState<User | null>(null);
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const getToken = useCallback(() => getPrivateApiToken(), []);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (active && !error) setUser(data.user);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  return { user, getToken };
}
